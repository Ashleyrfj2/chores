import React,{useMemo,useState} from 'react'
import { Archive, Copy, Edit2, Plus, Search, RotateCcw } from 'lucide-react'
import { Badge,Button,Confirm,Empty,Field,Notice,Panel,PageHeader,Resource,Select,Toggle } from '../components/ui.jsx'
import ChoreEditor from '../components/ChoreEditor.jsx'
import { useAction,useResource } from '../hooks/useResource.js'
import { useHousehold } from '../context/Household.jsx'
import { request,query } from '../services/api.js'
import { durationLabel,matchesSearch,money,scheduleLabel } from '../utils/format.js'
import { formatDate } from '../utils/dates.js'

const sortOptions=[
  {value:'title',label:'Title'},
  {value:'priority',label:'Priority'},
  {value:'duration',label:'Duration'},
  {value:'reward',label:'Reward'}
]

function sortChores(rows,sort) {
  const order={high:0,normal:1,low:2}
  return [...rows].sort((a,b)=>{
    if(sort==='priority') return order[a.priority]-order[b.priority]||a.title.localeCompare(b.title)
    if(sort==='duration') return a.duration-b.duration||a.title.localeCompare(b.title)
    if(sort==='reward') return b.reward-a.reward||a.title.localeCompare(b.title)
    return a.title.localeCompare(b.title)
  })
}

function ChoreCard({chore,currency,onEdit,onDuplicate,onArchive,busy}) {
  return (
    <article className="library-card">
      <div className="section-line">
        <div>
          <Badge tone={chore.archived?'slate':chore.priority==='high'?'rose':'sage'}>{chore.archived?'Archived':chore.priority+' priority'}</Badge>
          <h3>{chore.title}</h3>
        </div>
        <Badge>{scheduleLabel(chore.schedule)}</Badge>
      </div>
      <p className="muted library-description">{chore.description||'No description provided.'}</p>
      <dl className="detail-grid">
        <div><dt>Assigned to</dt><dd>{chore.assignee_name||'Unassigned'}</dd></div>
        <div><dt>Category</dt><dd>{chore.category_name||'Uncategorized'}</dd></div>
        <div><dt>Time estimate</dt><dd>{durationLabel(chore.duration)}</dd></div>
        <div><dt>Checklist</dt><dd>{chore.steps.length} steps</dd></div>
        <div><dt>Reward</dt><dd>{money(chore.reward,currency)}</dd></div>
        <div><dt>Review</dt><dd>{chore.requires_approval?'Required':'Automatic'}</dd></div>
      </dl>
      <div className="library-schedule">
        Starts {formatDate(chore.schedule.start)}
        {chore.schedule.end&&' · Ends '+formatDate(chore.schedule.end)}
      </div>
      <div className="inline-actions">
        <Button variant="secondary" disabled={busy} onClick={onEdit}><Edit2 size={15}/> Edit</Button>
        <Button variant="secondary" disabled={busy} onClick={onDuplicate}><Copy size={15}/> Duplicate</Button>
        <Button variant="ghost" disabled={busy} onClick={onArchive}>
          {chore.archived?<RotateCcw size={15}/>:<Archive size={15}/>}
          {chore.archived?'Restore':'Archive'}
        </Button>
      </div>
    </article>
  )
}

export default function Chores() {
  const {people,categories,currency}=useHousehold()
  const [search,setSearch]=useState('')
  const [category,setCategory]=useState('')
  const [person,setPerson]=useState('')
  const [archived,setArchived]=useState(false)
  const [sort,setSort]=useState('title')
  const [editor,setEditor]=useState(null)
  const [confirm,setConfirm]=useState(null)
  const resource=useResource('/chores'+query({archived,category,member:person}),[])
  const action=useAction(()=>{
    resource.reload()
    setConfirm(null)
  })
  const visible=useMemo(()=>sortChores(resource.data.filter(row=>
    [row.title,row.description,row.category_name,row.assignee_name].some(value=>matchesSearch(value,search))
  ),sort),[resource.data,search,sort])
  return (
    <>
      <PageHeader title="Chore library" description="Manage reusable chores, schedules, checklist steps and reward rules."
        actions={<Button onClick={()=>setEditor({chore:null})}><Plus size={18}/> New chore</Button>}/>
      <Panel>
        <div className="filter-grid">
          <Field label="Search chores">
            <div className="search-input"><Search size={17}/><input value={search} placeholder="Search title or category" onChange={event=>setSearch(event.target.value)}/></div>
          </Field>
          <Field label="Category">
            <Select value={category} onChange={setCategory} placeholder="All categories" options={categories.map(row=>({value:row.id,label:row.name}))}/>
          </Field>
          <Field label="Member">
            <Select value={person} onChange={setPerson} placeholder="All members" options={people.map(row=>({value:row.id,label:row.name}))}/>
          </Field>
          <Field label="Sort by">
            <Select value={sort} onChange={setSort} options={sortOptions}/>
          </Field>
        </div>
        <div className="section-line">
          <Toggle checked={archived} onChange={setArchived}>Include archived chores</Toggle>
          <span className="muted">{visible.length} results</span>
        </div>
      </Panel>
      <Notice>{action.error}</Notice>
      <Resource resource={resource}>{()=>(
        visible.length?<div className="library-grid">{visible.map(chore=>(
          <ChoreCard key={chore.id} chore={chore} currency={currency} busy={action.busy}
            onEdit={()=>setEditor({chore})}
            onDuplicate={()=>action.run(()=>request('/chores/'+chore.id+'/duplicate',{method:'POST',body:{}}))}
            onArchive={()=>setConfirm(chore)}/>
        ))}</div>:<Panel><Empty title="No matching chores" message="Adjust your filters or create a new chore."/></Panel>
      )}</Resource>
      {editor&&<ChoreEditor chore={editor.chore} onClose={()=>setEditor(null)} onSaved={()=>{setEditor(null);resource.reload()}}/>}
      {confirm&&<Confirm title={confirm.archived?'Restore chore?':'Archive chore?'}
        message={confirm.archived?'This template will be available for future scheduling again.':'Past and started occurrences are preserved. Future untouched occurrences will be removed.'}
        confirmLabel={confirm.archived?'Restore':'Archive'} danger={!confirm.archived} busy={action.busy} error={action.error}
        onClose={()=>setConfirm(null)} onConfirm={()=>action.run(()=>request('/chores/'+confirm.id,{method:'PATCH',body:{archived:!confirm.archived}}))}/>}
    </>
  )
}
