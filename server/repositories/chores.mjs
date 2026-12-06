import { active, boolean, choice, existing, fail, id, integer, nullableId, object, string, uniqueStrings } from '../validation.mjs'
import { normalizeSchedule, occurrenceDates } from '../schedule.mjs'
import { newId, audit, toChore, toOccurrence, requireOccurrence, addLedger } from './shared.mjs'
import { transaction } from '../database/index.mjs'
import { today, daysInRange } from '../dates.mjs'

const choreSelect = `
  SELECT chores.*, categories.name AS category_name, members.name AS assignee_name
  FROM chores LEFT JOIN categories ON categories.id = chores.category_id
  LEFT JOIN members ON members.id = chores.assignee_id
`

export function chores(db, options = {}) {
  const conditions = []
  const params = []
  if (!options.includeArchived) conditions.push('chores.archived=0')
  if (options.memberId) {
    conditions.push('chores.assignee_id=?')
    params.push(options.memberId)
  }
  if (options.categoryId) {
    conditions.push('chores.category_id=?')
    params.push(options.categoryId)
  }
  const where = conditions.length ? ' WHERE ' + conditions.join(' AND ') : ''
  return db.prepare(choreSelect + where + ' ORDER BY chores.title,chores.id').all(...params).map(toChore)
}

export function getChore(db, choreId) {
  const row = db.prepare(choreSelect + ' WHERE chores.id=?').get(choreId)
  if (!row) fail('Chore not found',404)
  return toChore(row)
}

function normalizeChore(db, body, previous) {
  const merged = { ...previous, ...object(body) }
  const category = nullableId(merged.category_id,'Category')
  const assignee = nullableId(merged.assignee_id,'Assignee')
  if (category && category !== previous.category_id) active(db,'categories',category,'Category')
  if (assignee && assignee !== previous.assignee_id) active(db,'members',assignee,'Member')
  return {
    title: string(merged.title,'Title',{max:120}),
    description: string(merged.description,'Description',{min:0,max:2000,fallback:''}),
    category_id: category,
    assignee_id: assignee,
    priority: choice(merged.priority,'Priority',['low','normal','high'],'normal'),
    duration: integer(merged.duration,'Estimated minutes',{min:1,max:1440,fallback:15}),
    reward: integer(merged.reward,'Reward cents',{max:100000,fallback:0}),
    penalty: integer(merged.penalty,'Penalty cents',{max:100000,fallback:0}),
    requires_approval: boolean(merged.requires_approval,'Requires approval',true),
    steps: uniqueStrings(merged.steps || [],'Checklist step',50),
    schedule: normalizeSchedule(merged.schedule || { frequency:'daily',start:today() }),
    archived: boolean(merged.archived,'Archived',false)
  }
}

function snapshot(chore) {
  return {
    title: chore.title,
    description: chore.description,
    category_id: chore.category_id,
    category_name: chore.category_name ?? null,
    priority: chore.priority,
    duration: chore.duration,
    reward: chore.reward,
    penalty: chore.penalty,
    requires_approval: chore.requires_approval,
    steps: chore.steps
  }
}

function hasProgress(row) {
  return row.status !== 'pending' || JSON.parse(row.checked_steps).length > 0 || Boolean(row.notes)
}

export function saveChore(db,input,choreId = null) {
  const previous = choreId ? getChore(db,choreId) : {}
  const next = normalizeChore(db,input,previous)
  const target = choreId || newId()
  const params = [
    next.title,next.description,next.category_id,next.assignee_id,next.priority,
    next.duration,next.reward,next.penalty,Number(next.requires_approval),
    JSON.stringify(next.steps),JSON.stringify(next.schedule),Number(next.archived)
  ]
  return transaction(db,() => {
    if (choreId) {
      db.prepare(`
        UPDATE chores SET title=?,description=?,category_id=?,assignee_id=?,priority=?,
        duration=?,reward=?,penalty=?,requires_approval=?,steps=?,schedule=?,archived=?,
        updated_at=CURRENT_TIMESTAMP WHERE id=?
      `).run(...params,target)
      const future = db.prepare('SELECT * FROM occurrences WHERE chore_id=? AND due_date>=?').all(target,today())
      for (const item of future) {
        if (!hasProgress(item)) db.prepare('DELETE FROM occurrences WHERE id=?').run(item.id)
      }
    } else {
      db.prepare(`
        INSERT INTO chores(title,description,category_id,assignee_id,priority,duration,
        reward,penalty,requires_approval,steps,schedule,archived,id)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)
      `).run(...params,target)
    }
    audit(db,choreId?'updated':'created','chore',target,next.title,next.assignee_id)
    return getChore(db,target)
  })
}

export function duplicateChore(db,choreId) {
  const original = getChore(db,choreId)
  return saveChore(db,{
    ...original,
    title: (original.title + ' (copy)').slice(0,120),
    archived:false
  })
}

export function materialize(db,start,end) {
  daysInRange(start,end)
  const available = chores(db)
  const insert = db.prepare(`
    INSERT INTO occurrences(id,chore_id,due_date,assignee_id,snapshot)
    VALUES (?,?,?,?,?) ON CONFLICT(chore_id,due_date) DO NOTHING
  `)
  for (const chore of available) {
    for (const due of occurrenceDates(chore.schedule,start,end)) {
      insert.run(newId(),chore.id,due,chore.assignee_id,JSON.stringify(snapshot(chore)))
    }
  }
}

