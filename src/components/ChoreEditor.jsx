import React,{useState} from 'react'
import { ArrowDown,ArrowUp,Plus,Trash2 } from 'lucide-react'
import { Button,Field,Select,Toggle,Modal,Notice,IconButton } from './ui.jsx'
import { useHousehold } from '../context/Household.jsx'
import { useAction } from '../hooks/useResource.js'
import { request } from '../services/api.js'
import { dateKey,DAY_NAMES } from '../utils/dates.js'
import { amountInput,cents } from '../utils/format.js'

const frequencies=[
  {value:'once',label:'One time'},
  {value:'daily',label:'Daily'},
  {value:'weekly',label:'Weekly'},
  {value:'monthly',label:'Monthly'}
]

function initialValue(chore) {
  return {
    title:chore?.title||'',
    description:chore?.description||'',
    category_id:chore?.category_id||'',
    assignee_id:chore?.assignee_id||'',
    priority:chore?.priority||'normal',
    duration:chore?.duration||15,
    reward:amountInput(chore?.reward),
    penalty:amountInput(chore?.penalty),
    requires_approval:chore?.requires_approval??true,
    steps:chore?.steps?.slice()||[],
    schedule:{
      frequency:chore?.schedule?.frequency||'daily',
      start:chore?.schedule?.start||dateKey(),
      end:chore?.schedule?.end||'',
      interval:chore?.schedule?.interval||1,
      weekdays:chore?.schedule?.weekdays?.slice()||[],
      monthDay:chore?.schedule?.monthDay||Number(dateKey().slice(8)),
      clampMonthEnd:chore?.schedule?.clampMonthEnd??true
    }
  }
}

function WeekdayPicker({selected,onChange}) {
  return (
    <div className="weekday-picker" role="group" aria-label="Repeat on weekdays">
      {DAY_NAMES.map((label,index)=>(
        <button type="button" key={index} className={selected.includes(index)?'selected':''} aria-pressed={selected.includes(index)}
          onClick={()=>onChange(selected.includes(index)?selected.filter(day=>day!==index):[...selected,index].sort((a,b)=>a-b))}>
          {label}
        </button>
      ))}
    </div>
  )
}

function ScheduleEditor({value,onChange}) {
  const set=(key,val)=>onChange({...value,[key]:val})
  return (
    <div className="editor-section">
      <h3>Schedule</h3>
      <div className="form-grid">
        <Field label="Repeat">
          <Select options={frequencies} value={value.frequency} onChange={val=>set('frequency',val)}/>
        </Field>
        <Field label="Start date" required>
          <input type="date" value={value.start} required onChange={event=>set('start',event.target.value)}/>
        </Field>
        {value.frequency!=='once'&&(
          <>
            <Field label="Repeat interval">
              <input type="number" min="1" max="52" required value={value.interval} onChange={event=>set('interval',event.target.value)}/>
            </Field>
            <Field label="End date" description="Leave empty for no end date.">
              <input type="date" min={value.start} value={value.end} onChange={event=>set('end',event.target.value)}/>
            </Field>
          </>
        )}
      </div>
      {value.frequency==='weekly'&&(
        <>
          <p className="field-label">Repeat on</p>
          <WeekdayPicker selected={value.weekdays} onChange={val=>set('weekdays',val)}/>
          {!value.weekdays.length&&<p className="field-help">If no day is selected, the start date’s weekday is used.</p>}
        </>
      )}
      {value.frequency==='monthly'&&(
        <div className="stack">
          <Field label="Day of month">
            <input type="number" min="1" max="31" required value={value.monthDay} onChange={event=>set('monthDay',event.target.value)}/>
          </Field>
          <Toggle checked={value.clampMonthEnd} onChange={val=>set('clampMonthEnd',val)}>Use the last day in shorter months</Toggle>
        </div>
      )}
    </div>
  )
}

