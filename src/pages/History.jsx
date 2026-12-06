import React,{useMemo,useState} from 'react'
import { Activity,Search } from 'lucide-react'
import { useHousehold } from '../context/Household.jsx'
import { useResource } from '../hooks/useResource.js'
import { query } from '../services/api.js'
import { Badge,Button,Empty,Field,PageHeader,Panel,Resource,Select } from '../components/ui.jsx'
import { formatTimestamp,matchesSearch } from '../utils/format.js'

const groups=['chore','occurrence','member','category','routine','reminder','allowance','reward','redemption','settings']

export default function History() {
  const [member,setMember]=useState('')
  const [group,setGroup]=useState('')
  const [search,setSearch]=useState('')
  const [limit,setLimit]=useState('100')
  const {people}=useHousehold()
  const resource=useResource('/activity'+query({member,limit}),[])
  const filtered=useMemo(()=>resource.data.filter(row=>
    (!group||row.entity_type===group)&&
    [row.message,row.action,row.member_name,row.entity_type].some(value=>matchesSearch(value,search))
  ),[resource.data,search,group])
  return (
    <>
      <PageHeader title="Activity history" description="Inspect the changes and completed actions recorded by the local application."/>
      <Panel>
        <div className="filter-grid">
          <Field label="Search history">
            <div className="search-input"><Search size={17}/><input value={search} onChange={event=>setSearch(event.target.value)} placeholder="Search actions"/></div>
          </Field>
          <Field label="Member">
            <Select value={member} onChange={setMember} placeholder="All members" options={people.map(row=>({value:row.id,label:row.name}))}/>
          </Field>
          <Field label="Record type">
            <Select value={group} onChange={setGroup} placeholder="All types" options={groups.map(value=>({value,label:value}))}/>
          </Field>
          <Field label="Recent records">
            <Select value={limit} onChange={setLimit} options={['50','100','250','500','1000'].map(value=>({value,label:value}))}/>
          </Field>
        </div>
        <div className="section-line"><span className="muted">{filtered.length} matching records</span><Button variant="secondary" onClick={resource.reload}>Refresh</Button></div>
      </Panel>
      <Resource resource={resource}>{()=>(
        <Panel title="Recent activity">
          {filtered.length?<ol className="activity-timeline">
            {filtered.map(row=>(
              <li key={row.id}>
                <span className="activity-icon"><Activity size={17}/></span>
                <div className="grow">
                  <div className="inline-meta">
                    <Badge tone={row.action==='approved'?'sage':row.action==='rejected'?'rose':'slate'}>{row.action}</Badge>
                    <span>{row.entity_type}</span>
                  </div>
                  <strong>{row.message}</strong>
                  <small>{row.member_name||'Household'} · {formatTimestamp(row.created_at)}</small>
                </div>
              </li>
            ))}
          </ol>:<Empty title="No matching activity" message="New changes will appear here."/>}
        </Panel>
      )}</Resource>
    </>
  )
}
