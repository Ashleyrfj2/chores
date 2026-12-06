import { randomUUID } from 'node:crypto'
import { fail } from '../validation.mjs'

export const newId = () => randomUUID()

export function audit(db, action, type, entityId, message, memberId = null) {
  db.prepare(`
    INSERT INTO activity(action,entity_type,entity_id,member_id,message)
    VALUES (?,?,?,?,?)
  `).run(action,type,entityId,memberId,message)
}

export function requireOccurrence(db, id) {
  const row = db.prepare('SELECT * FROM occurrences WHERE id = ?').get(id)
  if (!row) fail('Chore occurrence not found',404)
  return row
}

export function toChore(row) {
  if (!row) return null
  return {
    ...row,
    requires_approval: Boolean(row.requires_approval),
    archived: Boolean(row.archived),
    steps: JSON.parse(row.steps),
    schedule: JSON.parse(row.schedule)
  }
}

export function toOccurrence(row) {
  if (!row) return null
  return {
    ...row,
    snapshot: JSON.parse(row.snapshot),
    checked_steps: JSON.parse(row.checked_steps)
  }
}

export function balance(db, memberId) {
  return db.prepare('SELECT COALESCE(SUM(amount),0) AS total FROM ledger WHERE member_id = ?').get(memberId).total
}

export function addLedger(db, row) {
  if (!row.amount) return false
  const result = db.prepare(`
    INSERT INTO ledger(member_id,occurrence_id,kind,amount,description,effective_date,unique_key)
    VALUES (?,?,?,?,?,?,?)
    ON CONFLICT(unique_key) DO NOTHING
  `).run(row.member_id,row.occurrence_id ?? null,row.kind,row.amount,row.description,row.effective_date,row.unique_key ?? null)
  return result.changes > 0
}
