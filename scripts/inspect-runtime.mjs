// Read-only diagnostic: inspect selected source text inside the installed application archive.
import { openSync, readSync, closeSync } from 'node:fs'
const archive = process.argv[2], needle = process.argv[3]
const host = process.argv.includes('--host')
if (!archive || !needle) throw new Error('usage: node inspect-runtime.mjs <app.asar> <needle> [--host]')
const fd = openSync(archive, 'r')
try {
  const prefix = Buffer.alloc(16); readSync(fd, prefix, 0, 16, 0)
  const bytes = Buffer.alloc(prefix.readUInt32LE(12)); readSync(fd, bytes, 0, bytes.length, 16)
  const rows = []
  function walk(node, path = '') {
    for (const [name, item] of Object.entries(node.files || {})) {
      const p = path ? `${path}/${name}` : name
      if (item.files) walk(item, p)
      else if (p.startsWith('dsh/node_modules/@deepseek-ai/dsh-') && (host ? p.includes('/dsh-tool-todo/') && p.endsWith('/lib/index.js') : p.endsWith('/lib/client.js')) && !item.unpacked && item.size < 5_000_000) rows.push([p, item])
    }
  }
  walk(JSON.parse(bytes.toString('utf8')))
  for (const [path, item] of rows) {
    const content = Buffer.alloc(item.size); readSync(fd, content, 0, content.length, 8 + prefix.readUInt32LE(4) + Number(item.offset))
    const source = content.toString('utf8'); let index = -1, count = 0
    while ((index = source.indexOf(needle, index + 1)) >= 0 && count++ < 5) console.log(`\n${path} @ ${index}\n${source.slice(Math.max(0, index - 250), index + 700)}`)
  }
} finally { closeSync(fd) }
