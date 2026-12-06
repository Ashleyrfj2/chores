import React,{useEffect,useState} from 'react'
import { HouseholdProvider } from './context/Household.jsx'
import Layout,{validPages} from './components/Layout.jsx'
import Dashboard from './pages/Dashboard.jsx'
import Calendar from './pages/Calendar.jsx'
import Chores from './pages/Chores.jsx'
import Routines from './pages/Routines.jsx'
import Reviews from './pages/Reviews.jsx'
import Members from './pages/Members.jsx'
import Rewards from './pages/Rewards.jsx'
import Reminders from './pages/Reminders.jsx'
import Reports from './pages/Reports.jsx'
import History from './pages/History.jsx'
import Settings from './pages/Settings.jsx'
import ChoreTracker from './components/ChoreTracker.jsx'
import './styles/app.css'

function currentPage() {
  const hash=window.location.hash.slice(1)
  return validPages.has(hash)?hash:'dashboard'
}

const views={
  dashboard:Dashboard,
  calendar:Calendar,
  chores:Chores,
  routines:Routines,
  reviews:Reviews,
  members:Members,
  rewards:Rewards,
  reminders:Reminders,
  reports:Reports,
  history:History,
  settings:Settings,
  weekly:ChoreTracker
}

function Workspace() {
  const [page,setPage]=useState(currentPage)
  useEffect(()=>{
    const changed=()=>setPage(currentPage())
    window.addEventListener('hashchange',changed)
    return ()=>window.removeEventListener('hashchange',changed)
  },[])
  const navigate=id=>{
    if(!validPages.has(id)) return
    setPage(id)
    window.location.hash=id
    window.scrollTo(0,0)
  }
  const View=views[page]||Dashboard
  return (
    <Layout page={page} navigate={navigate}>
      <View key={page} navigate={navigate}/>
    </Layout>
  )
}

export default function App() {
  return <HouseholdProvider><Workspace/></HouseholdProvider>
}
