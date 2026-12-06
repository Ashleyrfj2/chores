import React from 'react'
import { CalendarDays, CheckCircle, Clock, Gift, ShieldCheck, TrendingUp } from 'lucide-react'
import { useResource } from '../hooks/useResource.js'
import { useHousehold } from '../context/Household.jsx'
import { Button,PageHeader,Panel,Resource,Metric,Progress,Avatar,Empty,Badge } from '../components/ui.jsx'
import OccurrenceCard from '../components/OccurrenceCard.jsx'
import { money,durationLabel } from '../utils/format.js'
import { formatDate } from '../utils/dates.js'

export default function Dashboard({navigate}) {
  const resource=useResource('/dashboard')
  const {people,currency}=useHousehold()
  return (
    <>
      <PageHeader title="Household overview" description="See today’s tasks, upcoming work and progress at a glance."
        actions={<Button onClick={()=>navigate('calendar')}><CalendarDays size={17}/> Open calendar</Button>}/>
      <Resource resource={resource}>{data=>{
        const done=data.todayItems.filter(item=>item.status==='approved').length
        return (
          <>
            <div className="metric-grid">
              <Metric label="Today's chores" value={done+' / '+data.todayItems.length} detail="Approved / scheduled" icon={CheckCircle}/>
              <Metric label="Pending approvals" value={data.pendingReviews} detail="Waiting for a review" icon={ShieldCheck}/>
              <Metric label="7-day completion" value={data.past.completionRate+'%'} detail={data.past.counts.approved+' approved chores'} icon={TrendingUp}/>
              <Metric label="Upcoming work" value={data.upcoming.length} detail="Next seven days" icon={Clock}/>
            </div>
            <div className="two-column dashboard-columns">
              <Panel title="Today's checklist" subtitle={formatDate(data.today,{weekday:'long',month:'long',day:'numeric'})}>
                <Progress value={done} max={data.todayItems.length} label="Approved today"/>
                <div className="stack">
                  {data.todayItems.length?data.todayItems.map(item=>(
                    <OccurrenceCard key={item.id} item={item} onChange={resource.reload}/>
                  )):<Empty title="No chores scheduled today" message="Add a chore or review the calendar." action={<Button onClick={()=>navigate('chores')}>Chore library</Button>}/>}
                </div>
              </Panel>
              <div className="stack">
                <Panel title="Household members" actions={<Button variant="secondary" onClick={()=>navigate('members')}>Manage</Button>}>
                  {people.length?people.map(person=>{
                    const progress=data.past.members.find(row=>row.id===person.id)
                    return (
                      <div className="member-summary" key={person.id}>
                        <Avatar name={person.name} color={person.color}/>
                        <div className="grow">
                          <strong>{person.name}</strong>
                          <small>{progress?.counts.approved||0} approved this week</small>
                          <Progress value={progress?.completionRate||0}/>
                        </div>
                        <span className="balance">{money(person.balance,currency)}</span>
                      </div>
                    )
                  }):<Empty title="No active members"/>}
                </Panel>
                <Panel title="Upcoming chores">
                  {data.upcoming.length?data.upcoming.slice(0,6).map(item=>(
                    <div className="summary-row" key={item.id}>
                      <div><strong>{item.snapshot.title}</strong><small>{item.assignee_name||'Unassigned'}</small></div>
                      <span>{formatDate(item.due_date)}</span>
                    </div>
                  )):<Empty title="No upcoming chores"/>}
                  <Button variant="secondary" onClick={()=>navigate('calendar')}>See full schedule</Button>
                </Panel>
                <Panel title="Reminders" actions={<Button variant="secondary" onClick={()=>navigate('reminders')}>Manage</Button>}>
                  {data.reminders.length?data.reminders.slice(0,5).map(item=>(
                    <div className="summary-row" key={item.id}>
                      <strong>{item.title}</strong><Badge tone={item.due_date<data.today?'rose':'amber'}>{formatDate(item.due_date)}</Badge>
                    </div>
                  )):<Empty title="All caught up"/>}
                </Panel>
              </div>
            </div>
          </>
        )
      }}</Resource>
    </>
  )
}
