import { active, boolean, choice, existing, integer, object, string, fail } from '../validation.mjs'
import { newId, audit, balance } from './shared.mjs'
import { transaction } from '../database/index.mjs'

export const colors = ['sage','sky','amber','indigo','rose','slate']

export function members(db, includeArchived = false) {
  return db.prepare('SELECT * FROM members WHERE archived = 0 OR ? = 1 ORDER BY name,id').all(Number(includeArchived))
    .map(row => ({ ...row, archived: Boolean(row.archived), balance: balance(db,row.id) }))
}

export function saveMember(db, input, memberId = null) {
  const body = object(input)
  const previous = memberId ? existing(db,'members',memberId,'Member') : {}
  const merged = { ...previous, ...body }
  const name = string(merged.name,'Member name',{max:80})
  const role = choice(merged.role,'Role',['adult','member'],'member')
  const color = choice(merged.color,'Color',colors,'sage')
  const weeklyAllowance = integer(merged.weekly_allowance,'Weekly allowance',{max:100000,fallback:0})
  const archived = boolean(body.archived,'Archived',Boolean(previous.archived))
  const id = memberId || newId()
  return transaction(db, () => {
    if (memberId) {
      db.prepare('UPDATE members SET name=?,role=?,color=?,weekly_allowance=?,archived=? WHERE id=?')
        .run(name,role,color,weeklyAllowance,Number(archived),id)
      if (archived) {
        db.prepare('UPDATE chores SET assignee_id=NULL WHERE assignee_id=? AND archived=0').run(id)
      }
    } else {
      db.prepare('INSERT INTO members(id,name,role,color,weekly_allowance,archived) VALUES (?,?,?,?,?,?)')
        .run(id,name,role,color,weeklyAllowance,Number(archived))
    }
    audit(db,memberId?'updated':'created','member',id,name)
    return members(db,true).find(row => row.id===id)
  })
}

export function categories(db, includeArchived = false) {
  return db.prepare('SELECT * FROM categories WHERE archived = 0 OR ? = 1 ORDER BY name,id')
    .all(Number(includeArchived)).map(row => ({ ...row, archived:Boolean(row.archived) }))
}

export function saveCategory(db, input, categoryId = null) {
  const body = object(input)
  const previous = categoryId ? existing(db,'categories',categoryId,'Category') : {}
  const merged = { ...previous,...body }
  const name = string(merged.name,'Category name',{max:80})
  const color = choice(merged.color,'Color',colors,'sage')
  const archived = boolean(body.archived,'Archived',Boolean(previous.archived))
  const id = categoryId || newId()
  const duplicate = db.prepare('SELECT id FROM categories WHERE lower(name)=lower(?) AND id<>?').get(name,id)
  if (duplicate) fail('A category with this name already exists',409)
  return transaction(db, () => {
    if (categoryId) {
      db.prepare('UPDATE categories SET name=?,color=?,archived=? WHERE id=?').run(name,color,Number(archived),id)
    } else {
      db.prepare('INSERT INTO categories(id,name,color,archived) VALUES (?,?,?,?)').run(id,name,color,Number(archived))
    }
    audit(db,categoryId?'updated':'created','category',id,name)
    return categories(db,true).find(row=>row.id===id)
  })
}

export function requireMember(db,id) {
  return active(db,'members',id,'Member')
}
