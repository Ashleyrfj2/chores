import { occurrences } from './repositories/chores.mjs'
import { members } from './repositories/household.mjs'
import { ledger } from './repositories/rewards.mjs'
import { daysInRange, today, addDays } from './dates.mjs'

const statuses = ['pending','submitted','approved','rejected','skipped','missed']

function summary(rows,referenceDate) {
  const counts = Object.fromEntries(statuses.map(status=>[status,0]))
  let overdue = 0
  let minutes = 0
  let completedMinutes = 0
  for (const row of rows) {
    counts[row.status]++
    if (row.status==='pending' && row.due_date<referenceDate) overdue++
    minutes += row.snapshot.duration
    if (row.status==='approved') completedMinutes += row.snapshot.duration
  }
  const eligible = rows.length - counts.skipped
  return {
    total:rows.length,
    counts,
    overdue,
    minutes,
    completedMinutes,
    completionRate:eligible ? Math.round(counts.approved/eligible*100) : 0
  }
}

function streak(rows,referenceDate) {
  const byDate = new Map()
  for (const row of rows) {
    if (!byDate.has(row.due_date)) byDate.set(row.due_date,[])
    byDate.get(row.due_date).push(row)
  }
  let current = 0
  let longest = 0
  let running = 0
  for (const day of [...byDate.keys()].sort()) {
    if (day>referenceDate) break
    const due = byDate.get(day).filter(row=>row.status!=='skipped')
    if (!due.length) continue
    if (due.every(row=>row.status==='approved')) {
      running++
      longest=Math.max(longest,running)
    } else if (day<referenceDate) {
      running=0
    }
    current=running
  }
  return {current,longest}
}

export function report(db,range) {
  const reference = today()
  const rows = occurrences(db,range)
  const people = members(db,true)
  const memberReports = people.map(person=>{
    const assigned=rows.filter(row=>row.assignee_id===person.id)
    return {
      id:person.id,
      name:person.name,
      color:person.color,
      ...summary(assigned,reference),
      ...streak(assigned,reference)
    }
  })
  const days = daysInRange(range.start,range.end).map(day=>({
    date:day,
    ...summary(rows.filter(row=>row.due_date===day),reference)
  }))
  const categoryMap = new Map()
  for (const row of rows) {
    const key=row.snapshot.category_name || 'Uncategorized'
    if (!categoryMap.has(key)) categoryMap.set(key,[])
    categoryMap.get(key).push(row)
  }
  const categories=[...categoryMap].map(([name,items])=>({name,...summary(items,reference)}))
  const transactions=ledger(db,{start:range.start,end:range.end,limit:10000})
  const money={earned:0,spent:0,penalties:0,net:0}
  for (const row of transactions) {
    money.net+=row.amount
    if (row.amount>0) money.earned+=row.amount
    else if (row.kind==='penalty') money.penalties-=row.amount
    else money.spent-=row.amount
  }
  return {
    range,
    ...summary(rows,reference),
    ...streak(rows,reference),
    members:memberReports,
    days,
    categories,
    money
  }
}

export function dashboard(db) {
  const day=today()
  const range={start:addDays(day,-6),end:day}
  const past=report(db,range)
  const upcoming=occurrences(db,{start:day,end:addDays(day,7)})
  return {
    today:day,
    past,
    todayItems:upcoming.filter(row=>row.due_date===day),
    upcoming:upcoming.filter(row=>row.due_date>day&&row.status==='pending'),
    pendingReviews:db.prepare("SELECT COUNT(*) AS total FROM occurrences WHERE status='submitted'").get().total,
    reminders:db.prepare('SELECT * FROM reminders WHERE dismissed=0 AND due_date<=? ORDER BY due_date').all(addDays(day,7))
  }
}

export function activity(db,options={}) {
  const params=[]
  let where=''
  if (options.memberId) {
    where=' WHERE activity.member_id=?'
    params.push(options.memberId)
  }
  return db.prepare(`
    SELECT activity.*,members.name AS member_name FROM activity
    LEFT JOIN members ON members.id=activity.member_id
  `+where+' ORDER BY activity.id DESC LIMIT ?').all(...params,options.limit||100)
}

export function csvEscape(value) {
  let text=String(value??'')
  if (/^[=+\-@\t\r]/.test(text)) text="'"+text
  return '"'+text.replaceAll('"','""')+'"'
}

export function occurrenceCsv(rows) {
  const headers=['Date','Title','Member','Category','Status','Estimated minutes','Reward cents','Penalty cents']
  const body=rows.map(row=>[
    row.due_date,row.snapshot.title,row.assignee_name,row.snapshot.category_name,
    row.status,row.snapshot.duration,row.snapshot.reward,row.snapshot.penalty
  ])
  return [headers,...body].map(row=>row.map(csvEscape).join(',')).join('\r\n')+'\r\n'
}
