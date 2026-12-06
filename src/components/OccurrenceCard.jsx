import React,{useState} from 'react'
import { Check, ChevronDown, ChevronUp, Clock, User } from 'lucide-react'
import { Button,Badge,Field,Select,Status,Progress,Notice,Confirm } from './ui.jsx'
import { useAction } from '../hooks/useResource.js'
import { useHousehold } from '../context/Household.jsx'
import { request } from '../services/api.js'
import { durationLabel,money } from '../utils/format.js'
import { dateKey,relativeDay } from '../utils/dates.js'

export default function OccurrenceCard({item,onChange,compact=false}) {
  const [expanded,setExpanded]=useState(false)
  const [notes,setNotes]=useState(item.notes||'')
  const [confirmation,setConfirmation]=useState(null)
  const {people,currency,refreshPeople}=useHousehold()
  const action=useAction(()=>{
    refreshPeople()
    onChange?.()
  })
  const task=item.snapshot
  const editable=['pending','rejected'].includes(item.status)
  const canReopen=['missed','skipped','rejected'].includes(item.status)
  const checked=new Set(item.checked_steps)
  const completed=checked.size===task.steps.length
  const update=body=>action.run(()=>request('/occurrences/'+item.id,{method:'PATCH',body}))
  const perform=async body=>{
    const result=await update(body)
    if(result) setConfirmation(null)
  }
  return (
    <article className={'occurrence-card '+(compact?'compact-card':'')}>
      <button type="button" className="occurrence-heading" aria-expanded={expanded} onClick={()=>setExpanded(value=>!value)}>
        <span className={'task-mark '+(item.status==='approved'?'task-mark-done':'')}>
          {item.status==='approved'?<Check size={19}/>:task.steps.length?checked.size+'/'+task.steps.length:'•'}
        </span>
        <span className="occurrence-title">
          <strong>{task.title}</strong>
          <span>{item.assignee_name||'Unassigned'} · {relativeDay(item.due_date)} · {durationLabel(task.duration)}</span>
        </span>
        <Status value={item.status}/>
        {expanded?<ChevronUp size={17}/>:<ChevronDown size={17}/>}
      </button>
      {expanded&&(
        <div className="occurrence-details">
          {task.description&&<p>{task.description}</p>}
          <div className="inline-meta">
            {task.category_name&&<Badge>{task.category_name}</Badge>}
            <Badge tone={task.priority==='high'?'rose':'slate'}>{task.priority} priority</Badge>
            {task.reward>0&&<Badge tone="sage">+{money(task.reward,currency)}</Badge>}
            {task.penalty>0&&<Badge tone="rose">Penalty {money(task.penalty,currency)}</Badge>}
          </div>
          {item.review_note&&<Notice kind="info">{item.review_note}</Notice>}
          {task.steps.length>0&&(
            <>
              <Progress value={checked.size} max={task.steps.length} label="Checklist"/>
              <div className="checklist">
                {task.steps.map((step,index)=>(
                  <label key={index} className={'checklist-row '+(checked.has(index)?'checked':'')}>
                    <input type="checkbox" checked={checked.has(index)} disabled={!editable||action.busy}
                      onChange={event=>update({action:'step',index,completed:event.target.checked})}/>
                    <span>{step}</span>
                  </label>
                ))}
              </div>
            </>
          )}
          {editable&&(
            <>
              <Field label="Assigned to">
                <Select value={item.assignee_id||''} placeholder="Unassigned" disabled={action.busy}
                  options={people.map(person=>({value:person.id,label:person.name}))}
                  onChange={value=>update({action:'assign',member_id:value||null})}/>
              </Field>
              <Field label="Completion notes">
                <textarea rows={2} value={notes} maxLength={2000} onChange={event=>setNotes(event.target.value)}/>
              </Field>
              {notes!==item.notes&&<Button variant="secondary" busy={action.busy} onClick={()=>update({action:'notes',notes})}>Save notes</Button>}
              <div className="inline-actions">
                <Button busy={action.busy} disabled={!completed||!item.assignee_id||notes!==item.notes}
                  onClick={()=>update({action:'submit'})}>{task.requires_approval?'Submit for review':'Complete chore'}</Button>
                <Button variant="secondary" disabled={action.busy} onClick={()=>setConfirmation('skip')}>Skip</Button>
                {item.due_date<dateKey()&&<Button variant="secondary" disabled={action.busy} onClick={()=>setConfirmation('miss')}>Mark missed</Button>}
              </div>
            </>
          )}
          {!editable&&item.notes&&<p className="muted">Notes: {item.notes}</p>}
          {canReopen&&<Button variant="secondary" disabled={action.busy} onClick={()=>setConfirmation('reopen')}>Reopen chore</Button>}
          <Notice>{action.error}</Notice>
        </div>
      )}
      {confirmation&&(
        <Confirm title={confirmation==='miss'?'Mark missed?':confirmation==='skip'?'Skip this occurrence?':'Reopen this occurrence?'}
          message={confirmation==='miss'?'This may apply the configured penalty.':confirmation==='skip'?'Skipped chores are excluded from completion-rate calculations.':'This returns the chore to the to-do list.'}
          onClose={()=>setConfirmation(null)} onConfirm={()=>perform({action:confirmation})} busy={action.busy} error={action.error}/>
      )}
    </article>
  )
}
