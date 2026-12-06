import React,{useMemo,useState} from 'react'
import { BarChart3,CheckCircle,Clock,Download,Flame,Wallet } from 'lucide-react'
import { useHousehold } from '../context/Household.jsx'
import { useResource } from '../hooks/useResource.js'
import { query } from '../services/api.js'
import { Button,Empty,Field,Metric,PageHeader,Panel,Progress,Resource,Avatar,Notice } from '../components/ui.jsx'
import { dateKey,shiftDate,startOfWeek,formatDate,rangeLabel } from '../utils/dates.js'
import { durationLabel,money,STATUS_LABELS } from '../utils/format.js'

const statusColors={
  approved:'sage',
  pending:'slate',
  submitted:'amber',
  rejected:'rose',
  skipped:'sky',
  missed:'rose'
}

function DailyChart({days}) {
  const max=Math.max(1,...days.map(day=>day.total))
  return (
    <>
      <div className="chart-legend">
        <span><i className="legend-swatch chart-approved"/> Approved</span>
        <span><i className="legend-swatch chart-incomplete"/> Other scheduled</span>
      </div>
      <div className="daily-chart" role="img" aria-label="Daily approved chores compared with scheduled chores">
        {days.map(day=>{
          const approved=day.counts.approved
          return (
            <div className="chart-day" key={day.date} title={formatDate(day.date)+': '+approved+' of '+day.total+' approved'}>
              <span className="chart-total">{day.total}</span>
              <div className="chart-bars">
                <div className="chart-bar" style={{height:day.total/max*100+'%'}}>
                  <div className="chart-incomplete" style={{height:(day.total-approved)/(day.total||1)*100+'%'}}/>
                  <div className="chart-approved" style={{height:approved/(day.total||1)*100+'%'}}/>
                </div>
              </div>
              <span className="chart-label">{formatDate(day.date)}</span>
            </div>
          )
        })}
      </div>
    </>
  )
}

function StatusBreakdown({counts,total}) {
  return (
    <div className="status-breakdown">
      {Object.entries(counts).map(([status,count])=>(
        <div className="breakdown-row" key={status}>
          <div><span>{STATUS_LABELS[status]||status}</span><strong>{count}</strong></div>
          <div className="progress-track">
            <div className={'tone-fill-'+statusColors[status]} style={{width:(total?count/total*100:0)+'%'}}/>
          </div>
        </div>
      ))}
    </div>
  )
}

function MemberReport({report}) {
  return (
    <article className="report-member">
      <div className="profile-preview">
        <Avatar name={report.name} color={report.color}/>
        <div className="grow">
          <strong>{report.name}</strong>
          <small>{report.counts.approved} approved out of {report.total} scheduled</small>
        </div>
        <strong>{report.completionRate}%</strong>
      </div>
      <Progress value={report.completionRate}/>
      <dl className="detail-grid">
        <div><dt>Current streak</dt><dd>{report.current} scheduled days</dd></div>
        <div><dt>Longest streak</dt><dd>{report.longest} scheduled days</dd></div>
        <div><dt>Completed time</dt><dd>{durationLabel(report.completedMinutes)}</dd></div>
        <div><dt>Missed</dt><dd>{report.counts.missed}</dd></div>
      </dl>
    </article>
  )
}

function CategoryReport({categories}) {
  return categories.length?(
    <div className="stack">
      {categories.map(category=>(
        <div className="category-report-row" key={category.name}>
          <div className="section-line">
            <strong>{category.name}</strong>
            <span>{category.counts.approved}/{category.total}</span>
          </div>
          <Progress value={category.completionRate}/>
          <small>{durationLabel(category.completedMinutes)} completed</small>
        </div>
      ))}
    </div>
  ):<Empty title="No category data"/>
}

