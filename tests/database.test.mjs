import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { openDatabase, migrate, transaction } from '../server/database/index.mjs'
import { members, saveMember, categories, saveCategory } from '../server/repositories/household.mjs'
import { chores, saveChore, duplicateChore, occurrences, changeOccurrence, reviewQueue } from '../server/repositories/chores.mjs'
import { routines, saveRoutine, reminders, saveReminder } from '../server/repositories/routines.mjs'
import { settings, saveSettings, adjustment, grantAllowance, ledger, rewardCatalog, saveReward, redeem, redemptions, resolveRedemption } from '../server/repositories/rewards.mjs'
import { readWeek, patchWeek } from '../server/legacy.mjs'
import { exportBackup, inspectBackup, restoreBackup } from '../server/backup.mjs'
import { dashboard, report, occurrenceCsv, csvEscape } from '../server/reports.mjs'
import { today, addDays } from '../server/dates.mjs'

function database(t) {
  const db=openDatabase(':memory:')
  t.after(()=>db.close())
  return db
}

function template(db,overrides={}) {
  return saveChore(db,{
    title:'Example test chore',
    assignee_id:'member-b',
    steps:['Example step A','Example step B'],
    reward:250,
    penalty:100,
    schedule:{frequency:'once',start:today()},
    ...overrides
  })
}

function due(db,chore,date=today()) {
  return occurrences(db,{start:date,end:date}).find(row=>row.chore_id===chore.id)
}

function completeSteps(db,item) {
  for(let index=0;index<item.snapshot.steps.length;index++) {
    changeOccurrence(db,item.id,{action:'step',index,completed:true})
  }
}

test('database migrations and seed are repeatable',t=>{
  const db=database(t)
  migrate(db)
  assert.equal(db.prepare('SELECT COUNT(*) AS total FROM schema_migrations').get().total,2)
  assert.equal(members(db).length,3)
  assert.equal(categories(db).length,5)
  assert.equal(chores(db).length,6)
  assert.equal(settings(db).householdName,'Sample household')
})

test('SQLite data survives reopening a file database',t=>{
  const directory=mkdtempSync(join(tmpdir(),'chores-test-'))
  t.after(()=>rmSync(directory,{recursive:true,force:true}))
  const filename=join(directory,'test.sqlite')
  const first=openDatabase(filename)
  const profile=saveMember(first,{name:'Example persistence member'})
  patchWeek(first,'2026-01-05',{field:'todayIndex',key:null,value:4})
  first.close()
  const second=openDatabase(filename)
  try {
    assert.ok(members(second).some(row=>row.id===profile.id))
    assert.equal(readWeek(second,'2026-01-05').todayIndex,4)
    assert.equal(chores(second).length,6)
  } finally {
    second.close()
  }
})

test('transaction rolls back failed changes',t=>{
  const db=database(t)
  assert.throws(()=>transaction(db,()=>{
    db.prepare('UPDATE members SET name=? WHERE id=?').run('Temporary value','member-b')
    throw new Error('Rollback example')
  }))
  assert.equal(members(db).find(row=>row.id==='member-b').name,'Member B')
})

test('members support editing, archiving, and restoration',t=>{
  const db=database(t)
  const profile=saveMember(db,{name:'Member D',role:'member',weekly_allowance:750,color:'rose'})
  const task=template(db,{assignee_id:profile.id})
  saveMember(db,{archived:true},profile.id)
  assert.ok(!members(db).some(row=>row.id===profile.id))
  assert.equal(chores(db).find(row=>row.id===task.id).assignee_id,null)
  const restored=saveMember(db,{archived:false,name:'Member D updated'},profile.id)
  assert.equal(restored.name,'Member D updated')
  assert.equal(restored.weekly_allowance,750)
})

