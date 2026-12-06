import React,{useEffect,useId,useRef} from 'react'
import { AlertCircle, CheckCircle, Inbox, Loader2, X } from 'lucide-react'
import { initials, STATUS_LABELS } from '../utils/format.js'

export function Button({children,variant='primary',className='',busy=false,disabled,type='button',...props}) {
  return (
    <button
      type={type}
      className={'app-button app-button-'+variant+' '+className}
      disabled={disabled||busy}
      {...props}
    >
      {busy&&<Loader2 size={16} className="spin" aria-hidden="true"/>}
      {children}
    </button>
  )
}

export function IconButton({children,label,...props}) {
  return (
    <button type="button" className="icon-button" title={label} aria-label={label} {...props}>
      {children}
    </button>
  )
}

export function PageHeader({title,description,actions}) {
  return (
    <header className="page-heading">
      <div>
        <h1>{title}</h1>
        {description&&<p>{description}</p>}
      </div>
      {actions&&<div className="header-actions">{actions}</div>}
    </header>
  )
}

export function Panel({title,subtitle,actions,children,className=''}) {
  return (
    <section className={'panel '+className}>
      {(title||actions)&&(
        <header className="panel-heading">
          <div>
            {title&&<h2>{title}</h2>}
            {subtitle&&<p>{subtitle}</p>}
          </div>
          {actions}
        </header>
      )}
      {children}
    </section>
  )
}

export function Empty({title='Nothing here yet',message,action}) {
  return (
    <div className="empty-state">
      <Inbox size={28} aria-hidden="true"/>
      <strong>{title}</strong>
      {message&&<p>{message}</p>}
      {action}
    </div>
  )
}

export function Notice({children,kind='error',onRetry}) {
  if(!children) return null
  const Icon=kind==='success'?CheckCircle:AlertCircle
  return (
    <div className={'notice notice-'+kind} role={kind==='error'?'alert':'status'}>
      <Icon size={18} aria-hidden="true"/>
      <div>{children}</div>
      {onRetry&&<Button variant="secondary" onClick={onRetry}>Retry</Button>}
    </div>
  )
}

export function Loading({label='Loading…'}) {
  return (
    <div role="status" className="loading-state">
      <Loader2 size={22} className="spin" aria-hidden="true"/>
      {label}
    </div>
  )
}

export function Resource({resource,children}) {
  if(resource.error) return <Notice onRetry={resource.reload}>{resource.error}</Notice>
  if(resource.loading) return <Loading/>
  return children(resource.data)
}

export function Badge({children,tone='slate'}) {
  return <span className={'app-badge tone-'+tone}>{children}</span>
}

const statusTone={pending:'slate',submitted:'amber',approved:'sage',rejected:'rose',skipped:'sky',missed:'rose'}

export function Status({value}) {
  return <Badge tone={statusTone[value]||'slate'}>{STATUS_LABELS[value]||value}</Badge>
}

export function Avatar({name,color='sage',size='normal'}) {
  return (
    <span className={'avatar tone-'+color+' avatar-'+size} aria-label={name}>
      {initials(name)}
    </span>
  )
}

export function Progress({value,max=100,label}) {
  const percent=max?Math.min(100,Math.max(0,value/max*100)):0
  return (
    <div className="progress-group">
      {label&&<div className="progress-label">{label}<span>{Math.round(percent)}%</span></div>}
      <div className="progress-track" role="progressbar" aria-label={label||'Progress'} aria-valuenow={Math.round(percent)} aria-valuemin={0} aria-valuemax={100}>
        <div style={{width:percent+'%'}}/>
      </div>
    </div>
  )
}

export function Field({label,description,error,children,required=false}) {
  return (
    <label className="field">
      <span className="field-label">{label}{required&&<span aria-hidden="true"> *</span>}</span>
      {children}
      {description&&<span className="field-help">{description}</span>}
      {error&&<span className="field-error">{error}</span>}
    </label>
  )
}

