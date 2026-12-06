import { test } from 'node:test'
import assert from 'node:assert/strict'
import { openDatabase } from '../server/database/index.mjs'
import { createApiServer } from '../server/http.mjs'
import { today } from '../server/dates.mjs'

async function client(t) {
  const db=openDatabase(':memory:')
  const server=createApiServer(db)
  await new Promise((resolve,reject)=>{
    server.once('error',reject)
    server.listen(0,'127.0.0.1',resolve)
  })
  t.after(async()=>{
    await new Promise(resolve=>server.close(resolve))
    db.close()
  })
  const base='http://127.0.0.1:'+server.address().port+'/api'
  return async(path,options={})=>{
    const response=await fetch(base+path,{
      method:options.method||'GET',
      headers:{
        ...(options.body!==undefined?{'Content-Type':'application/json'}:{}),
        ...options.headers
      },
      ...(options.body===undefined?{}:{body:JSON.stringify(options.body)})
    })
    const data=response.headers.get('content-type')?.includes('application/json')
      ? await response.json()
      : await response.text()
    return {status:response.status,data,headers:response.headers}
  }
}

test('local API health and read routes respond with JSON',async t=>{
  const api=await client(t)
  assert.deepEqual((await api('/health')).data,{ok:true,database:'sqlite'})
  assert.equal((await api('/members')).data.length,3)
  assert.equal((await api('/chores')).data.length,6)
  assert.equal((await api('/settings')).status,200)
})

test('local API creates, schedules, completes and reviews a chore',async t=>{
  const api=await client(t)
  const created=await api('/chores',{
    method:'POST',
    body:{
      title:'API example chore',
      assignee_id:'member-b',
      steps:['Example step'],
      schedule:{frequency:'once',start:today()},
      reward:125
    }
  })
  assert.equal(created.status,201)
  const list=await api('/occurrences?start='+today()+'&end='+today())
  assert.equal(list.status,200)
  const occurrence=list.data.find(row=>row.chore_id===created.data.id)
  assert.ok(occurrence)
  const path='/occurrences/'+occurrence.id
  assert.equal((await api(path,{method:'PATCH',body:{action:'submit'}})).status,409)
  assert.equal((await api(path,{method:'PATCH',body:{action:'step',index:0,completed:true}})).status,200)
  assert.equal((await api(path,{method:'PATCH',body:{action:'submit'}})).data.status,'submitted')
  const reviews=await api('/reviews')
  assert.ok(reviews.data.some(row=>row.id===occurrence.id))
  assert.equal((await api(path,{method:'PATCH',body:{action:'approve'}})).data.status,'approved')
  assert.equal((await api('/ledger?member=member-b')).data[0].amount,125)
})

test('API validation produces client errors',async t=>{
  const api=await client(t)
  assert.equal((await api('/chores',{method:'POST',body:{title:''}})).status,400)
  assert.equal((await api('/chores/nonexistent')).status,404)
  assert.equal((await api('/members',{method:'DELETE'})).status,405)
  assert.equal((await api('/occurrences?start=2026-02-30')).status,400)
  assert.equal((await api('/unknown')).status,404)
})

test('API rejects cross-site mutations',async t=>{
  const api=await client(t)
  const response=await api('/members',{
    method:'POST',
    body:{name:'Example profile'},
    headers:{'Sec-Fetch-Site':'cross-site'}
  })
  assert.equal(response.status,403)
})

test('CSV response has a download header and correct media type',async t=>{
  const api=await client(t)
  const response=await api('/reports.csv?start='+today()+'&end='+today())
  assert.equal(response.status,200)
  assert.match(response.headers.get('content-type'),/^text\/csv/)
  assert.match(response.headers.get('content-disposition'),/attachment/)
  assert.match(response.data,/"Date","Title"/)
})

test('backup API requires explicit confirmation for replacement',async t=>{
  const api=await client(t)
  const backup=(await api('/backup')).data
  const inspection=await api('/backup/inspect',{method:'POST',body:backup})
  assert.equal(inspection.status,201)
  assert.equal(inspection.data.counts.members,3)
  assert.equal((await api('/backup/restore',{method:'POST',body:{backup,confirm:false}})).status,400)
  assert.equal((await api('/backup/restore',{method:'POST',body:{backup,confirm:true}})).status,201)
})