test('category names must be unique regardless of case',t=>{
  const db=database(t)
  const category=saveCategory(db,{name:'Example category',color:'sky'})
  assert.throws(()=>saveCategory(db,{name:'example CATEGORY'}),/already exists/)
  const changed=saveCategory(db,{name:'Example updated'},category.id)
  assert.equal(changed.color,'sky')
  assert.equal(changed.name,'Example updated')
})

test('chore materialization is idempotent',t=>{
  const db=database(t)
  const task=template(db,{schedule:{frequency:'daily',start:today()}})
  const range={start:today(),end:addDays(today(),3)}
  const first=occurrences(db,range).filter(row=>row.chore_id===task.id)
  const second=occurrences(db,range).filter(row=>row.chore_id===task.id)
  assert.equal(first.length,4)
  assert.deepEqual(first.map(row=>row.id),second.map(row=>row.id))
})

test('editing a template keeps started occurrences and replaces untouched future ones',t=>{
  const db=database(t)
  const task=template(db,{schedule:{frequency:'daily',start:today()}})
  const first=due(db,task)
  changeOccurrence(db,first.id,{action:'step',index:0,completed:true})
  const tomorrow=addDays(today(),1)
  const oldFuture=due(db,task,tomorrow)
  saveChore(db,{title:'Updated title',steps:['New step']},task.id)
  const old=due(db,task)
  const future=due(db,task,tomorrow)
  assert.equal(old.id,first.id)
  assert.equal(old.snapshot.title,'Example test chore')
  assert.deepEqual(old.checked_steps,[0])
  assert.notEqual(future.id,oldFuture.id)
  assert.equal(future.snapshot.title,'Updated title')
  assert.deepEqual(future.snapshot.steps,['New step'])
})

test('duplicating chores creates an independent template',t=>{
  const db=database(t)
  const task=template(db)
  const copy=duplicateChore(db,task.id)
  assert.notEqual(copy.id,task.id)
  assert.ok(copy.title.endsWith('(copy)'))
  assert.deepEqual(copy.steps,task.steps)
  saveChore(db,{steps:['Different']},copy.id)
  assert.deepEqual(chores(db).find(row=>row.id===task.id).steps,task.steps)
})

test('approval grants one reward after every step is completed',t=>{
  const db=database(t)
  const task=template(db)
  const item=due(db,task)
  assert.throws(()=>changeOccurrence(db,item.id,{action:'submit'}),/Complete every/)
  completeSteps(db,item)
  const submitted=changeOccurrence(db,item.id,{action:'submit'})
  assert.equal(submitted.status,'submitted')
  assert.ok(reviewQueue(db).some(row=>row.id===item.id))
  assert.equal(ledger(db,{memberId:'member-b'}).length,0)
  const approved=changeOccurrence(db,item.id,{action:'approve',note:'Example review'})
  assert.equal(approved.status,'approved')
  assert.equal(approved.review_note,'Example review')
  assert.throws(()=>changeOccurrence(db,item.id,{action:'approve'}))
  const entries=ledger(db,{memberId:'member-b'})
  assert.equal(entries.length,1)
  assert.equal(entries[0].amount,250)
})

test('rejected submissions may be revised without granting premature credit',t=>{
  const db=database(t)
  const task=template(db)
  const item=due(db,task)
  completeSteps(db,item)
  changeOccurrence(db,item.id,{action:'submit'})
  assert.throws(()=>changeOccurrence(db,item.id,{action:'reject',note:''}))
  const rejected=changeOccurrence(db,item.id,{action:'reject',note:'Example revision'})
  assert.equal(rejected.status,'rejected')
  assert.equal(ledger(db,{memberId:'member-b'}).length,0)
  changeOccurrence(db,item.id,{action:'step',index:0,completed:false})
  assert.throws(()=>changeOccurrence(db,item.id,{action:'submit'}))
  completeSteps(db,item)
  changeOccurrence(db,item.id,{action:'submit'})
  changeOccurrence(db,item.id,{action:'approve'})
  assert.equal(ledger(db,{memberId:'member-b'}).length,1)
})

