import React,{useEffect,useState} from 'react'
import { HouseholdProvider } from './context/Household.jsx'
import Layout,{validPages} from './components/Layout.jsx'
import Dashboard from './pages/Dashboard.jsx'
import ChoreTracker from './components/ChoreTracker.jsx'
import './styles/app.css'

function currentPage() {
  const hash=window.location.hash.slice(1)
  return validPages.has(hash)?hash:'dashboard'
}

const views={
  dashboard:Dashboard,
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