export function Select({options,value,onChange,placeholder,...props}) {
  return (
    <select value={value??''} onChange={event=>onChange(event.target.value)} {...props}>
      {placeholder!==undefined&&<option value="">{placeholder}</option>}
      {options.map(option=><option key={option.value} value={option.value}>{option.label}</option>)}
    </select>
  )
}

export function Toggle({checked,onChange,children,disabled=false}) {
  return (
    <label className="toggle-field">
      <input type="checkbox" checked={checked} onChange={event=>onChange(event.target.checked)} disabled={disabled}/>
      <span>{children}</span>
    </label>
  )
}

export function Tabs({items,value,onChange,label='Views'}) {
  return (
    <div className="tabs" role="group" aria-label={label}>
      {items.map(item=>(
        <button key={item.value} type="button" aria-pressed={value===item.value} className={value===item.value?'selected':''} onClick={()=>onChange(item.value)}>
          {item.label}
          {item.count!==undefined&&<span className="tab-count">{item.count}</span>}
        </button>
      ))}
    </div>
  )
}

export function Metric({label,value,detail,icon:Icon}) {
  return (
    <div className="metric">
      <div className="metric-label">{label}{Icon&&<Icon size={18} aria-hidden="true"/>}</div>
      <strong>{value}</strong>
      {detail&&<span>{detail}</span>}
    </div>
  )
}

export function Modal({title,description,onClose,children,wide=false}) {
  const heading=useId()
  const bodyRef=useRef(null)
  const closeRef=useRef(onClose)
  closeRef.current=onClose

  useEffect(()=>{
    const previous=document.activeElement
    const dialog=bodyRef.current
    const oldOverflow=document.body.style.overflow
    document.body.style.overflow='hidden'
    dialog.querySelector('[autofocus]')?.focus()
    if(!dialog.contains(document.activeElement)) dialog.focus()
    const keydown=event=>{
      if(event.key==='Escape') {
        event.preventDefault()
        closeRef.current()
      }
      if(event.key==='Tab') {
        const items=[...dialog.querySelectorAll('button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),a[href],[tabindex="0"]')]
          .filter(item=>item.getClientRects().length)
        if(!items.length) {
          event.preventDefault()
          return
        }
        if(event.shiftKey&&(document.activeElement===items[0]||document.activeElement===dialog)) {
          event.preventDefault()
          items.at(-1).focus()
        } else if(!event.shiftKey&&document.activeElement===items.at(-1)) {
          event.preventDefault()
          items[0].focus()
        }
      }
    }
    document.addEventListener('keydown',keydown)
    return ()=>{
      document.body.style.overflow=oldOverflow
      document.removeEventListener('keydown',keydown)
      if(previous?.isConnected) previous.focus()
    }
  },[])

  return (
    <div className="dialog-overlay" onMouseDown={event=>{if(event.target===event.currentTarget) onClose()}}>
      <section ref={bodyRef} className={'dialog '+(wide?'dialog-wide':'')} role="dialog" aria-modal="true" aria-labelledby={heading} tabIndex={-1}>
        <header className="dialog-heading">
          <div>
            <h2 id={heading}>{title}</h2>
            {description&&<p>{description}</p>}
          </div>
          <IconButton label="Close dialog" onClick={onClose}><X size={20}/></IconButton>
        </header>
        <div className="dialog-body">{children}</div>
      </section>
    </div>
  )
}

export function Confirm({title,message,confirmLabel='Confirm',danger=false,onClose,onConfirm,busy,error}) {
  return (
    <Modal title={title} onClose={onClose}>
      <p>{message}</p>
      <Notice>{error}</Notice>
      <div className="form-actions">
        <Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
        <Button variant={danger?'danger':'primary'} onClick={onConfirm} busy={busy}>{confirmLabel}</Button>
      </div>
    </Modal>
  )
}
