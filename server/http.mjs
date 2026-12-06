import { createServer } from 'node:http'
import { HttpError, fail, id, object, date } from './validation.mjs'
import { rangeFromQuery, positiveLimit } from './dates.mjs'
import { readWeek, patchWeek } from './legacy.mjs'
import { members, saveMember, categories, saveCategory } from './repositories/household.mjs'
import { chores, getChore, saveChore, duplicateChore, occurrences, getOccurrence, changeOccurrence, reviewQueue } from './repositories/chores.mjs'
import { ledger, settings, saveSettings, adjustment, grantAllowance, rewardCatalog, saveReward, redemptions, redeem, resolveRedemption } from './repositories/rewards.mjs'
import { routines, saveRoutine, reminders, saveReminder } from './repositories/routines.mjs'
import { report, dashboard, activity, occurrenceCsv } from './reports.mjs'
import { exportBackup, inspectBackup, restoreBackup } from './backup.mjs'

const MAX_BODY = 12 * 1024 * 1024

async function readBody(req) {
  const type=req.headers['content-type'] || ''
  if (!type.toLowerCase().startsWith('application/json')) fail('Expected application/json',415)
  let length=0
  const parts=[]
  for await (const chunk of req) {
    length+=chunk.length
    if (length>MAX_BODY) fail('Request body is too large',413)
    parts.push(chunk)
  }
  try {
    return object(JSON.parse(Buffer.concat(parts).toString('utf8')))
  } catch(error) {
    if (error instanceof HttpError) throw error
    fail('Invalid JSON')
  }
}

function sendJson(res,status,data) {
  const body=JSON.stringify(data)
  res.writeHead(status,{
    'Content-Type':'application/json; charset=utf-8',
    'Content-Length':Buffer.byteLength(body),
    'Cache-Control':'no-store',
    'X-Content-Type-Options':'nosniff'
  })
  res.end(body)
}

function sendCsv(res,text) {
  res.writeHead(200,{
    'Content-Type':'text/csv; charset=utf-8',
    'Content-Disposition':'attachment; filename="chores-report.csv"',
    'Cache-Control':'no-store',
    'X-Content-Type-Options':'nosniff'
  })
  res.end(text)
}

function flag(params,key) {
  return params.get(key)==='true'
}

function listOptions(params) {
  return {
    includeArchived:flag(params,'archived'),
    memberId:params.get('member') || null,
    categoryId:params.get('category') || null
  }
}

