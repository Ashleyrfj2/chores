import { active, boolean, choice, existing, fail, list, object, string, date, nullableId } from '../validation.mjs'
import { transaction } from '../database/index.mjs'
import { newId, audit } from './shared.mjs'
import { today } from '../dates.mjs'

export function routines(db,includeArchived=false) {
  const rows = db.prepare('SELECT * FROM routines WHERE archived=0 OR ?=1 ORDER BY period,title').all(Number(includeArchived))
  const items = db.prepare(`
    SELECT routine_items.*,chores.title,chores.archived
    FROM routine_items JOIN chores ON chores.id=routine_items.chore_id
    WHERE routine_id=? ORDER BY position
  `)
  return rows.map(row=>({
    ...row,
    archived:Boolean(row.archived),
    items:items.all(row.id)
  }))
}

export function saveRoutine(db,input,routineId=null) {
  const body = object(input)
  const previous = routineId ? routines(db,true).find(row=>row.id===routineId) : {}
  if (!previous) fail('Routine not found',404)
  const merged = {...previous,...body}
  const title = string(merged.title,'Title',{max:100})
  const description = string(merged.description,'Description',{min:0,max:1000,fallback:''})
  const period = choice(merged.period,'Period',['morning','afternoon','evening','custom'],'custom')
  const archived = boolean(body.archived,'Archived',Boolean(previous.archived))
  const choreIds = body.chore_ids === undefined
    ? (previous.items || []).map(row=>row.chore_id)
    : [...new Set(list(body.chore_ids,'Chores',100))]
  for (const choreId of choreIds) {
    const row=existing(db,'chores',choreId,'Chore')
    if (row.archived && !(previous.items || []).some(item=>item.chore_id===choreId)) fail('Cannot add archived chores',409)
  }
  const id = routineId || newId()
  return transaction(db,() => {
    if (routineId) db.prepare('UPDATE routines SET title=?,description=?,period=?,archived=? WHERE id=?')
      .run(title,description,period,Number(archived),id)
    else db.prepare('INSERT INTO routines(id,title,description,period,archived) VALUES (?,?,?,?,?)')
      .run(id,title,description,period,Number(archived))
    db.prepare('DELETE FROM routine_items WHERE routine_id=?').run(id)
    const insert = db.prepare('INSERT INTO routine_items(routine_id,chore_id,position) VALUES (?,?,?)')
    choreIds.forEach((choreId,index)=>insert.run(id,choreId,index))
    audit(db,routineId?'updated':'created','routine',id,title)
    return routines(db,true).find(row=>row.id===id)
  })
}

export function reminders(db,includeDismissed=false) {
  return db.prepare(`
    SELECT reminders.*,members.name AS member_name
    FROM reminders LEFT JOIN members ON members.id=reminders.member_id
    WHERE dismissed=0 OR ?=1 ORDER BY due_date,id
  `).all(Number(includeDismissed)).map(row=>({...row,dismissed:Boolean(row.dismissed)}))
}

export function saveReminder(db,input,reminderId=null) {
  const body = object(input)
  const previous = reminderId ? db.prepare('SELECT * FROM reminders WHERE id=?').get(reminderId) : {}
  if (!previous) fail('Reminder not found',404)
  const merged = {...previous,...body}
  const title = string(merged.title,'Title',{max:150})
  const due = date(merged.due_date || today(),'Due date')
  const member = nullableId(merged.member_id,'Member')
  if (member && member!==previous.member_id) active(db,'members',member,'Member')
  const dismissed = boolean(body.dismissed,'Dismissed',Boolean(previous.dismissed))
  const id = reminderId || newId()
  return transaction(db,() => {
    if (reminderId) db.prepare('UPDATE reminders SET title=?,due_date=?,member_id=?,dismissed=? WHERE id=?')
      .run(title,due,member,Number(dismissed),id)
    else db.prepare('INSERT INTO reminders(id,title,due_date,member_id,dismissed) VALUES (?,?,?,?,?)')
      .run(id,title,due,member,Number(dismissed))
    audit(db,reminderId?'updated':'created','reminder',id,title,member)
    return reminders(db,true).find(row=>row.id===id)
  })
}
