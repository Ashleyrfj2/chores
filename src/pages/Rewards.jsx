import React,{useState} from 'react'
import { Gift,Plus,Wallet } from 'lucide-react'
import { useHousehold } from '../context/Household.jsx'
import { useAction,useResource } from '../hooks/useResource.js'
import { request,query } from '../services/api.js'
import { Avatar,Badge,Button,Empty,Field,Modal,Notice,PageHeader,Panel,Resource,Select,Tabs,Toggle } from '../components/ui.jsx'
import { amountInput,cents,money } from '../utils/format.js'
import { dateKey,formatDate,startOfWeek } from '../utils/dates.js'

const tabItems=[
  {value:'balances',label:'Balances & ledger'},
  {value:'catalog',label:'Reward catalog'},
  {value:'redemptions',label:'Redemptions'}
]

function AdjustmentDialog({onClose,onSaved}) {
  const {people,currency}=useHousehold()
  const [member,setMember]=useState(people[0]?.id||'')
  const [amount,setAmount]=useState('')
  const [description,setDescription]=useState('')
  const [date,setDate]=useState(dateKey)
  const action=useAction(onSaved)
  return (
    <Modal title="Add balance adjustment" description="Positive amounts add credit. Negative amounts subtract credit." onClose={onClose}>
      <form className="stack" onSubmit={event=>{
        event.preventDefault()
        action.run(()=>request('/ledger/adjustment',{method:'POST',body:{member_id:member,amount:cents(amount),description,effective_date:date}}))
      }}>
        <Field label="Member" required><Select required value={member} onChange={setMember} options={people.map(row=>({value:row.id,label:row.name}))}/></Field>
        <Field label={'Amount ('+currency+')'} required><input type="number" min="-1000" max="1000" step="0.01" required value={amount} onChange={event=>setAmount(event.target.value)}/></Field>
        <Field label="Reason" required><input required maxLength={300} value={description} onChange={event=>setDescription(event.target.value)}/></Field>
        <Field label="Effective date"><input type="date" required value={date} onChange={event=>setDate(event.target.value)}/></Field>
        <Notice>{action.error}</Notice>
        <div className="form-actions"><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" busy={action.busy}>Save adjustment</Button></div>
      </form>
    </Modal>
  )
}

function AllowanceDialog({onClose,onSaved}) {
  const [week,setWeek]=useState(()=>startOfWeek(dateKey()))
  const {people,currency}=useHousehold()
  const action=useAction(onSaved)
  return (
    <Modal title="Grant weekly allowances" description="Each profile can receive its weekly allowance only once for the same Monday-based week." onClose={onClose}>
      <form className="stack" onSubmit={event=>{
        event.preventDefault()
        action.run(()=>request('/ledger/allowance',{method:'POST',body:{week}}))
      }}>
        <Field label="Week containing"><input type="date" required value={week} onChange={event=>setWeek(event.target.value)}/></Field>
        <div className="stack">
          {people.filter(row=>row.weekly_allowance>0).map(row=>(
            <div className="summary-row" key={row.id}><span>{row.name}</span><strong>{money(row.weekly_allowance,currency)}</strong></div>
          ))}
        </div>
        <Notice>{action.error}</Notice>
        <div className="form-actions"><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" busy={action.busy}>Grant allowances</Button></div>
      </form>
    </Modal>
  )
}

function RewardEditor({reward,onClose,onSaved}) {
  const [title,setTitle]=useState(reward?.title||'')
  const [description,setDescription]=useState(reward?.description||'')
  const [cost,setCost]=useState(amountInput(reward?.cost||100))
  const {currency}=useHousehold()
  const action=useAction(onSaved)
  return (
    <Modal title={reward?'Edit reward':'Create reward'} onClose={onClose}>
      <form className="stack" onSubmit={event=>{
        event.preventDefault()
        action.run(()=>request(reward?'/rewards/'+reward.id:'/rewards',{
          method:reward?'PATCH':'POST',body:{title,description,cost:cents(cost)}
        }))
      }}>
        <Field label="Reward title" required><input autoFocus value={title} required maxLength={100} onChange={event=>setTitle(event.target.value)}/></Field>
        <Field label="Description"><textarea rows={3} value={description} maxLength={1000} onChange={event=>setDescription(event.target.value)}/></Field>
        <Field label={'Cost ('+currency+')'} required><input type="number" min="0.01" max="1000" step="0.01" required value={cost} onChange={event=>setCost(event.target.value)}/></Field>
        <Notice>{action.error}</Notice>
        <div className="form-actions"><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" busy={action.busy}>Save reward</Button></div>
      </form>
    </Modal>
  )
}

