import { active, boolean, existing, fail, integer, object, string, choice, date } from '../validation.mjs'
import { transaction } from '../database/index.mjs'
import { today, monday } from '../dates.mjs'
import { newId, audit, balance, addLedger } from './shared.mjs'

export function ledger(db, options = {}) {
  const where = []
  const params = []
  if (options.memberId) {
    where.push('ledger.member_id=?')
    params.push(options.memberId)
  }
  if (options.start) {
    where.push('effective_date>=?')
    params.push(date(options.start))
  }
  if (options.end) {
    where.push('effective_date<=?')
    params.push(date(options.end))
  }
  const limit = options.limit || 250
  return db.prepare(`
    SELECT ledger.*, members.name AS member_name
    FROM ledger JOIN members ON members.id=ledger.member_id
  ` + (where.length ? ' WHERE ' + where.join(' AND ') : '') +
  ' ORDER BY effective_date DESC,ledger.id DESC LIMIT ?').all(...params,limit)
}

export function settings(db) {
  const rows = db.prepare("SELECT key,value FROM settings WHERE key<>'seeded'").all()
  return Object.fromEntries(rows.map(row => [row.key,JSON.parse(row.value)]))
}

export function saveSettings(db,input) {
  const body = object(input)
  const old = settings(db)
  const combined = { ...old,...body }
  const next = {
    householdName:string(combined.householdName,'Household name',{max:80}),
    currency:choice(combined.currency,'Currency',['USD','CAD','GBP','EUR','POINTS']),
    theme:choice(combined.theme,'Theme',['light','dark','system'],'light'),
    weekStartsOn:choice(combined.weekStartsOn,'Week starts on',['monday','sunday'],'monday'),
    allowNegativeBalance:boolean(combined.allowNegativeBalance,'Allow negative balance')
  }
  return transaction(db,() => {
    const update = db.prepare('INSERT INTO settings(key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value')
    for (const [key,value] of Object.entries(next)) update.run(key,JSON.stringify(value))
    audit(db,'updated','settings','household','Household settings updated')
    return settings(db)
  })
}

export function adjustment(db,input) {
  const body = object(input)
  const member = active(db,'members',body.member_id,'Member')
  const amount = integer(body.amount,'Amount',{min:-100000,max:100000})
  if (!amount) fail('Amount cannot be zero')
  const description = string(body.description,'Description',{max:300})
  const day = date(body.effective_date || today())
  return transaction(db,() => {
    if (!settings(db).allowNegativeBalance && balance(db,member.id)+amount<0) {
      fail('Adjustment would make the balance negative',409)
    }
    addLedger(db,{
      member_id:member.id,
      kind:'adjustment',
      amount,
      description,
      effective_date:day
    })
    audit(db,'adjusted','member',member.id,description,member.id)
    return { balance:balance(db,member.id) }
  })
}

export function grantAllowance(db,input) {
  const week = monday(date(object(input).week || today(),'Allowance week'))
  const members = db.prepare('SELECT * FROM members WHERE archived=0 AND weekly_allowance>0').all()
  return transaction(db,() => {
    let count = 0
    for (const member of members) {
      if (addLedger(db,{
        member_id:member.id,
        kind:'allowance',
        amount:member.weekly_allowance,
        description:'Weekly allowance',
        effective_date:week,
        unique_key:'allowance:'+member.id+':'+week
      })) count++
    }
    audit(db,'granted','allowance',week,'Granted '+count+' weekly allowances')
    return { count,week }
  })
}

export function rewardCatalog(db,includeArchived=false) {
  return db.prepare('SELECT * FROM reward_catalog WHERE archived=0 OR ?=1 ORDER BY title')
    .all(Number(includeArchived)).map(row=>({...row,archived:Boolean(row.archived)}))
}

export function saveReward(db,input,rewardId=null) {
  const body = object(input)
  const old = rewardId ? existing(db,'reward_catalog',rewardId,'Reward') : {}
  const value = {...old,...body}
  const title = string(value.title,'Reward title',{max:100})
  const description = string(value.description,'Description',{min:0,max:1000,fallback:''})
  const cost = integer(value.cost,'Cost',{min:1,max:100000})
  const archived = boolean(body.archived,'Archived',Boolean(old.archived))
  const id = rewardId || newId()
  return transaction(db,() => {
    if (rewardId) db.prepare('UPDATE reward_catalog SET title=?,description=?,cost=?,archived=? WHERE id=?')
      .run(title,description,cost,Number(archived),id)
    else db.prepare('INSERT INTO reward_catalog(id,title,description,cost,archived) VALUES (?,?,?,?,?)')
      .run(id,title,description,cost,Number(archived))
    audit(db,rewardId?'updated':'created','reward',id,title)
    return rewardCatalog(db,true).find(row=>row.id===id)
  })
}

export function redemptions(db) {
  return db.prepare(`
    SELECT redemptions.*, members.name AS member_name
    FROM redemptions JOIN members ON members.id=redemptions.member_id
    ORDER BY created_at DESC,id
  `).all()
}

export function redeem(db,input) {
  const body = object(input)
  const member = active(db,'members',body.member_id,'Member')
  const reward = active(db,'reward_catalog',body.reward_id,'Reward')
  return transaction(db,() => {
    if (!settings(db).allowNegativeBalance && balance(db,member.id)<reward.cost) {
      fail('Insufficient reward balance',409)
    }
    const id = newId()
    db.prepare("INSERT INTO redemptions(id,reward_id,member_id,title,cost,status) VALUES (?,?,?,?,?,'pending')")
      .run(id,reward.id,member.id,reward.title,reward.cost)
    addLedger(db,{
      member_id:member.id,
      kind:'redemption',
      amount:-reward.cost,
      description:reward.title,
      effective_date:today(),
      unique_key:'redemption:'+id
    })
    audit(db,'redeemed','reward',reward.id,reward.title,member.id)
    return redemptions(db).find(row=>row.id===id)
  })
}

export function resolveRedemption(db,redemptionId,input) {
  const status = choice(object(input).status,'Status',['fulfilled','cancelled'])
  return transaction(db,() => {
    const row = db.prepare('SELECT * FROM redemptions WHERE id=?').get(redemptionId)
    if (!row) fail('Redemption not found',404)
    if (row.status!=='pending') fail('Redemption has already been resolved',409)
    db.prepare('UPDATE redemptions SET status=? WHERE id=?').run(status,redemptionId)
    if (status==='cancelled') {
      addLedger(db,{
        member_id:row.member_id,
        kind:'adjustment',
        amount:row.cost,
        description:'Cancelled reward: '+row.title,
        effective_date:today(),
        unique_key:'refund:'+redemptionId
      })
    }
    audit(db,status,'redemption',row.id,row.title,row.member_id)
    return redemptions(db).find(item=>item.id===row.id)
  })
}
