import React,{useEffect,useRef,useState} from 'react'
import { Database,Download,FileUp,ShieldCheck } from 'lucide-react'
import { useHousehold } from '../context/Household.jsx'
import { useAction } from '../hooks/useResource.js'
import { request } from '../services/api.js'
import { Button,Confirm,Field,Notice,PageHeader,Panel,Select,Toggle } from '../components/ui.jsx'
import { downloadJson } from '../utils/format.js'
import { dateKey } from '../utils/dates.js'

const options=values=>values.map(value=>({value,label:value[0].toUpperCase()+value.slice(1)}))

function PreferencesForm() {
  const {preferences,refreshSettings}=useHousehold()
  const [form,setForm]=useState(preferences)
  const [success,setSuccess]=useState(false)
  useEffect(()=>setForm(preferences),[preferences])
  const action=useAction(()=>{
    refreshSettings()
    setSuccess(true)
  })
  const set=(key,value)=>{
    setSuccess(false)
    setForm(old=>({...old,[key]:value}))
  }
  return (
    <Panel title="Household preferences" subtitle="Customize your local workspace.">
      <form className="stack" onSubmit={event=>{
        event.preventDefault()
        action.run(()=>request('/settings',{method:'PATCH',body:form}))
      }}>
        <Field label="Household display name" required description="Use a synthetic or generic name.">
          <input value={form.householdName} required maxLength={80} onChange={event=>set('householdName',event.target.value)}/>
        </Field>
        <div className="form-grid">
          <Field label="Currency or points">
            <Select value={form.currency} onChange={value=>set('currency',value)} options={['USD','CAD','GBP','EUR','POINTS'].map(value=>({value,label:value}))}/>
          </Field>
          <Field label="Appearance">
            <Select value={form.theme} onChange={value=>set('theme',value)} options={options(['light','dark','system'])}/>
          </Field>
          <Field label="Calendar week starts on">
            <Select value={form.weekStartsOn} onChange={value=>set('weekStartsOn',value)} options={options(['monday','sunday'])}/>
          </Field>
        </div>
        <Notice kind="info">Changing currency changes the display unit only. Existing balances are not converted.</Notice>
        <Toggle checked={form.allowNegativeBalance} onChange={value=>set('allowNegativeBalance',value)}>Allow negative balances for adjustments and redemptions</Toggle>
        <Notice>{action.error}</Notice>
        <Notice kind="success">{success?'Preferences saved.':''}</Notice>
        <div className="form-actions"><Button type="submit" busy={action.busy}>Save preferences</Button></div>
      </form>
    </Panel>
  )
}

function BackupPanel() {
  const inputRef=useRef(null)
  const {reloadAll}=useHousehold()
  const [backup,setBackup]=useState(null)
  const [summary,setSummary]=useState(null)
  const [error,setError]=useState('')
  const [success,setSuccess]=useState('')
  const [confirm,setConfirm]=useState(false)
  const exporter=useAction(data=>{
    downloadJson(data,'chores-backup-'+dateKey()+'.json')
    setSuccess('Backup exported.')
  })
  const importer=useAction(value=>{
    setSummary(value)
    setSuccess('')
  })
  const restore=useAction(()=>{
    setBackup(null)
    setSummary(null)
    setConfirm(false)
    setSuccess('Backup restored.')
    reloadAll()
    if(inputRef.current) inputRef.current.value=''
  })
  const choose=async event=>{
    const file=event.target.files?.[0]
    setBackup(null)
    setSummary(null)
    setError('')
    setSuccess('')
    importer.clearError()
    if(!file) return
    if(file.size>10*1024*1024) {
      setError('Choose a JSON backup smaller than 10 MB.')
      return
    }
    try {
      const value=JSON.parse(await file.text())
      const checked=await importer.run(()=>request('/backup/inspect',{method:'POST',body:value}))
      if(checked) setBackup(value)
    } catch(error) {
      setError('The selected file is not valid JSON.')
    }
  }
  const clear=()=>{
    setBackup(null)
    setSummary(null)
    setError('')
    importer.clearError()
    if(inputRef.current) inputRef.current.value=''
  }
  return (
    <Panel title="Local backup and restore" subtitle="Keep your SQLite data portable using JSON backups.">
      <div className="stack">
        <div className="settings-action">
          <div className="settings-icon"><Download size={21}/></div>
          <div className="grow"><h3>Export all records</h3><p className="muted">Download a versioned backup containing the household data.</p></div>
          <Button variant="secondary" busy={exporter.busy} onClick={()=>exporter.run(()=>request('/backup'))}>Export JSON</Button>
        </div>
        <div className="settings-action">
          <div className="settings-icon"><FileUp size={21}/></div>
          <div className="grow"><h3>Inspect a backup</h3><p className="muted">Validate a backup before replacing the current database.</p></div>
        </div>
        <Field label="Backup file">
          <input ref={inputRef} type="file" accept=".json,application/json" disabled={importer.busy||restore.busy} onChange={choose}/>
        </Field>
        <Notice>{error||exporter.error||importer.error||restore.error}</Notice>
        <Notice kind="success">{success}</Notice>
        {summary&&backup&&(
          <div className="backup-summary">
            <h3>Backup contents</h3>
            <p>{summary.total} records ready to restore.</p>
            <dl className="detail-grid">
              {Object.entries(summary.counts).map(([name,count])=><div key={name}><dt>{name.replaceAll('_',' ')}</dt><dd>{count}</dd></div>)}
            </dl>
            <Notice kind="info">Restoring replaces current records. Export the current database first if you need to keep it.</Notice>
            <div className="inline-actions"><Button variant="secondary" onClick={clear}>Clear file</Button><Button variant="danger" onClick={()=>setConfirm(true)}>Restore backup</Button></div>
          </div>
        )}
      </div>
      {confirm&&<Confirm title="Replace the current household data?" message="This operation replaces all records in the local SQLite database with the selected backup." danger confirmLabel="Replace records"
        onClose={()=>setConfirm(false)} busy={restore.busy} error={restore.error}
        onConfirm={()=>restore.run(()=>request('/backup/restore',{method:'POST',body:{backup,confirm:true}}))}/>}
    </Panel>
  )
}

export default function Settings() {
  return (
    <>
      <PageHeader title="Settings" description="Manage appearance, household preferences and local data."/>
      <PreferencesForm/>
      <BackupPanel/>
      <Panel title="About this workspace">
        <div className="settings-action">
          <div className="settings-icon"><Database size={21}/></div>
          <div><h3>SQLite persistence</h3><p className="muted">The database is stored locally in data/chores.sqlite by default. No external database or API account is needed.</p></div>
        </div>
        <div className="settings-action">
          <div className="settings-icon"><ShieldCheck size={21}/></div>
          <div><h3>Demonstration environment</h3><p className="muted">Member roles and approvals are local workflow features, not an authentication boundary. Do not expose this application to an untrusted network or enter private personal data into shared backups.</p></div>
        </div>
      </Panel>
    </>
  )
}
