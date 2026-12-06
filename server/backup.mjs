import { transaction } from './database/index.mjs'
import { object, fail } from './validation.mjs'
import { migrations } from './database/schema.mjs'

const tables = [
  'members',
  'categories',
  'chores',
  'occurrences',
  'activity',
  'ledger',
  'settings',
  'legacy_weeks',
  'routines',
  'routine_items',
  'reward_catalog',
  'redemptions',
  'reminders'
]

const jsonFields = {
  chores:['steps','schedule'],
  occurrences:['snapshot','checked_steps'],
  settings:['value'],
  legacy_weeks:['document']
}

export function exportBackup(db) {
  const records = {}
  for (const table of tables) {
    records[table] = db.prepare('SELECT * FROM ' + table).all()
  }
  return {
    format:'household-chores-backup',
    version:migrations.at(-1).version,
    createdAt:new Date().toISOString(),
    records
  }
}

function columnsFor(db,table) {
  return db.prepare('PRAGMA table_info(' + table + ')').all()
}

function checkRow(db,table,row) {
  object(row,table+' record')
  const columns=columnsFor(db,table)
  const allowed=new Set(columns.map(column=>column.name))
  for (const key of Object.keys(row)) {
    if (!allowed.has(key)) fail('Unexpected column '+key+' in '+table)
  }
  for (const column of columns) {
    if (!Object.hasOwn(row,column.name)) fail('Missing column '+column.name+' in '+table)
    const value=row[column.name]
    if (value===null) {
      if (column.notnull || column.pk) fail('Required column '+column.name+' in '+table)
      continue
    }
    if (column.type==='INTEGER' && !Number.isSafeInteger(value)) fail('Invalid integer in '+table)
    if (column.type==='TEXT' && (typeof value!=='string' || value.length>100000)) fail('Invalid text in '+table)
    if ((jsonFields[table] || []).includes(column.name)) {
      try { JSON.parse(value) }
      catch { fail('Invalid JSON in '+table+'.'+column.name) }
    }
  }
}

export function inspectBackup(db,input) {
  const backup=object(input,'Backup')
  if (backup.format!=='household-chores-backup') fail('Unsupported backup format')
  if (backup.version!==migrations.at(-1).version) fail('Backup schema version does not match')
  const records=object(backup.records,'Backup records')
  const counts={}
  for (const key of Object.keys(records)) {
    if (!tables.includes(key)) fail('Unknown backup table '+key)
  }
  for (const table of tables) {
    if (!Array.isArray(records[table]) || records[table].length>50000) fail('Invalid record list for '+table)
    for (const row of records[table]) checkRow(db,table,row)
    counts[table]=records[table].length
  }
  if (!records.settings.some(row=>row.key==='seeded'&&row.value==='true')) fail('Backup is missing initialization marker')
  return {counts,total:Object.values(counts).reduce((sum,value)=>sum+value,0)}
}

export function restoreBackup(db,input) {
  const body=object(input)
  if (body.confirm!==true) fail('Explicit restore confirmation is required')
  const summary=inspectBackup(db,body.backup)
  try {
    transaction(db,()=>{
      for (const table of [...tables].reverse()) db.exec('DELETE FROM '+table)
      for (const table of tables) {
        const columns=columnsFor(db,table).map(column=>column.name)
        const placeholders=columns.map(()=>'?').join(',')
        const insert=db.prepare('INSERT INTO '+table+'('+columns.join(',')+') VALUES ('+placeholders+')')
        for (const row of body.backup.records[table]) {
          insert.run(...columns.map(column=>row[column]))
        }
      }
      if (db.prepare('PRAGMA foreign_key_check').all().length) fail('Backup contains broken references')
    })
  } catch (error) {
    if (error.status) throw error
    fail('Backup failed database constraints; original records were preserved',400)
  }
  return summary
}
