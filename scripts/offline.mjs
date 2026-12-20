import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'

const files = readdirSync('dist', { recursive: true, withFileTypes: true })
  .filter((f) => f.isFile() && f.name !== 'sw.js')
  .map((f) => (f.parentPath + '/' + f.name).replaceAll('\\', '/').replace(/^dist\//, '/'))
  .sort()
const script = readFileSync('scripts/worker.js', 'utf8')
const hash = createHash('sha256').update(script)
for (const file of files) hash.update(file).update(readFileSync('dist' + file))
const version = 'compound-' + hash.digest('hex').slice(0, 20)
const assets = files.map((file) => (file === '/index.html' ? '/' : file))
writeFileSync(
  'dist/sw.js',
  `const version=${JSON.stringify(version)},assets=${JSON.stringify(assets)};\n${script}`,
)
