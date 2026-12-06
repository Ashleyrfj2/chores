import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const cwd = fileURLToPath(new URL('..', import.meta.url))
const tasks = [
  spawn(process.execPath, ['server/index.mjs'], { cwd, stdio: 'inherit' }),
  spawn(process.execPath, ['node_modules/vite/bin/vite.js'], { cwd, stdio: 'inherit' })
]
let closing = false
function stop(code = 0) {
  if (closing) return
  closing = true
  for (const child of tasks) child.kill()
  process.exitCode = code
}
for (const child of tasks) {
  child.on('error', error => {
    console.error(error.message)
    stop(1)
  })
  child.on('exit', code => stop(code ?? 1))
}
process.on('SIGINT', () => stop())
process.on('SIGTERM', () => stop())
