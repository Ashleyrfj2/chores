import React,{useState} from 'react'
import { ArrowDown,ArrowUp,Clock,Plus,Trash2 } from 'lucide-react'
import { useAction,useResource } from '../hooks/useResource.js'
import { request } from '../services/api.js'
import { Badge,Button,Confirm,Empty,Field,IconButton,Modal,Notice,PageHeader,Panel,Resource,Select,Toggle } from '../components/ui.jsx'

const periods=['morning','afternoon','evening','custom']
const periodOptions=periods.map(value=>({value,label:value[0].toUpperCase()+value.slice(1)}))

function RoutineEditor({routine,chores,onClose,onSaved}) {
  const [title,setTitle]=useState(routine?.title||'')
  const [description,setDescription]=useState(routine?.description||'')
  const [period,setPeriod]=useState(routine?.period||'morning')
  const [items,setItems]=useState(routine?.items.map(item=>item.chore_id)||[])
  const [selection,setSelection]=useState('')
  const action=useAction(onSaved)
  const lookup=new Map(chores.map(row=>[row.id,row]))
  const move=(index,direction)=>{
    const target=index+direction
    if(target<0||target>=items.length) return
    const result=[...items]
    ;[result[index],result[target]]=[result[target],result[index]]
    setItems(result)
  }
  return (
    <Modal title={routine?'Edit routine':'Create routine'} description="Group chore templates into an ordered checklist." onClose={onClose}>
      <form className="stack" onSubmit={event=>{
        event.preventDefault()
        action.run(()=>request(routine?'/routines/'+routine.id:'/routines',{
          method:routine?'PATCH':'POST',
          body:{title,description,period,chore_ids:items}
        }))
      }}>
        <Field label="Routine title" required>
          <input autoFocus value={title} required maxLength={100} onChange={event=>setTitle(event.target.value)}/>
        </Field>
        <Field label="Time of day">
          <Select options={periodOptions} value={period} onChange={setPeriod}/>
        </Field>
        <Field label="Description">
          <textarea rows={3} value={description} maxLength={1000} onChange={event=>setDescription(event.target.value)}/>
        </Field>
        <div className="editor-section">
          <h3>Ordered chores</h3>
          {!items.length&&<p className="muted">Choose chores from your library.</p>}
          {items.map((id,index)=>(
            <div className="checklist-editor-row" key={id}>
              <span className="step-number">{index+1}</span>
              <span className="grow">{lookup.get(id)?.title||routine?.items.find(item=>item.chore_id===id)?.title||'Unavailable chore'}</span>
              <IconButton label="Move up" disabled={index===0} onClick={()=>move(index,-1)}><ArrowUp size={16}/></IconButton>
              <IconButton label="Move down" disabled={index===items.length-1} onClick={()=>move(index,1)}><ArrowDown size={16}/></IconButton>
              <IconButton label="Remove chore" onClick={()=>setItems(items.filter(item=>item!==id))}><Trash2 size={16}/></IconButton>
            </div>
          ))}
          <div className="inline-actions">
            <Select value={selection} onChange={setSelection} placeholder="Choose chore" options={chores.filter(row=>!row.archived&&!items.includes(row.id)).map(row=>({value:row.id,label:row.title}))}/>
            <Button variant="secondary" disabled={!selection} onClick={()=>{setItems([...items,selection]);setSelection('')}}><Plus size={15}/> Add</Button>
          </div>
        </div>
        <Notice>{action.error}</Notice>
        <div className="form-actions">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" busy={action.busy}>Save routine</Button>
        </div>
      </form>
    </Modal>
  )
}

export default function Routines({navigate}) {
  const [archived,setArchived]=useState(false)
  const [editor,setEditor]=useState(null)
  const [confirm,setConfirm]=useState(null)
  const resource=useResource('/routines?archived='+archived,[])
  const library=useResource('/chores?archived=true',[])
  const action=useAction(()=>{setConfirm(null);resource.reload()})
  return (
    <>
      <PageHeader title="Routines" description="Create reusable ordered groups of chores for daily routines."
        actions={<Button onClick={()=>setEditor({routine:null})}><Plus size={17}/> New routine</Button>}/>
      <Notice kind="info">Routines organize existing chore templates. Their individual schedules remain in the chore library.</Notice>
      <Panel>
        <div className="section-line">
          <Toggle checked={archived} onChange={setArchived}>Include archived</Toggle>
          <Button variant="secondary" onClick={()=>navigate('chores')}>Open chore library</Button>
        </div>
      </Panel>
      <Resource resource={resource}>{rows=>(
        rows.length?<div className="library-grid">{rows.map(routine=>(
          <article className="library-card" key={routine.id}>
            <div className="section-line">
              <h3>{routine.title}</h3>
              <Badge tone={routine.archived?'slate':'sage'}>{routine.archived?'Archived':routine.period}</Badge>
            </div>
            <p className="muted">{routine.description||'No description'}</p>
            <ol className="routine-list">
              {routine.items.map(item=>(
                <li key={item.chore_id}>
                  <span className="step-number">{item.position+1}</span>
                  <span>{item.title}</span>
                  {item.archived===1&&<Badge>Archived</Badge>}
                </li>
              ))}
            </ol>
            {!routine.items.length&&<p className="muted">No chores yet.</p>}
            <div className="inline-actions">
              <Button variant="secondary" disabled={library.loading} onClick={()=>setEditor({routine})}>Edit routine</Button>
              <Button variant="ghost" onClick={()=>setConfirm(routine)}>{routine.archived?'Restore':'Archive'}</Button>
            </div>
          </article>
        ))}</div>:<Panel><Empty title="No routines" message="Group morning or evening chores into a routine."/></Panel>
      )}</Resource>
      {editor&&<RoutineEditor routine={editor.routine} chores={library.data} onClose={()=>setEditor(null)} onSaved={()=>{setEditor(null);resource.reload()}}/>}
      {confirm&&<Confirm title={(confirm.archived?'Restore':'Archive')+' routine?'} message="The chore templates and completion history are not changed."
        onClose={()=>setConfirm(null)} busy={action.busy} error={action.error}
        onConfirm={()=>action.run(()=>request('/routines/'+confirm.id,{method:'PATCH',body:{archived:!confirm.archived}}))}/>}
    </>
  )
}
