import React,{useState} from 'react'
import { Plus,Edit2,Archive,RotateCcw,Users } from 'lucide-react'
import { useHousehold } from '../context/Household.jsx'
import { useAction,useResource } from '../hooks/useResource.js'
import { request } from '../services/api.js'
import { Avatar,Badge,Button,Confirm,Empty,Field,Modal,Notice,PageHeader,Panel,Resource,Select,Tabs,Toggle } from '../components/ui.jsx'
import { amountInput,cents,COLORS,money } from '../utils/format.js'

const colorOptions=COLORS.map(value=>({value,label:value}))
const roleOptions=[{value:'adult',label:'Adult'},{value:'member',label:'Household member'}]

function MemberEditor({member,onClose,onSaved}) {
  const [form,setForm]=useState({
    name:member?.name||'',
    role:member?.role||'member',
    color:member?.color||'sage',
    weekly_allowance:amountInput(member?.weekly_allowance)
  })
  const {currency}=useHousehold()
  const action=useAction(onSaved)
  const set=(key,value)=>setForm(old=>({...old,[key]:value}))
  return (
    <Modal title={member?'Edit profile':'Add profile'} description="Use a generic display name. This is not a login account." onClose={onClose}>
      <form className="stack" onSubmit={event=>{
        event.preventDefault()
        action.run(()=>request(member?'/members/'+member.id:'/members',{
          method:member?'PATCH':'POST',
          body:{...form,weekly_allowance:cents(form.weekly_allowance)}
        }))
      }}>
        <div className="profile-preview">
          <Avatar name={form.name||'Member'} color={form.color} size="large"/>
          <div><strong>{form.name||'New member'}</strong><p className="muted">{form.role}</p></div>
        </div>
        <Field label="Display name" required>
          <input value={form.name} required maxLength={80} autoFocus onChange={event=>set('name',event.target.value)}/>
        </Field>
        <div className="form-grid">
          <Field label="Role">
            <Select value={form.role} onChange={value=>set('role',value)} options={roleOptions}/>
          </Field>
          <Field label="Profile color">
            <Select value={form.color} onChange={value=>set('color',value)} options={colorOptions}/>
          </Field>
        </div>
        <Field label={'Weekly allowance ('+currency+')'}>
          <input type="number" min="0" max="1000" step="0.01" value={form.weekly_allowance} required onChange={event=>set('weekly_allowance',event.target.value)}/>
        </Field>
        <Notice>{action.error}</Notice>
        <div className="form-actions">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" busy={action.busy}>Save profile</Button>
        </div>
      </form>
    </Modal>
  )
}

function CategoryEditor({category,onClose,onSaved}) {
  const [name,setName]=useState(category?.name||'')
  const [color,setColor]=useState(category?.color||'sage')
  const action=useAction(onSaved)
  return (
    <Modal title={category?'Edit category':'New category'} onClose={onClose}>
      <form className="stack" onSubmit={event=>{
        event.preventDefault()
        action.run(()=>request(category?'/categories/'+category.id:'/categories',{
          method:category?'PATCH':'POST',
          body:{name,color}
        }))
      }}>
        <Field label="Name" required>
          <input autoFocus value={name} required maxLength={80} onChange={event=>setName(event.target.value)}/>
        </Field>
        <Field label="Color">
          <Select value={color} onChange={setColor} options={colorOptions}/>
        </Field>
        <Notice>{action.error}</Notice>
        <div className="form-actions">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" busy={action.busy}>Save category</Button>
        </div>
      </form>
    </Modal>
  )
}

function MemberCard({member,currency,onEdit,onArchive}) {
  return (
    <article className="library-card">
      <div className="profile-preview">
        <Avatar name={member.name} color={member.color} size="large"/>
        <div className="grow"><h3>{member.name}</h3><p className="muted">{member.role==='adult'?'Adult':'Household member'}</p></div>
        {member.archived&&<Badge>Archived</Badge>}
      </div>
      <dl className="detail-grid">
        <div><dt>Current balance</dt><dd>{money(member.balance,currency)}</dd></div>
        <div><dt>Weekly allowance</dt><dd>{money(member.weekly_allowance,currency)}</dd></div>
      </dl>
      <div className="inline-actions">
        <Button variant="secondary" onClick={onEdit}><Edit2 size={15}/> Edit profile</Button>
        <Button variant="ghost" onClick={onArchive}>{member.archived?<RotateCcw size={15}/>:<Archive size={15}/>} {member.archived?'Restore':'Archive'}</Button>
      </div>
    </article>
  )
}

export default function Members() {
  const {currency,refreshPeople,refreshCategories}=useHousehold()
  const [tab,setTab]=useState('members')
  const [archived,setArchived]=useState(false)
  const [editor,setEditor]=useState(null)
  const [confirm,setConfirm]=useState(null)
  const resource=useResource('/'+tab+'?archived='+archived,[])
  const refresh=()=>{
    resource.reload()
    refreshPeople()
    refreshCategories()
  }
  const action=useAction(()=>{
    setConfirm(null)
    refresh()
  })
  const openEditor=row=>setEditor({type:tab,row})
  return (
    <>
      <PageHeader title="Household members" description="Manage synthetic profiles and organize chore categories."
        actions={<Button onClick={()=>openEditor(null)}><Plus size={17}/> {tab==='members'?'Add member':'Add category'}</Button>}/>
      <Panel>
        <div className="section-line">
          <Tabs label="Management view" value={tab} onChange={setTab} items={[{value:'members',label:'Members'},{value:'categories',label:'Categories'}]}/>
          <Toggle checked={archived} onChange={setArchived}>Show archived</Toggle>
        </div>
      </Panel>
      <Resource resource={resource}>{rows=>(
        rows.length?<div className="library-grid">{rows.map(row=>tab==='members'?
          <MemberCard key={row.id} member={row} currency={currency} onEdit={()=>openEditor(row)} onArchive={()=>setConfirm({row,type:tab})}/>:
          <article key={row.id} className="library-card">
            <div className="section-line">
              <h3>{row.name}</h3>
              <Badge tone={row.color}>{row.archived?'Archived':row.color}</Badge>
            </div>
            <div className="inline-actions">
              <Button variant="secondary" onClick={()=>openEditor(row)}>Edit</Button>
              <Button variant="ghost" onClick={()=>setConfirm({row,type:tab})}>{row.archived?'Restore':'Archive'}</Button>
            </div>
          </article>
        )}</div>:<Panel><Empty title={'No '+tab+' found'}/></Panel>
      )}</Resource>
      {editor&&(editor.type==='members'?
        <MemberEditor member={editor.row} onClose={()=>setEditor(null)} onSaved={()=>{setEditor(null);refresh()}}/>:
        <CategoryEditor category={editor.row} onClose={()=>setEditor(null)} onSaved={()=>{setEditor(null);refresh()}}/>)}
      {confirm&&<Confirm title={(confirm.row.archived?'Restore':'Archive')+' '+confirm.row.name+'?'}
        message={confirm.row.archived?'The item will be available again.':confirm.type==='members'?'Chore templates assigned to this profile become unassigned. Historical records are preserved.':'Existing chore history is preserved.'}
        danger={!confirm.row.archived} confirmLabel={confirm.row.archived?'Restore':'Archive'}
        onClose={()=>setConfirm(null)} busy={action.busy} error={action.error}
        onConfirm={()=>action.run(()=>request('/'+confirm.type+'/'+confirm.row.id,{method:'PATCH',body:{archived:!confirm.row.archived}}))}/>}
    </>
  )
}
