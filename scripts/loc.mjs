import { readdirSync, readFileSync } from 'node:fs'
import { join, extname } from 'node:path'

const extensions=new Set(['.js','.jsx','.mjs','.cjs','.ts','.tsx','.css','.sql','.html'])
const groups={application:0,tests:0,tooling:0}
const physical={application:0,tests:0,tooling:0}
function count(path,group) {
  for (const entry of readdirSync(path,{withFileTypes:true})) {
    const name=join(path,entry.name)
    if (entry.isDirectory()) count(name,group)
    else if (extensions.has(extname(name))) {
      const lines=readFileSync(name,'utf8').split(/\r?\n/)
      physical[group]+=lines.length-(lines.at(-1)===''?1:0)
      groups[group]+=lines.filter(line=>line.trim()&&!/^\s*(\/\/|\/\*|\*|\*\/|<!--)/.test(line)).length
    }
  }
}
count('src','application')
count('server','application')
count('tests','tests')
count('scripts','tooling')
console.log(JSON.stringify({nonblankNonCommentEstimate:groups,physicalLines:physical},null,2))