export function occurrences(db,options) {
  const { start,end,memberId,status } = options
  daysInRange(start,end)
  transaction(db,() => materialize(db,start,end))
  const where = ['occurrences.due_date BETWEEN ? AND ?']
  const params = [start,end]
  if (memberId === 'unassigned') where.push('occurrences.assignee_id IS NULL')
  else if (memberId) {
    where.push('occurrences.assignee_id=?')
    params.push(memberId)
  }
  if (status) {
    where.push('occurrences.status=?')
    params.push(choice(status,'Status',['pending','submitted','approved','rejected','skipped','missed']))
  }
  return db.prepare(`
    SELECT occurrences.*, members.name AS assignee_name
    FROM occurrences LEFT JOIN members ON members.id=occurrences.assignee_id
    WHERE ` + where.join(' AND ') + ' ORDER BY due_date,occurrences.id')
    .all(...params).map(toOccurrence)
}

export function getOccurrence(db,occurrenceId) {
  const row = db.prepare(`
    SELECT occurrences.*, members.name AS assignee_name
    FROM occurrences LEFT JOIN members ON members.id=occurrences.assignee_id
    WHERE occurrences.id=?
  `).get(occurrenceId)
  if (!row) fail('Occurrence not found',404)
  return toOccurrence(row)
}

function requireStatus(row,allowed) {
  if (!allowed.includes(row.status)) {
    fail('Cannot change a chore in status ' + row.status,409)
  }
}

function updateStatus(db,row,status,reviewNote = '',completedAt = null) {
  db.prepare(`
    UPDATE occurrences SET status=?,review_note=?,completed_at=?,updated_at=CURRENT_TIMESTAMP
    WHERE id=?
  `).run(status,reviewNote,completedAt,row.id)
  audit(db,status,'occurrence',row.id,JSON.parse(row.snapshot).title,row.assignee_id)
}

function award(db,row,kind,amount) {
  if (!row.assignee_id || !amount) return
  const title = JSON.parse(row.snapshot).title
  addLedger(db,{
    member_id:row.assignee_id,
    occurrence_id:row.id,
    kind,
    amount,
    description:title,
    effective_date:row.due_date,
    unique_key:kind + ':' + row.id
  })
}

export function changeOccurrence(db,occurrenceId,input) {
  const body = object(input)
  const action = choice(body.action,'Action',[
    'step','notes','assign','submit','approve','reject','skip','miss','reopen'
  ])
  return transaction(db,() => {
    const row = requireOccurrence(db,occurrenceId)
    const saved = JSON.parse(row.snapshot)
    const checked = new Set(JSON.parse(row.checked_steps))
    switch(action) {
      case 'step': {
        requireStatus(row,['pending','rejected'])
        const index = integer(body.index,'Step index',{max:saved.steps.length-1})
        const completed = boolean(body.completed,'Completed')
        if (completed) checked.add(index)
        else checked.delete(index)
        db.prepare('UPDATE occurrences SET checked_steps=?,updated_at=CURRENT_TIMESTAMP WHERE id=?')
          .run(JSON.stringify([...checked].sort((a,b)=>a-b)),occurrenceId)
        break
      }
      case 'notes': {
        requireStatus(row,['pending','rejected'])
        const notes = string(body.notes,'Notes',{min:0,max:2000})
        db.prepare('UPDATE occurrences SET notes=?,updated_at=CURRENT_TIMESTAMP WHERE id=?').run(notes,occurrenceId)
        break
      }
      case 'assign': {
        requireStatus(row,['pending','rejected'])
        const memberId = nullableId(body.member_id,'Member')
        if (memberId) active(db,'members',memberId,'Member')
        db.prepare('UPDATE occurrences SET assignee_id=?,updated_at=CURRENT_TIMESTAMP WHERE id=?').run(memberId,occurrenceId)
        audit(db,'assigned','occurrence',occurrenceId,saved.title,memberId)
        break
      }
      case 'submit': {
        requireStatus(row,['pending','rejected'])
        if (checked.size !== saved.steps.length) fail('Complete every checklist step first',409)
        if (!row.assignee_id) fail('Assign the chore to a member first',409)
        const status = saved.requires_approval ? 'submitted' : 'approved'
        updateStatus(db,row,status,'',status==='approved' ? new Date().toISOString() : null)
        if (status==='approved') award(db,row,'reward',saved.reward)
        break
      }
      case 'approve': {
        requireStatus(row,['submitted'])
        const note = string(body.note,'Review note',{min:0,max:1000,fallback:''})
        updateStatus(db,row,'approved',note,new Date().toISOString())
        award(db,row,'reward',saved.reward)
        break
      }
      case 'reject': {
        requireStatus(row,['submitted'])
        const note = string(body.note,'Rejection reason',{max:1000})
        updateStatus(db,row,'rejected',note)
        break
      }
      case 'skip': {
        requireStatus(row,['pending','rejected'])
        const note = string(body.note,'Skip reason',{min:0,max:1000,fallback:''})
        updateStatus(db,row,'skipped',note)
        break
      }
      case 'miss': {
        requireStatus(row,['pending','rejected'])
        if (row.due_date >= today()) fail('Only past chores may be marked missed',409)
        updateStatus(db,row,'missed')
        award(db,row,'penalty',-saved.penalty)
        break
      }
      case 'reopen': {
        requireStatus(row,['skipped','rejected','missed'])
        if (row.status==='missed') {
          const original = db.prepare("SELECT * FROM ledger WHERE unique_key=?").get('penalty:'+row.id)
          if (original) db.prepare('DELETE FROM ledger WHERE id=?').run(original.id)
        }
        updateStatus(db,row,'pending')
        break
      }
    }
    return getOccurrence(db,occurrenceId)
  })
}

export function reviewQueue(db) {
  return db.prepare(`
    SELECT occurrences.*, members.name AS assignee_name
    FROM occurrences LEFT JOIN members ON members.id=occurrences.assignee_id
    WHERE status='submitted' ORDER BY occurrences.due_date,occurrences.id
  `).all().map(toOccurrence)
}