export default function Reports() {
  const [start,setStart]=useState(()=>shiftDate(dateKey(),-6))
  const [end,setEnd]=useState(dateKey)
  const [applied,setApplied]=useState(()=>({start:shiftDate(dateKey(),-6),end:dateKey()}))
  const [dateError,setDateError]=useState('')
  const resource=useResource('/reports'+query(applied))
  const {currency,preferences}=useHousehold()
  const apply=(a,b)=>{
    if(!a||!b||b<a) {
      setDateError('Choose a valid start and end date.')
      return
    }
    const length=(Date.parse(b)-Date.parse(a))/86400000+1
    if(length>366) {
      setDateError('Choose a range of at most 366 days.')
      return
    }
    setDateError('')
    setStart(a)
    setEnd(b)
    setApplied({start:a,end:b})
  }
  return (
    <>
      <PageHeader title="Reports" description="Review completion patterns, household workload and reward totals."
        actions={<a className="app-button app-button-secondary" href={'/api/reports.csv'+query(applied)} download><Download size={17}/> Export CSV</a>}/>
      <Panel>
        <form className="filter-grid" onSubmit={event=>{event.preventDefault();apply(start,end)}}>
          <Field label="Start date"><input type="date" required value={start} onChange={event=>setStart(event.target.value)}/></Field>
          <Field label="End date"><input type="date" required min={start} value={end} onChange={event=>setEnd(event.target.value)}/></Field>
          <div className="filter-actions"><Button type="submit">Apply range</Button></div>
        </form>
        <div className="inline-actions">
          <Button variant="secondary" onClick={()=>apply(shiftDate(dateKey(),-6),dateKey())}>Last 7 days</Button>
          <Button variant="secondary" onClick={()=>apply(shiftDate(dateKey(),-29),dateKey())}>Last 30 days</Button>
          <Button variant="secondary" onClick={()=>apply(startOfWeek(dateKey(),preferences.weekStartsOn),dateKey())}>This week</Button>
        </div>
        <Notice>{dateError}</Notice>
      </Panel>
      <Resource resource={resource}>{report=>(
        <>
          <div className="section-line">
            <h2 className="subheading">{rangeLabel(applied.start,applied.end)}</h2>
            <span className="muted">Skipped chores excluded from completion rate</span>
          </div>
          <div className="metric-grid">
            <Metric label="Completion rate" value={report.completionRate+'%'} detail={report.counts.approved+' approved'} icon={CheckCircle}/>
            <Metric label="Time completed" value={durationLabel(report.completedMinutes)} detail={durationLabel(report.minutes)+' scheduled'} icon={Clock}/>
            <Metric label="Longest streak" value={report.longest+' days'} detail="Scheduled days with all chores approved" icon={Flame}/>
            <Metric label="Net ledger change" value={money(report.money.net,currency)} detail="Within selected dates" icon={Wallet}/>
          </div>
          <div className="two-column report-columns">
            <Panel title="Daily completion" subtitle="Hover or focus on the chart for daily counts.">
              {report.days.length>62?<Empty title="Range too large for daily chart" message="Choose 62 days or fewer for the daily visualization."/>:<DailyChart days={report.days}/>}
            </Panel>
            <Panel title="Status breakdown">
              <StatusBreakdown counts={report.counts} total={report.total}/>
            </Panel>
          </div>
          <Panel title="Member performance">
            <div className="library-grid">
              {report.members.map(member=><MemberReport key={member.id} report={member}/>)}
            </div>
          </Panel>
          <div className="two-column">
            <Panel title="Categories"><CategoryReport categories={report.categories}/></Panel>
            <Panel title="Reward summary">
              <dl className="totals-list">
                <div><dt>Credits earned</dt><dd className="positive">{money(report.money.earned,currency)}</dd></div>
                <div><dt>Penalties</dt><dd className="negative">−{money(report.money.penalties,currency)}</dd></div>
                <div><dt>Spending and deductions</dt><dd className="negative">−{money(report.money.spent,currency)}</dd></div>
                <div><dt>Net change</dt><dd>{money(report.money.net,currency)}</dd></div>
              </dl>
            </Panel>
          </div>
        </>
      )}</Resource>
    </>
  )
}
