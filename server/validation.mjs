export class HttpError extends Error {
  constructor(message, status = 400, details = undefined) {
    super(message)
    this.status = status
    this.details = details
  }
}

export function fail(message, status = 400, details) {
  throw new HttpError(message, status, details)
}

export function object(value, label = 'Request') {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    fail(label + ' must be an object')
  }
  return value
}

export function string(value, label, options = {}) {
  const { min = 1, max = 200, fallback } = options
  if (value === undefined && fallback !== undefined) return fallback
  if (typeof value !== 'string') fail(label + ' must be text')
  const result = value.trim()
  if (result.length < min || result.length > max) {
    fail(label + ' must contain ' + min + ' to ' + max + ' characters')
  }
  return result
}

export function integer(value, label, options = {}) {
  const { min = 0, max = 1000000, fallback } = options
  if (value === undefined && fallback !== undefined) return fallback
  if (!Number.isSafeInteger(value) || value < min || value > max) {
    fail(label + ' must be an integer between ' + min + ' and ' + max)
  }
  return value
}

export function choice(value, label, values, fallback) {
  if (value === undefined && fallback !== undefined) return fallback
  if (!values.includes(value)) fail(label + ' must be one of: ' + values.join(', '))
  return value
}

export function boolean(value, label, fallback = false) {
  if (value === undefined) return fallback
  if (typeof value !== 'boolean') fail(label + ' must be true or false')
  return value
}

export function list(value, label, max = 100) {
  if (!Array.isArray(value) || value.length > max) {
    fail(label + ' must be a list of at most ' + max + ' items')
  }
  return value
}

export function date(value, label = 'Date') {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    fail(label + ' must use YYYY-MM-DD')
  }
  const parsed = new Date(value + 'T00:00:00.000Z')
  if (Number.isNaN(parsed.valueOf()) || parsed.toISOString().slice(0, 10) !== value) {
    fail(label + ' is not a calendar date')
  }
  return value
}

export function id(value, label = 'ID') {
  if (typeof value !== 'string' || !/^[a-zA-Z0-9_-]{1,80}$/.test(value)) {
    fail(label + ' is invalid')
  }
  return value
}

export function nullableId(value, label) {
  if (value == null || value === '') return null
  return id(value, label)
}

export function uniqueStrings(value, label, max = 50) {
  return [...new Set(list(value, label, max).map(item => string(item, label, { max: 120 })))]
}

export function existing(db, table, value, label) {
  // All table names are internal constants, never request parameters.
  const allowed = ['members', 'categories', 'chores', 'routines', 'reward_catalog']
  if (!allowed.includes(table)) throw new Error('Unexpected table')
  const row = db.prepare('SELECT * FROM ' + table + ' WHERE id = ?').get(value)
  if (!row) fail(label + ' not found', 404)
  return row
}

export function active(db, table, value, label) {
  const row = existing(db, table, value, label)
  if (row.archived) fail(label + ' is archived', 409)
  return row
}
