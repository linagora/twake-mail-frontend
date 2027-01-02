// Prints the CSP hash sources of the inline scripts of built HTML pages, on
// one line, for the `script-src` directive of the Docker image (see
// apps/private/Dockerfile and deploy/docker/40-twake-mail-runtime.sh).
//
// Usage: node scripts/csp-script-hashes.mjs <index.html>...
import fs from 'node:fs'

import { cspScriptHashes } from './lib/cspScriptHashes.mjs'

const files = process.argv.slice(2)
if (files.length === 0) {
  console.error('Usage: node scripts/csp-script-hashes.mjs <index.html>...')
  process.exit(1)
}

const hashes = files.flatMap(file =>
  cspScriptHashes(fs.readFileSync(file, 'utf8'))
)
console.log([...new Set(hashes)].join(' '))