test('chores without approval requirement award credit at submission',t=>{
  const db=database(t)
  const task=template(db,{requires_approval:false,steps:[]})
  const item=due(db,task)
  assert.equal(changeOccurrence(db,item.id,{action:'submit'}).status,'approved')
  assert.equal(ledger(db,{memberId:'member-b'})[0].amount,250)
})

test('unassigned chores require a member before submission',t=>{
  const db=database(t)
  const task=template(db,{assignee_id:null,steps:[]})
  const item=due(db,task)
  assert.throws(()=>changeOccurrence(db,item.id,{action:'submit'}),/Assign/)
  changeOccurrence(db,item.id,{action:'assign',member_id:'member-c'})
  assert.equal(changeOccurrence(db,item.id,{action:'submit'}).assignee_id,'member-c')
})

test('missed penalties can be reversed by reopening the chore',t=>{
  const db=database(t)
  const yesterday=addDays(today(),-1)
  const task=template(db,{schedule:{frequency:'once',start:yesterday}})
  const item=due(db,task,yesterday)
  changeOccurrence(db,item.id,{action:'miss'})
  assert.equal(members(db).find(row=>row.id==='member-b').balance,-100)
  changeOccurrence(db,item.id,{action:'reopen'})
  assert.equal(members(db).find(row=>row.id==='member-b').balance,0)
  changeOccurrence(db,item.id,{action:'miss'})
  assert.equal(members(db).find(row=>row.id==='member-b').balance,-100)
})

test('weekly allowance grants are idempotent',t=>{
  const db=database(t)
  assert.equal(grantAllowance(db,{week:'2026-01-05'}).count,2)
  assert.equal(grantAllowance(db,{week:'2026-01-08'}).count,0)
  assert.equal(members(db).find(row=>row.id==='member-b').balance,1500)
  assert.equal(grantAllowance(db,{week:'2026-01-12'}).count,2)
  assert.equal(members(db).find(row=>row.id==='member-b').balance,3000)
})

test('redemption debits the balance and cancellation refunds once',t=>{
  const db=database(t)
  assert.throws(()=>redeem(db,{member_id:'member-b',reward_id:'reward-a'}),/Insufficient/)
  adjustment(db,{member_id:'member-b',amount:1000,description:'Example credit'})
  const row=redeem(db,{member_id:'member-b',reward_id:'reward-a'})
  assert.equal(row.status,'pending')
  assert.equal(members(db).find(row=>row.id==='member-b').balance,500)
  resolveRedemption(db,row.id,{status:'cancelled'})
  assert.equal(members(db).find(row=>row.id==='member-b').balance,1000)
  assert.throws(()=>resolveRedemption(db,row.id,{status:'cancelled'}))
})

test('reward fulfillment cannot subsequently be cancelled',t=>{
  const db=database(t)
  const reward=saveReward(db,{title:'Example reward',cost:200})
  adjustment(db,{member_id:'member-c',amount:500,description:'Example balance'})
  const row=redeem(db,{member_id:'member-c',reward_id:reward.id})
  resolveRedemption(db,row.id,{status:'fulfilled'})
  assert.equal(redemptions(db).find(item=>item.id===row.id).status,'fulfilled')
  assert.throws(()=>resolveRedemption(db,row.id,{status:'cancelled'}))
  assert.equal(members(db).find(row=>row.id==='member-c').balance,300)
})

test('negative adjustments respect household settings',t=>{
  const db=database(t)
  assert.throws(()=>adjustment(db,{member_id:'member-b',amount:-200,description:'Example debit'}),/negative/)
  saveSettings(db,{allowNegativeBalance:true})
  adjustment(db,{member_id:'member-b',amount:-200,description:'Example debit'})
  assert.equal(members(db).find(row=>row.id==='member-b').balance,-200)
})

