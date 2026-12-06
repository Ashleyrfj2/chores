export const DAY_NAMES=['Sun','Mon','Tue','Wed','Thu','Fri','Sat']
export const FULL_DAY_NAMES=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday']

export function dateKey(value=new Date()) {
  const y=value.getFullYear()
  const m=String(value.getMonth()+1).padStart(2,'0')
  const d=String(value.getDate()).padStart(2,'0')
  return y+'-'+m+'-'+d
}

export function parseDate(value) {
  return new Date(value+'T12:00:00')
}

export function shiftDate(value,days) {
  const result=parseDate(value)
  result.setDate(result.getDate()+days)
  return dateKey(result)
}

export function shiftMonth(value,months) {
  const result=parseDate(value)
  result.setDate(1)
  result.setMonth(result.getMonth()+months)
  return dateKey(result)
}

export function startOfWeek(value,firstDay='monday') {
  const day=parseDate(value).getDay()
  const offset=firstDay==='sunday'?day:(day+6)%7
  return shiftDate(value,-offset)
}

export function endOfMonth(value) {
  return shiftDate(shiftMonth(value,1),-1)
}

export function enumerateDays(start,end) {
  const days=[]
  for(let current=start;current<=end&&days.length<366;current=shiftDate(current,1)) {
    days.push(current)
  }
  return days
}

export function formatDate(value,options={month:'short',day:'numeric'}) {
  if (!value) return '—'
  return new Intl.DateTimeFormat(undefined,options).format(parseDate(value))
}

export function monthLabel(value) {
  return formatDate(value,{month:'long',year:'numeric'})
}

export function rangeLabel(start,end) {
  return start===end
    ? formatDate(start,{weekday:'long',month:'long',day:'numeric',year:'numeric'})
    : formatDate(start)+' – '+formatDate(end,{month:'short',day:'numeric',year:'numeric'})
}

export function calendarRange(anchor,view,firstDay='monday') {
  if(view==='day') return {start:anchor,end:anchor}
  if(view==='week') {
    const start=startOfWeek(anchor,firstDay)
    return {start,end:shiftDate(start,6)}
  }
  const first=anchor.slice(0,7)+'-01'
  const last=endOfMonth(anchor)
  const start=startOfWeek(first,firstDay)
  const end=shiftDate(startOfWeek(last,firstDay),6)
  return {start,end}
}

export function navigateCalendar(anchor,view,direction) {
  if(view==='month') return shiftMonth(anchor,direction)
  return shiftDate(anchor,direction*(view==='week'?7:1))
}

export function relativeDay(value) {
  const today=dateKey()
  if(value===today) return 'Today'
  if(value===shiftDate(today,1)) return 'Tomorrow'
  if(value===shiftDate(today,-1)) return 'Yesterday'
  return formatDate(value,{weekday:'short',month:'short',day:'numeric'})
}
