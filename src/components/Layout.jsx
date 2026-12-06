import React,{useState} from 'react'
import {
  Activity, Bell, CalendarDays, CheckSquare, ChevronLeft, ClipboardList,
  Gift, Home, Layers, ListChecks, Menu, Settings, ShieldCheck, Users, X
} from 'lucide-react'
import { useHousehold } from '../context/Household.jsx'
import { Button,Notice } from './ui.jsx'
import { formatDate,dateKey } from '../utils/dates.js'

const sections=[
  {label:'Plan',items:[
    ['dashboard','Overview',Home],
    ['calendar','Calendar',CalendarDays],
    ['chores','Chore library',ClipboardList],
    ['routines','Routines',ListChecks]
  ]},
  {label:'Household',items:[
    ['reviews','Approvals',ShieldCheck],
    ['members','Members',Users],
    ['rewards','Rewards & allowance',Gift],
    ['reminders','Reminders',Bell]
  ]},
  {label:'Manage',items:[
    ['reports','Reports',Activity],
    ['history','Activity history',CheckSquare],
    ['settings','Settings',Settings],
    ['weekly','Original weekly view',Layers]
  ]}
]

export const validPages=new Set(sections.flatMap(section=>section.items.map(item=>item[0])))

function Navigation({page,navigate,close}) {
  return (
    <nav aria-label="Main navigation" className="navigation">
      {sections.map(section=>(
        <div className="nav-section" key={section.label}>
          <div className="nav-label">{section.label}</div>
          {section.items.map(([id,label,Icon])=>(
            <a key={id} href={'#'+id} className={'nav-link '+(page===id?'active':'')} aria-current={page===id?'page':undefined}
              onClick={event=>{event.preventDefault();navigate(id);close()}}>
              <Icon size={19} aria-hidden="true"/>
              <span>{label}</span>
            </a>
          ))}
        </div>
      ))}
    </nav>
  )
}

export default function Layout({page,navigate,children}) {
  const [mobile,setMobile]=useState(false)
  const household=useHousehold()
  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">Skip to content</a>
      {mobile&&<button className="mobile-scrim" onClick={()=>setMobile(false)} aria-label="Close navigation"/>}
      <aside className={'sidebar '+(mobile?'sidebar-open':'')}>
        <div className="brand">
          <div className="brand-icon"><CheckSquare size={25}/></div>
          <div>
            <strong>Choreboard</strong>
            <span>Household workspace</span>
          </div>
          <button className="mobile-close" aria-label="Close menu" onClick={()=>setMobile(false)}><X size={20}/></button>
        </div>
        <Navigation page={page} navigate={navigate} close={()=>setMobile(false)}/>
        <div className="sidebar-footer">
          <span className="local-dot"/>
          <div><strong>Local workspace</strong><small>SQLite · demo profiles</small></div>
        </div>
      </aside>
      <div className="app-content">
        <header className="topbar">
          <div className="topbar-title">
            <button className="menu-toggle" onClick={()=>setMobile(true)} aria-label="Open navigation"><Menu size={22}/></button>
            <div><strong>{household.preferences.householdName}</strong><span>Household dashboard</span></div>
          </div>
          <div className="topbar-date">
            <CalendarDays size={16}/>
            {formatDate(dateKey(),{weekday:'short',month:'short',day:'numeric'})}
          </div>
        </header>
        <main id="main-content" className="main-content">
          {household.error&&<Notice onRetry={household.reloadAll}>{household.error}</Notice>}
          {children}
        </main>
      </div>
    </div>
  )
}
