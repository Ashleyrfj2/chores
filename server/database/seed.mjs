import { today, monday } from '../dates.mjs'

const profiles = [
  ['member-a', 'Member A', 'adult', 'sage', 0],
  ['member-b', 'Member B', 'member', 'sky', 1500],
  ['member-c', 'Member C', 'member', 'amber', 1000]
]

const categories = [
  ['morning', 'Morning routine', 'amber'],
  ['everyday', 'Daily chores', 'sage'],
  ['evening', 'Evening routine', 'indigo'],
  ['weekly', 'Weekly chores', 'sky'],
  ['bonus', 'Bonus chores', 'rose']
]

const samples = [
  ['daily-a', 'Tidy shared space', 'everyday', 'member-b', 'normal', 15, 100, 0, ['Collect loose items','Return items to their places','Wipe the surface'], 'daily'],
  ['daily-b', 'Clear dining area', 'everyday', 'member-c', 'normal', 10, 100, 0, ['Put away dishes','Wipe the table'], 'daily'],
  ['morning-a', 'Prepare for the day', 'morning', 'member-b', 'normal', 10, 50, 0, ['Gather daily supplies','Check the day plan'], 'daily'],
  ['evening-a', 'Reset common area', 'evening', 'member-c', 'low', 10, 50, 0, ['Put items away','Leave the space ready'], 'daily'],
  ['weekly-a', 'Sort recycling', 'weekly', 'member-b', 'high', 20, 200, 0, ['Sort materials','Empty the indoor container'], 'weekly'],
  ['bonus-a', 'Organize a shelf', 'bonus', null, 'low', 30, 300, 0, ['Remove unused items','Arrange remaining items'], 'once']
]

export function seed(db) {
  if (db.prepare("SELECT value FROM settings WHERE key = 'seeded'").get()) return
  const insertMember = db.prepare('INSERT INTO members(id,name,role,color,weekly_allowance) VALUES (?,?,?,?,?)')
  for (const row of profiles) insertMember.run(...row)
  const insertCategory = db.prepare('INSERT INTO categories(id,name,color) VALUES (?,?,?)')
  for (const row of categories) insertCategory.run(...row)
  const insertChore = db.prepare(`
    INSERT INTO chores(id,title,category_id,assignee_id,priority,duration,reward,penalty,steps,schedule)
    VALUES (?,?,?,?,?,?,?,?,?,?)
  `)
  for (const [id,title,category,member,priority,duration,reward,penalty,steps,frequency] of samples) {
    const schedule = {
      frequency,
      start: frequency === 'once' ? today() : monday(today()),
      interval: 1,
      weekdays: frequency === 'weekly' ? [3] : [],
      end: null
    }
    insertChore.run(id,title,category,member,priority,duration,reward,penalty,JSON.stringify(steps),JSON.stringify(schedule))
  }
  db.prepare('INSERT INTO routines(id,title,period) VALUES (?,?,?)').run('routine-am','Morning routine','morning')
  db.prepare('INSERT INTO routines(id,title,period) VALUES (?,?,?)').run('routine-pm','Evening routine','evening')
  db.prepare('INSERT INTO routine_items(routine_id,chore_id,position) VALUES (?,?,?)').run('routine-am','morning-a',0)
  db.prepare('INSERT INTO routine_items(routine_id,chore_id,position) VALUES (?,?,?)').run('routine-pm','evening-a',0)
  db.prepare('INSERT INTO reward_catalog(id,title,description,cost) VALUES (?,?,?,?)').run('reward-a','Choose a shared activity','Example non-cash reward',500)
  const setting = db.prepare('INSERT INTO settings(key,value) VALUES (?,?)')
  for (const [key,value] of Object.entries({
    householdName: 'Sample household',
    currency: 'USD',
    theme: 'light',
    weekStartsOn: 'monday',
    allowNegativeBalance: false,
    seeded: true
  })) {
    setting.run(key, JSON.stringify(value))
  }
}
