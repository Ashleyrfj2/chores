import React,{useState} from 'react'
import { Bell,Check,Plus,RotateCcw } from 'lucide-react'
import { useHousehold } from '../context/Household.jsx'
import { useAction,useResource } from '../hooks/useResource.js'
import { request } from '../services/api.js'
import { Badge,Button,Empty,Field,Modal,Notice,PageHeader,Panel,Resource,Select,Toggle } from '../components/ui.jsx'
import { dateKey,formatDate } from '../utils/dates.js'

function ReminderEditor({reminder,onClose,onSaved}) {
  const [title,setTitle]=useState(reminder?.title||'')
  const [due,setDue]=useState(reminder?.due_date||dateKey())
  const [member,setMember]=useState(reminder?.member_id||'')
  const {people}=useHousehold()
  const action=useAction(onSaved)
  return (
    <Modal title={reminder?'Edit reminder':'New reminder'} onClose={onClose}>
      <form className="stack" onSubmit={event=>{
        event.preventDefault()
        action.run(()=>request(reminder?'/reminders/'+reminder.id:'/reminders',{
          method:reminder?'PATCH':'POST',
          body:{title,due_date:due,member_id:member||null}
        }))
      }}>
        <Field label="Reminder" required><input autoFocus required maxLength={150} value={title} onChange={event=>setTitle(event.target.value)}/></Field>
        <Field label="Due date" required><input type="date" required value={due} onChange={event=>setDue(event.target.value)}/></Field>
        <Field label="Member"><Select value={member} onChange={setMember} placeholder="Everyone" options={people.map(row=>({value:row.id,label:row.name}))}/></Field>
        <Notice>{action.error}</Notice>
        <div className="form-actions"><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" busy={action.busy}>Save reminder</Button></div>
      </form>
    </Modal>
  )
}

export default function Reminders() {
  const [dismissed,setDismissed]=useState(false)
  const [editor,setEditor]=useState(null)
  const resource=useResource('/reminders?dismissed='+dismissed,[])
  const action=useAction(resource.reload)
  const today=dateKey()
  return (
    <>
      <PageHeader title="Reminders" description="Track local household reminders. No push notifications or external messaging."
        actions={<Button onClick={()=>setEditor({reminder:null})}><Plus size={17}/> New reminder</Button>}/>
      <Panel>
        <Toggle checked={dismissed} onChange={setDismissed}>Show dismissed reminders</Toggle>
      </Panel>
      <Notice>{action.error}</Notice>
      <Resource resource={resource}>{rows=>(
        <Panel>
          {rows.length?rows.map(item=>(
            <div className="reminder-row" key={item.id}>
              <span className="reminder-icon"><Bell size={20}/></span>
              <div className="grow">
                <strong>{item.title}</strong>
                <small>{item.member_name||'Everyone'} · {formatDate(item.due_date)}</small>
              </div>
              <Badge tone={item.dismissed?'slate':item.due_date<today?'rose':item.due_date===today?'amber':'sage'}>
                {item.dismissed?'Dismissed':item.due_date<today?'Overdue':item.due_date===today?'Due today':'Upcoming'}
              </Badge>
              <Button variant="secondary" onClick={()=>setEditor({reminder:item})}>Edit</Button>
              <Button variant="ghost" disabled={action.busy} onClick={()=>action.run(()=>request('/reminders/'+item.id,{method:'PATCH',body:{dismissed:!item.dismissed}}))}>
                {item.dismissed?<RotateCcw size={15}/>:<Check size={15}/>} {item.dismissed?'Restore':'Dismiss'}
              </Button>
            </div>
          )):<Empty title="No reminders" message="Add a local reminder to plan future chores."/>}
        </Panel>
      )}</Resource>
      {editor&&<ReminderEditor reminder={editor.reminder} onClose={()=>setEditor(null)} onSaved={()=>{setEditor(null);resource.reload()}}/>}
    </>
  )
}
