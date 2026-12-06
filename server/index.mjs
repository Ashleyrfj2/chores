import { openDatabase } from './database/index.mjs'
import { createApiServer } from './http.mjs'
import { resolve } from 'node:path'

const filename=process.env.CHORE_DB_PATH || resolve('data','chores.sqlite')
const db=openDatabase(filename)
const server=createApiServer(db)
const port=4174

server.listen(port,'127.0.0.1',()=>{
  console.log('Chore API listening on http://127.0.0.1:'+port)
})

function stop() {
  server.close(()=>{
    db.close()
    process.exitCode=0
  })
}
process.on('SIGINT',stop)
process.on('SIGTERM',stop)
server.on('error',error=>{
  console.error(error.message)
  db.close()
  process.exitCode=1
})
