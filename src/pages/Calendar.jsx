import React,{useMemo,useState} from 'react'
import { ChevronLeft,ChevronRight,CalendarDays } from 'lucide-react'
import { useHousehold } from '../context/Household.jsx'
import { useResource } from '../hooks/useResource.js'
import { query } from '../services/api.js'
import { Button,Empty,Field,IconButton,Panel,PageHeader,Resource,Select,Tabs,Status } from '../components/ui.jsx'
import OccurrenceCard from '../components/OccurrenceCard.jsx'
import { dateKey,calendarRange,navigateCalendar,enumerateDays,formatDate,monthLabel,rangeLabel } from '../utils/dates.js'
import { STATUS_OPTIONS } from '../utils/format.js'

const views=[
  {value:'day',label:'Day'},
  {value:'week',label:'Week'},
  {value:'month',label:'Month'}
]

function groupByDay(rows) {
  const grouped={}
  for(const row of rows) {
    if(!grouped[row.due_date]) grouped[row.due_date]=[]
    grouped[row.due_date].push(row)
  }
  return grouped
}

function CalendarMonth({anchor,days,grouped,onSelect}) {
  const headers=days.slice(0,7)
  return (
    <div className="calendar-month">
      {headers.map(day=>(
        <div className="calendar-weekday" key={day}>{formatDate(day,{weekday:'short'})}</div>
      ))}
      {days.map(day=>{
        const tasks=grouped[day]||[]
        const outside=day.slice(0,7)!==anchor.slice(0,7)
        const approved=tasks.filter(task=>task.status==='approved').length
        return (
          <button type="button" key={day} className={'calendar-cell '+(outside?'outside-month ':'')+(day===dateKey()?'calendar-today':'')} onClick={()=>onSelect(day)}
            aria-label={formatDate(day,{dateStyle:'full'})+', '+tasks.length+' chores'}>
            <span className="calendar-cell-date">{Number(day.slice(8))}</span>
            {tasks.slice(0,3).map(task=>(
              <span key={task.id} className={'calendar-event event-'+task.status}>{task.snapshot.title}</span>
            ))}
            {tasks.length>3&&<small>+{tasks.length-3} more</small>}
            {tasks.length>0&&<small className="calendar-completed">{approved}/{tasks.length} done</small>}
          </button>
        )
      })}
    </div>
  )
}

function CalendarWeek({days,grouped,onSelect}) {
  return (
    <div className="calendar-week">
      {days.map(day=>{
        const tasks=grouped[day]||[]
        return (
          <section key={day} className={'week-column '+(day===dateKey()?'week-today':'')}>
            <button type="button" className="week-column-heading" onClick={()=>onSelect(day)}>
              <span>{formatDate(day,{weekday:'short'})}</span>
              <strong>{Number(day.slice(8))}</strong>
            </button>
            <div className="week-column-items">
              {tasks.length?tasks.map(task=>(
                <button type="button" key={task.id} className={'week-task event-'+task.status} onClick={()=>onSelect(day)}>
                  <strong>{task.snapshot.title}</strong>
                  <small>{task.assignee_name||'Unassigned'}</small>
                  <Status value={task.status}/>
                </button>
              )):<span className="muted">No chores</span>}
            </div>
          </section>
        )
      })}
    </div>
  )
}

export default function Calendar({navigate}) {
  const [view,setView]=useState('week')
  const [anchor,setAnchor]=useState(dateKey)
  const [member,setMember]=useState('')
  const [status,setStatus]=useState('')
  const {people,preferences}=useHousehold()
  const range=calendarRange(anchor,view,preferences.weekStartsOn)
  const resource=useResource('/occurrences'+query({...range,member,status}),[])
  const days=useMemo(()=>enumerateDays(range.start,range.end),[range.start,range.end])
  const grouped=useMemo(()=>groupByDay(resource.data),[resource.data])
  const selectDay=day=>{
    setAnchor(day)
    setView('day')
  }
  const changePeriod=direction=>setAnchor(day=>navigateCalendar(day,view,direction))
  return (
    <>
      <PageHeader title="Chore calendar" description="Review recurring chores by day, week or month."
        actions={<Button onClick={()=>navigate('chores')}>Manage schedules</Button>}/>
      <Panel>
        <div className="calendar-toolbar">
          <div className="inline-actions">
            <IconButton label="Previous period" onClick={()=>changePeriod(-1)}><ChevronLeft size={19}/></IconButton>
            <IconButton label="Next period" onClick={()=>changePeriod(1)}><ChevronRight size={19}/></IconButton>
            <Button variant="secondary" onClick={()=>setAnchor(dateKey())}>Today</Button>
          </div>
          <h2 className="calendar-title">{view==='month'?monthLabel(anchor):rangeLabel(range.start,range.end)}</h2>
          <Tabs label="Calendar view" items={views} value={view} onChange={setView}/>
        </div>
        <div className="filter-grid calendar-filters">
          <Field label="Member">
            <Select value={member} onChange={setMember} placeholder="All members" options={[
              {value:'unassigned',label:'Unassigned'},
              ...people.map(row=>({value:row.id,label:row.name}))
            ]}/>
          </Field>
          <Field label="Status">
            <Select value={status} onChange={setStatus} placeholder="All statuses" options={STATUS_OPTIONS}/>
          </Field>
          <Field label="Jump to date">
            <input type="date" value={anchor} onChange={event=>{if(event.target.value)setAnchor(event.target.value)}}/>
          </Field>
        </div>
        <Resource resource={resource}>{rows=>(
          view==='month'?<CalendarMonth anchor={anchor} days={days} grouped={grouped} onSelect={selectDay}/>:
          view==='week'?<CalendarWeek days={days} grouped={grouped} onSelect={selectDay}/>:
          rows.length?<div className="stack">{rows.map(item=><OccurrenceCard key={item.id} item={item} onChange={resource.reload}/>)}</div>:
          <Empty title="No chores for this day" message="Try another date or change your filters."/>
        )}</Resource>
      </Panel>
    </>
  )
}
