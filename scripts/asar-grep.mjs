// Reads the DSH application archive and prints the surrounding source of a
// pattern, so event shapes can be confirmed instead of guessed. Read-only.
import { openSync, readSync } from 'node:fs'

const arc = process.argv[2]
const needle = process.argv[3] || 'tool/result'
const before = Number(process.argv[4] || 260)
const after = Number(process.argv[5] || 320)
const limit = Number(process.argv[6] || 6)
const pathFilter = process.argv[7] ? new RegExp(process.argv[7]) : null

const fd = openSync(arc, 'r')
const headerSize = Buffer.alloc(16)
readSync(fd, headerSize, 0, 16, 0)
const header = Buffer.alloc(headerSize.readUInt32LE(12))
readSync(fd, header, 0, header.length, 16)
const root = JSON.parse(header.toString())
const base = 8 + headerSize.readUInt32LE(4)

const entries = []
function walk(node, prefix) {
  for (const [name, value] of Object.entries(node.files || {})) {
    const path = prefix ? `${prefix}/${name}` : name
    if (value.files) walk(value, path)
    else if (path.startsWith('dsh/node_modules/') && (pathFilter ? pathFilter.test(path) && /\.(m?js)$/.test(path) : /\/lib\/index\.(m?js)$/.test(path)) && !value.unpacked && value.size < 6_000_000) entries.push([path, value])
  }
}
walk(root, '')

let shown = 0
for (const [path, entry] of entries) {
  if (shown >= limit) break
  const data = Buffer.alloc(entry.size)
  readSync(fd, data, 0, data.length, base + Number(entry.offset))
  const source = data.toString()
  const index = source.indexOf(needle)
  if (index < 0) continue
  shown += 1
  console.log(`=== ${path}`)
  console.log(source.slice(Math.max(0, index - before), index + after).replace(/\n/g, ' ⏎ '))
  console.log()
}
if (!shown) console.log(`no match for ${needle}`)