function routes(db) {
  return [
    ['GET', /^\/health$/, ()=>({ok:true,database:'sqlite'})],
    ['GET', /^\/dashboard$/, ()=>dashboard(db)],
    ['GET', /^\/legacy\/weeks\/([^/]+)$/, ({match})=>readWeek(db,date(match[1]))],
    ['PATCH', /^\/legacy\/weeks\/([^/]+)$/, ({match,body})=>patchWeek(db,date(match[1]),body)],

    ['GET', /^\/members$/, ({params})=>members(db,flag(params,'archived'))],
    ['POST', /^\/members$/, ({body})=>saveMember(db,body)],
    ['PATCH', /^\/members\/([^/]+)$/, ({body,match})=>saveMember(db,body,id(match[1]))],

    ['GET', /^\/categories$/, ({params})=>categories(db,flag(params,'archived'))],
    ['POST', /^\/categories$/, ({body})=>saveCategory(db,body)],
    ['PATCH', /^\/categories\/([^/]+)$/, ({body,match})=>saveCategory(db,body,id(match[1]))],

    ['GET', /^\/chores$/, ({params})=>chores(db,listOptions(params))],
    ['POST', /^\/chores$/, ({body})=>saveChore(db,body)],
    ['GET', /^\/chores\/([^/]+)$/, ({match})=>getChore(db,id(match[1]))],
    ['PATCH', /^\/chores\/([^/]+)$/, ({body,match})=>saveChore(db,body,id(match[1]))],
    ['POST', /^\/chores\/([^/]+)\/duplicate$/, ({match})=>duplicateChore(db,id(match[1]))],

    ['GET', /^\/occurrences$/, ({params})=>occurrences(db,{
      ...rangeFromQuery(params),
      memberId:params.get('member'),
      status:params.get('status')
    })],
    ['GET', /^\/occurrences\/([^/]+)$/, ({match})=>getOccurrence(db,id(match[1]))],
    ['PATCH', /^\/occurrences\/([^/]+)$/, ({body,match})=>changeOccurrence(db,id(match[1]),body)],
    ['GET', /^\/reviews$/, ()=>reviewQueue(db)],

    ['GET', /^\/routines$/, ({params})=>routines(db,flag(params,'archived'))],
    ['POST', /^\/routines$/, ({body})=>saveRoutine(db,body)],
    ['PATCH', /^\/routines\/([^/]+)$/, ({body,match})=>saveRoutine(db,body,id(match[1]))],

    ['GET', /^\/reminders$/, ({params})=>reminders(db,flag(params,'dismissed'))],
    ['POST', /^\/reminders$/, ({body})=>saveReminder(db,body)],
    ['PATCH', /^\/reminders\/([^/]+)$/, ({body,match})=>saveReminder(db,body,id(match[1]))],

    ['GET', /^\/ledger$/, ({params})=>ledger(db,{
      memberId:params.get('member'),
      start:params.get('start'),
      end:params.get('end'),
      limit:positiveLimit(params.get('limit'),250)
    })],
    ['POST', /^\/ledger\/adjustment$/, ({body})=>adjustment(db,body)],
    ['POST', /^\/ledger\/allowance$/, ({body})=>grantAllowance(db,body)],
    ['GET', /^\/rewards$/, ({params})=>rewardCatalog(db,flag(params,'archived'))],
    ['POST', /^\/rewards$/, ({body})=>saveReward(db,body)],
    ['PATCH', /^\/rewards\/([^/]+)$/, ({body,match})=>saveReward(db,body,id(match[1]))],
    ['GET', /^\/redemptions$/, ()=>redemptions(db)],
    ['POST', /^\/redemptions$/, ({body})=>redeem(db,body)],
    ['PATCH', /^\/redemptions\/([^/]+)$/, ({body,match})=>resolveRedemption(db,id(match[1]),body)],

    ['GET', /^\/settings$/, ()=>settings(db)],
    ['PATCH', /^\/settings$/, ({body})=>saveSettings(db,body)],
    ['GET', /^\/reports$/, ({params})=>report(db,rangeFromQuery(params))],
    ['GET', /^\/reports\.csv$/, ({params,res})=>{
      sendCsv(res,occurrenceCsv(occurrences(db,rangeFromQuery(params))))
    }],
    ['GET', /^\/activity$/, ({params})=>activity(db,{
      memberId:params.get('member'),
      limit:positiveLimit(params.get('limit'))
    })],
    ['GET', /^\/backup$/, ()=>exportBackup(db)],
    ['POST', /^\/backup\/inspect$/, ({body})=>inspectBackup(db,body)],
    ['POST', /^\/backup\/restore$/, ({body})=>restoreBackup(db,body)]
  ]
}

export function createApiServer(db) {
  const handlers=routes(db)
  return createServer(async (req,res)=>{
    try {
      const url=new URL(req.url,'http://localhost')
      if (!url.pathname.startsWith('/api/')) fail('Not found',404)
      const path=url.pathname.slice(4)
      // The app is local-only. Reject cross-origin browser writes rather than expose a public API.
      if (req.headers['sec-fetch-site']==='cross-site' && !['GET','HEAD'].includes(req.method)) {
        fail('Cross-origin changes are not allowed',403)
      }
      let methodExists=false
      for (const [method,pattern,handler] of handlers) {
        const match=path.match(pattern)
        if (!match) continue
        methodExists=true
        if (req.method!==method) continue
        const body=['POST','PATCH','PUT'].includes(method) ? await readBody(req) : null
        const value=await handler({body,match,params:url.searchParams,res})
        if (!res.writableEnded) sendJson(res,method==='POST'?201:200,value)
        return
      }
      fail(methodExists?'Method not allowed':'Not found',methodExists?405:404)
    } catch(error) {
      if (res.writableEnded) return
      if (error instanceof HttpError) {
        sendJson(res,error.status,{error:error.message,details:error.details})
      } else {
        console.error('API request failed:',error.message)
        sendJson(res,500,{error:'Unexpected server error'})
      }
    }
  })
}
