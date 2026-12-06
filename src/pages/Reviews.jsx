import React,{useState} from 'react'
import { CheckCircle,Clock,ShieldCheck,XCircle } from 'lucide-react'
import { Button,Empty,Field,Modal,Notice,PageHeader,Panel,Progress,Resource,Select,Status } from '../components/ui.jsx'
import { useHousehold } from '../context/Household.jsx'
import { useResource,useAction } from '../hooks/useResource.js'
import { request } from '../services/api.js'
import { money } from '../utils/format.js'
import { formatDate } from '../utils/dates.js'

function ReviewDialog({item,mode,onClose,onSaved}) {
  const [note,setNote]=useState('')
  const action=useAction(onSaved)
  const {currency}=useHousehold()
  const task=item.snapshot
  return (
    <Modal title={mode==='approve'?'Approve chore':'Request revision'} description={task.title} onClose={onClose}>
      <form className="stack" onSubmit={event=>{
        event.preventDefault()
        action.run(()=>request('/occurrences/'+item.id,{method:'PATCH',body:{action:mode,note}}))
      }}>
        {mode==='approve'&&<p>Approval grants {money(task.reward,currency)} to {item.assignee_name||'the assigned member'}.</p>}
        <Field label={mode==='approve'?'Review note':'Reason for revision'} required={mode==='reject'}>
          <textarea rows={4} value={note} maxLength={1000} required={mode==='reject'} onChange={event=>setNote(event.target.value)}/>
        </Field>
        <Notice>{action.error}</Notice>
        <div className="form-actions">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" variant={mode==='reject'?'danger':'primary'} busy={action.busy}>{mode==='approve'?'Approve':'Return for revision'}</Button>
        </div>
      </form>
    </Modal>
  )
}

function ReviewCard({item,currency,onReview}) {
  return (
    <article className="review-card">
      <div className="section-line">
        <div><h3>{item.snapshot.title}</h3><p className="muted">{item.assignee_name||'Unassigned'} · {formatDate(item.due_date)}</p></div>
        <Status value={item.status}/>
      </div>
      {item.snapshot.description&&<p>{item.snapshot.description}</p>}
      <Progress value={item.checked_steps.length} max={item.snapshot.steps.length||1} label="Checklist completed"/>
      <ul className="review-checklist">
        {item.snapshot.steps.map((step,index)=>(
          <li key={index}>{item.checked_steps.includes(index)?<CheckCircle size={16}/>:<Clock size={16}/>} {step}</li>
        ))}
      </ul>
      {item.notes&&<blockquote className="review-note">{item.notes}</blockquote>}
      <div className="section-line">
        <strong>{money(item.snapshot.reward,currency)} reward</strong>
        <div className="inline-actions">
          <Button variant="secondary" onClick={()=>onReview('reject')}><XCircle size={16}/> Revise</Button>
          <Button onClick={()=>onReview('approve')}><ShieldCheck size={16}/> Approve</Button>
        </div>
      </div>
    </article>
  )
}

export default function Reviews() {
  const [member,setMember]=useState('')
  const [dialog,setDialog]=useState(null)
  const {people,currency,refreshPeople}=useHousehold()
  const resource=useResource('/reviews',[])
  const rows=resource.data.filter(row=>!member||row.assignee_id===member)
  return (
    <>
      <PageHeader title="Approval queue" description="Review submitted chores and approve their associated rewards."/>
      <Notice kind="info">This local demo lets you exercise both household roles without real accounts or passwords.</Notice>
      <Panel>
        <div className="section-line">
          <Field label="Filter by member">
            <Select value={member} onChange={setMember} placeholder="All members" options={people.map(row=>({value:row.id,label:row.name}))}/>
          </Field>
          <strong>{rows.length} awaiting review</strong>
        </div>
      </Panel>
      <Resource resource={resource}>{()=>(
        rows.length?<div className="library-grid">{rows.map(item=>(
          <ReviewCard key={item.id} item={item} currency={currency} onReview={mode=>setDialog({item,mode})}/>
        ))}</div>:<Panel><Empty title="Approval queue is clear" message="Submitted chores will appear here."/></Panel>
      )}</Resource>
      {dialog&&<ReviewDialog {...dialog} onClose={()=>setDialog(null)} onSaved={()=>{
        setDialog(null)
        refreshPeople()
        resource.reload()
      }}/>}
    </>
  )
}
