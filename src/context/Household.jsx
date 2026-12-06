import React,{createContext,useContext,useEffect,useMemo} from 'react'
import { useResource } from '../hooks/useResource.js'

const HouseholdContext=createContext(null)

export function HouseholdProvider({children}) {
  const people=useResource('/members',[])
  const categories=useResource('/categories',[])
  const settings=useResource('/settings',null)
  const preferences=settings.data || {
    householdName:'Sample household',
    currency:'USD',
    theme:'light',
    weekStartsOn:'monday',
    allowNegativeBalance:false
  }

  useEffect(()=>{
    const media=window.matchMedia('(prefers-color-scheme: dark)')
    const apply=()=>{
      const dark=preferences.theme==='dark'||(preferences.theme==='system'&&media.matches)
      document.documentElement.dataset.theme=dark?'dark':'light'
    }
    apply()
    media.addEventListener('change',apply)
    return ()=>media.removeEventListener('change',apply)
  },[preferences.theme])

  const value=useMemo(()=>({
    people:people.data,
    categories:categories.data,
    preferences,
    currency:preferences.currency,
    refreshPeople:people.reload,
    refreshCategories:categories.reload,
    refreshSettings:settings.reload,
    reloadAll:()=>{
      people.reload()
      categories.reload()
      settings.reload()
    },
    loading:people.loading||categories.loading||settings.loading,
    error:people.error||categories.error||settings.error
  }),[
    people.data,people.loading,people.error,people.reload,
    categories.data,categories.loading,categories.error,categories.reload,
    settings.data,settings.loading,settings.error,settings.reload
  ])

  return <HouseholdContext.Provider value={value}>{children}</HouseholdContext.Provider>
}

export function useHousehold() {
  const value=useContext(HouseholdContext)
  if(!value) throw new Error('HouseholdProvider is required')
  return value
}
