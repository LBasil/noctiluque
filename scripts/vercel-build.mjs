// Assemble le site et la fonction au format attendu par Vercel (Build Output API v3).
import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { build } from 'esbuild'

const out = '.vercel/output', fn = `${out}/functions/api/salon.func`
rmSync(out, { recursive: true, force: true })
mkdirSync(fn, { recursive: true })
cpSync('client/dist', `${out}/static`, { recursive: true })
await build({ entryPoints: ['server/src/vercel.ts'], bundle: true, platform: 'node', format: 'esm', target: 'node22', outfile: `${fn}/index.mjs` })
writeFileSync(`${fn}/.vc-config.json`, JSON.stringify({ runtime: 'nodejs22.x', handler: 'index.mjs', launcherType: 'Nodejs', shouldAddHelpers: false, maxDuration: 15 }, null, 2))
writeFileSync(`${out}/config.json`, JSON.stringify({
  version: 3,
  routes: [
    { src: '/assets/(.*)', headers: { 'cache-control': 'public, max-age=31536000, immutable' }, continue: true },
    { handle: 'filesystem' },
  ],
}, null, 2))
console.log('Sortie Vercel prête')
