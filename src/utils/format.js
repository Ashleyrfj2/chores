export const COLORS=['sage','sky','amber','indigo','rose','slate']

export const STATUS_LABELS={
  pending:'To do',
  submitted:'Awaiting review',
  approved:'Approved',
  rejected:'Needs revision',
  skipped:'Skipped',
  missed:'Missed'
}

export const STATUS_OPTIONS=Object.entries(STATUS_LABELS).map(([value,label])=>({value,label}))

export function money(cents,currency='USD') {
  if(currency==='POINTS') return (cents/100).toLocaleString(undefined,{maximumFractionDigits:2})+' pts'
  return new Intl.NumberFormat(undefined,{style:'currency',currency}).format((cents || 0)/100)
}

export function cents(value) {
  const parsed=Number(value)
  if(!Number.isFinite(parsed)) return 0
  return Math.round(parsed*100)
}

export function amountInput(value) {
  return ((value || 0)/100).toFixed(2)
}

export function durationLabel(minutes) {
  if(minutes<60) return minutes+' min'
  const hours=Math.floor(minutes/60)
  const remainder=minutes%60
  return hours+'h'+(remainder?' '+remainder+'m':'')
}

export function initials(name) {
  return String(name||'?').trim().split(/\s+/).slice(0,2).map(word=>word[0]?.toUpperCase()).join('')
}

export function scheduleLabel(schedule) {
  const n=schedule.interval || 1
  switch(schedule.frequency) {
    case 'once': return 'One time'
    case 'daily': return n===1?'Daily':'Every '+n+' days'
    case 'weekly': return n===1?'Weekly':'Every '+n+' weeks'
    case 'monthly': return n===1?'Monthly':'Every '+n+' months'
    default: return 'Custom'
  }
}

export function matchesSearch(value,term) {
  const search=term.trim().toLowerCase()
  if(!search) return true
  return String(value ?? '').toLowerCase().includes(search)
}

export function downloadJson(data,name) {
  const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'})
  const url=URL.createObjectURL(blob)
  const anchor=document.createElement('a')
  anchor.href=url
  anchor.download=name
  anchor.click()
  setTimeout(()=>URL.revokeObjectURL(url),1000)
}

export function formatTimestamp(value) {
  if(!value) return '—'
  const normalized=value.includes('T')?value:value.replace(' ','T')+'Z'
  const date=new Date(normalized)
  if(Number.isNaN(date.valueOf())) return value
  return new Intl.DateTimeFormat(undefined,{
    dateStyle:'medium',
    timeStyle:'short'
  }).format(date)
}