test('routines retain explicit chore order and reject duplicate entries',t=>{
  const db=database(t)
  const a=template(db)
  const b=template(db,{title:'Second example'})
  const row=saveRoutine(db,{title:'Example routine',period:'custom',chore_ids:[a.id,b.id,a.id]})
  assert.deepEqual(row.items.map(item=>item.chore_id),[a.id,b.id])
  const updated=saveRoutine(db,{chore_ids:[b.id,a.id]},row.id)
  assert.deepEqual(updated.items.map(item=>item.chore_id),[b.id,a.id])
})

test('reminders can be dismissed and restored',t=>{
  const db=database(t)
  const row=saveReminder(db,{title:'Example reminder',due_date:today(),member_id:'member-b'})
  assert.ok(reminders(db).some(item=>item.id===row.id))
  saveReminder(db,{dismissed:true},row.id)
  assert.ok(!reminders(db).some(item=>item.id===row.id))
  assert.ok(reminders(db,true).some(item=>item.id===row.id))
  saveReminder(db,{dismissed:false},row.id)
  assert.ok(reminders(db).some(item=>item.id===row.id))
})

test('legacy weekly updates are isolated between weeks',t=>{
  const db=database(t)
  patchWeek(db,'2026-01-05',{field:'todayIndex',value:2})
  patchWeek(db,'2026-01-05',{field:'completedSteps',key:'daily-mon-example-0',value:true})
  assert.equal(readWeek(db,'2026-01-05').completedSteps['daily-mon-example-0'],true)
  assert.equal(readWeek(db,'2026-01-12').todayIndex,0)
  patchWeek(db,'2026-01-05',{field:'completedSteps',key:'daily-mon-example-0',value:false})
  assert.deepEqual(readWeek(db,'2026-01-05').completedSteps,{})
  assert.throws(()=>patchWeek(db,'2026-01-05',{field:'unknown',value:1}))
})

test('backup restores previously exported records',t=>{
  const db=database(t)
  const backup=exportBackup(db)
  const count=inspectBackup(db,backup)
  assert.equal(count.counts.members,3)
  const newMember=saveMember(db,{name:'Temporary example member'})
  assert.ok(members(db).some(row=>row.id===newMember.id))
  assert.throws(()=>restoreBackup(db,{backup,confirm:false}))
  restoreBackup(db,{backup,confirm:true})
  assert.ok(!members(db).some(row=>row.id===newMember.id))
})

test('invalid backup references cannot erase the existing database',t=>{
  const db=database(t)
  const original=exportBackup(db)
  const changed=structuredClone(original)
  changed.records.chores[0].assignee_id='nonexistent-example'
  assert.throws(()=>restoreBackup(db,{backup:changed,confirm:true}))
  assert.deepEqual(exportBackup(db).records,original.records)
})

test('CSV output quotes commas, quotes, and spreadsheet formulas',()=>{
  assert.equal(csvEscape('Example, task'),'"Example, task"')
  assert.equal(csvEscape('A "quote"'),'"A ""quote"""')
  assert.equal(csvEscape('=1+1'),'"\'=1+1"')
  assert.match(occurrenceCsv([]),/^"Date","Title","Member"/)
})

test('reports exclude skipped chores from completion denominator',t=>{
  const db=database(t)
  const day=today()
  const a=template(db,{requires_approval:false,steps:[]})
  const b=template(db,{title:'Skip example',steps:[]})
  changeOccurrence(db,due(db,a).id,{action:'submit'})
  changeOccurrence(db,due(db,b).id,{action:'skip'})
  const summary=report(db,{start:day,end:day})
  assert.ok(summary.counts.approved>=1)
  assert.ok(summary.counts.skipped>=1)
  assert.equal(summary.completionRate,Math.round(summary.counts.approved/(summary.total-summary.counts.skipped)*100))
  assert.equal(dashboard(db).today,day)
})