function RedemptionDialog({reward,onClose,onSaved}) {
  const {people,currency}=useHousehold()
  const [member,setMember]=useState('')
  const action=useAction(onSaved)
  const selected=people.find(row=>row.id===member)
  return (
    <Modal title="Redeem reward" description={reward.title+' · '+money(reward.cost,currency)} onClose={onClose}>
      <form className="stack" onSubmit={event=>{
        event.preventDefault()
        action.run(()=>request('/redemptions',{method:'POST',body:{member_id:member,reward_id:reward.id}}))
      }}>
        <Field label="Redeem for" required>
          <Select required value={member} onChange={setMember} placeholder="Select member" options={people.map(row=>({value:row.id,label:row.name+' ('+money(row.balance,currency)+')'}))}/>
        </Field>
        {selected&&<div className="summary-row"><span>Balance after redemption</span><strong>{money(selected.balance-reward.cost,currency)}</strong></div>}
        <Notice>{action.error}</Notice>
        <div className="form-actions"><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" busy={action.busy} disabled={!member}>Redeem</Button></div>
      </form>
    </Modal>
  )
}

function LedgerPanel({currency,people,resource,member,setMember}) {
  return (
    <Panel title="Transaction ledger" subtitle="Amounts are local demonstration balances, not payments.">
      <Field label="Filter member">
        <Select value={member} onChange={setMember} placeholder="All members" options={people.map(row=>({value:row.id,label:row.name}))}/>
      </Field>
      <Resource resource={resource}>{rows=>rows.length?(
        <div className="table-scroll">
          <table className="app-table">
            <thead><tr><th>Date</th><th>Member</th><th>Transaction</th><th>Type</th><th className="numeric">Amount</th></tr></thead>
            <tbody>{rows.map(row=>(
              <tr key={row.id}>
                <td>{formatDate(row.effective_date)}</td>
                <td>{row.member_name}</td>
                <td>{row.description}</td>
                <td><Badge>{row.kind}</Badge></td>
                <td className={'numeric '+(row.amount<0?'negative':'positive')}>{row.amount>0?'+':''}{money(row.amount,currency)}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      ):<Empty title="No transactions yet" message="Approvals, allowances and reward redemptions will appear here."/>}</Resource>
    </Panel>
  )
}

export default function Rewards() {
  const [tab,setTab]=useState('balances')
  const [member,setMember]=useState('')
  const [archived,setArchived]=useState(false)
  const [dialog,setDialog]=useState(null)
  const [message,setMessage]=useState('')
  const {people,currency,refreshPeople}=useHousehold()
  const transactions=useResource('/ledger'+query({member,limit:250}),[])
  const catalog=useResource('/rewards?archived='+archived,[])
  const redemptions=useResource('/redemptions',[])
  const refresh=()=>{
    refreshPeople()
    transactions.reload()
    catalog.reload()
    redemptions.reload()
  }
  const action=useAction(refresh)
  const saved=result=>{
    setDialog(null)
    setMessage(result?.count!==undefined?'Granted '+result.count+' new allowances.':'Changes saved.')
    refresh()
  }
  return (
    <>
      <PageHeader title="Rewards & allowance" description="Track balances, chore earnings and household rewards."
        actions={<Button onClick={()=>setDialog(tab==='catalog'?{type:'reward'}:{type:'adjustment'})}><Plus size={17}/> {tab==='catalog'?'New reward':'Adjustment'}</Button>}/>
      <Tabs items={tabItems} value={tab} onChange={setTab} label="Reward views"/>
      <Notice kind="success">{message}</Notice>
      <Notice>{action.error}</Notice>
      {tab==='balances'&&(
        <>
          <div className="library-grid">
            {people.map(person=>(
              <article className="library-card" key={person.id}>
                <div className="profile-preview"><Avatar name={person.name} color={person.color}/><div className="grow"><h3>{person.name}</h3><p className="muted">Weekly allowance {money(person.weekly_allowance,currency)}</p></div></div>
                <div className="wallet-balance"><Wallet size={21}/><strong>{money(person.balance,currency)}</strong></div>
              </article>
            ))}
          </div>
          <Panel>
            <div className="section-line">
              <div><h3>Weekly allowance</h3><p className="muted">Grant the configured amount to each active member.</p></div>
              <Button onClick={()=>setDialog({type:'allowance'})}>Grant allowance</Button>
            </div>
          </Panel>
          <LedgerPanel currency={currency} people={people} resource={transactions} member={member} setMember={setMember}/>
        </>
      )}
      {tab==='catalog'&&(
        <>
          <Panel><Toggle checked={archived} onChange={setArchived}>Show archived rewards</Toggle></Panel>
          <Resource resource={catalog}>{rows=>rows.length?(
            <div className="library-grid">
              {rows.map(reward=>(
                <article className="library-card" key={reward.id}>
                  <div className="section-line"><Gift size={22}/><Badge tone="sage">{money(reward.cost,currency)}</Badge></div>
                  <h3>{reward.title}</h3>
                  <p className="muted">{reward.description||'No description'}</p>
                  <div className="inline-actions">
                    <Button disabled={reward.archived} onClick={()=>setDialog({type:'redeem',reward})}>Redeem</Button>
                    <Button variant="secondary" onClick={()=>setDialog({type:'reward',reward})}>Edit</Button>
                    <Button variant="ghost" disabled={action.busy} onClick={()=>action.run(()=>request('/rewards/'+reward.id,{method:'PATCH',body:{archived:!reward.archived}}))}>{reward.archived?'Restore':'Archive'}</Button>
                  </div>
                </article>
              ))}
            </div>
          ):<Panel><Empty title="No rewards" message="Create a reward members can redeem with their balances."/></Panel>}</Resource>
        </>
      )}
      {tab==='redemptions'&&(
        <Resource resource={redemptions}>{rows=>(
          <Panel title="Reward requests">
            {rows.length?rows.map(row=>(
              <div className="summary-row redemption-row" key={row.id}>
                <div className="grow"><strong>{row.title}</strong><small>{row.member_name} · {money(row.cost,currency)}</small></div>
                <Badge tone={row.status==='fulfilled'?'sage':row.status==='pending'?'amber':'slate'}>{row.status}</Badge>
                {row.status==='pending'&&(
                  <div className="inline-actions">
                    <Button disabled={action.busy} onClick={()=>action.run(()=>request('/redemptions/'+row.id,{method:'PATCH',body:{status:'fulfilled'}}))}>Fulfill</Button>
                    <Button variant="secondary" disabled={action.busy} onClick={()=>action.run(()=>request('/redemptions/'+row.id,{method:'PATCH',body:{status:'cancelled'}}))}>Cancel & refund</Button>
                  </div>
                )}
              </div>
            )):<Empty title="No redemption requests"/>}
          </Panel>
        )}</Resource>
      )}
      {dialog?.type==='adjustment'&&<AdjustmentDialog onClose={()=>setDialog(null)} onSaved={saved}/>}
      {dialog?.type==='allowance'&&<AllowanceDialog onClose={()=>setDialog(null)} onSaved={saved}/>}
      {dialog?.type==='reward'&&<RewardEditor reward={dialog.reward} onClose={()=>setDialog(null)} onSaved={saved}/>}
      {dialog?.type==='redeem'&&<RedemptionDialog reward={dialog.reward} onClose={()=>setDialog(null)} onSaved={saved}/>}
    </>
  )
}