function ChecklistEditor({steps,onChange}) {
  const update=(index,text)=>onChange(steps.map((step,i)=>i===index?text:step))
  const move=(index,direction)=>{
    const target=index+direction
    if(target<0||target>=steps.length) return
    const result=[...steps]
    ;[result[index],result[target]]=[result[target],result[index]]
    onChange(result)
  }
  return (
    <div className="editor-section">
      <div className="section-line">
        <div><h3>Checklist</h3><p className="muted">Define the steps needed to complete this chore.</p></div>
        <Button variant="secondary" disabled={steps.length>=50} onClick={()=>onChange([...steps,''])}><Plus size={15}/> Add step</Button>
      </div>
      {!steps.length&&<p className="muted">No checklist. The chore can be completed directly.</p>}
      {steps.map((step,index)=>(
        <div className="checklist-editor-row" key={index}>
          <span className="step-number">{index+1}</span>
          <input aria-label={'Step '+(index+1)} value={step} maxLength={120} required onChange={event=>update(index,event.target.value)}/>
          <IconButton label="Move step up" disabled={index===0} onClick={()=>move(index,-1)}><ArrowUp size={16}/></IconButton>
          <IconButton label="Move step down" disabled={index===steps.length-1} onClick={()=>move(index,1)}><ArrowDown size={16}/></IconButton>
          <IconButton label="Remove step" onClick={()=>onChange(steps.filter((_,i)=>i!==index))}><Trash2 size={16}/></IconButton>
        </div>
      ))}
    </div>
  )
}

export default function ChoreEditor({chore,onClose,onSaved}) {
  const [form,setForm]=useState(()=>initialValue(chore))
  const {people,categories,currency}=useHousehold()
  const action=useAction(result=>onSaved(result))
  const set=(key,value)=>setForm(old=>({...old,[key]:value}))
  const options=rows=>rows.map(row=>({value:row.id,label:row.name}))
  const submit=event=>{
    event.preventDefault()
    action.run(()=>request(chore?'/chores/'+chore.id:'/chores',{
      method:chore?'PATCH':'POST',
      body:{
        ...form,
        category_id:form.category_id||null,
        assignee_id:form.assignee_id||null,
        duration:Number(form.duration),
        reward:cents(form.reward),
        penalty:cents(form.penalty),
        schedule:{
          ...form.schedule,
          interval:Number(form.schedule.interval),
          monthDay:Number(form.schedule.monthDay),
          end:form.schedule.end||null
        }
      }
    }))
  }
  return (
    <Modal wide title={chore?'Edit chore':'Create chore'} description="Changes to a template apply to future, unstarted occurrences." onClose={onClose}>
      <form onSubmit={submit} className="stack">
        <div className="editor-section">
          <h3>Chore details</h3>
          <Field label="Title" required>
            <input autoFocus value={form.title} maxLength={120} required onChange={event=>set('title',event.target.value)}/>
          </Field>
          <Field label="Description">
            <textarea rows={3} maxLength={2000} value={form.description} onChange={event=>set('description',event.target.value)}/>
          </Field>
          <div className="form-grid">
            <Field label="Category">
              <Select value={form.category_id} placeholder="Uncategorized" options={options(categories)} onChange={val=>set('category_id',val)}/>
            </Field>
            <Field label="Assigned to">
              <Select value={form.assignee_id} placeholder="Unassigned" options={options(people)} onChange={val=>set('assignee_id',val)}/>
            </Field>
            <Field label="Priority">
              <Select value={form.priority} options={['low','normal','high'].map(value=>({value,label:value}))} onChange={val=>set('priority',val)}/>
            </Field>
            <Field label="Estimated minutes">
              <input type="number" min="1" max="1440" required value={form.duration} onChange={event=>set('duration',event.target.value)}/>
            </Field>
          </div>
        </div>
        <ScheduleEditor value={form.schedule} onChange={val=>set('schedule',val)}/>
        <ChecklistEditor steps={form.steps} onChange={val=>set('steps',val)}/>
        <div className="editor-section">
          <h3>Rewards and review</h3>
          <div className="form-grid">
            <Field label={'Reward ('+currency+')'}>
              <input type="number" min="0" max="1000" step="0.01" required value={form.reward} onChange={event=>set('reward',event.target.value)}/>
            </Field>
            <Field label={'Missed penalty ('+currency+')'}>
              <input type="number" min="0" max="1000" step="0.01" required value={form.penalty} onChange={event=>set('penalty',event.target.value)}/>
            </Field>
          </div>
          <Toggle checked={form.requires_approval} onChange={val=>set('requires_approval',val)}>Require an approval before granting rewards</Toggle>
        </div>
        <Notice>{action.error}</Notice>
        <div className="form-actions">
          <Button variant="secondary" onClick={onClose} disabled={action.busy}>Cancel</Button>
          <Button type="submit" busy={action.busy}>{chore?'Save changes':'Create chore'}</Button>
        </div>
      </form>
    </Modal>
  )
}
