import { useCallback,useEffect,useRef,useState } from 'react'
import { request } from '../services/api.js'

export function useResource(path,initial=null) {
  const [data,setData]=useState(initial)
  const [loading,setLoading]=useState(true)
  const [refreshing,setRefreshing]=useState(false)
  const [error,setError]=useState('')
  const [revision,setRevision]=useState(0)
  const loadedPath=useRef(null)
  const reload=useCallback(()=>setRevision(value=>value+1),[])

  useEffect(()=>{
    const controller=new AbortController()
    let active=true
    const isRefresh=loadedPath.current===path
    setLoading(!isRefresh)
    setRefreshing(isRefresh)
    setError('')
    request(path,{signal:controller.signal})
      .then(value=>{
        if(active) {
          loadedPath.current=path
          setData(value)
        }
      })
      .catch(error=>{
        if(active && error.name!=='AbortError') setError(error.message)
      })
      .finally(()=>{
        if(active) {
          setLoading(false)
          setRefreshing(false)
        }
      })
    return ()=>{
      active=false
      controller.abort()
    }
  },[path,revision])

  return {
    data,
    loading:loading||loadedPath.current!==path,
    refreshing,
    error,
    reload,
    setData
  }
}

export function useAction(onSuccess) {
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const locked=useRef(false)
  const run=async(callback)=>{
    if(locked.current) return undefined
    locked.current=true
    setBusy(true)
    setError('')
    try {
      const result=await callback()
      await onSuccess?.(result)
      return result
    } catch(error) {
      setError(error.message)
      return undefined
    } finally {
      locked.current=false
      setBusy(false)
    }
  }
  return {run,busy,error,clearError:()=>setError('')}
}
