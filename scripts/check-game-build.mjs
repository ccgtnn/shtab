import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import process from 'node:process'
import { URL } from 'node:url'

const root = new URL('../web/dist/', import.meta.url)
const read = path => readFile(new URL(path, root), 'utf8')
const [web, game, webManifest, gameManifest, webSW] = await Promise.all([
  read('index.html'), read('idle-game/index.html'), read('manifest.webmanifest'),
  read('idle-game/manifest.webmanifest'), read('sw.js'),
])
assert.ok(web.includes('/shtab/assets/'), 'Shtab build must survive the game build')
assert.ok(web.includes('<title>Штаб</title>'))
assert.ok(game.includes('/shtab/idle-game/assets/'), 'Game base must remain isolated')
assert.ok(game.includes('Content-Security-Policy') && !game.includes('__GAME_CONNECT_SRC__'))
assert.ok(game.includes("script-src 'self'"))
assert.ok(game.includes("connect-src 'self'"))
const manifest = JSON.parse(gameManifest)
for (const key of ['id', 'scope', 'start_url']) assert.equal(manifest[key], '/shtab/idle-game/')
assert.equal(manifest.orientation, 'portrait')
assert.equal(manifest.display, 'standalone')
assert.equal(JSON.parse(webManifest).id, '/shtab/')
assert.ok(webSW.includes('idle-game'), 'Shtab SW must exclude game navigation')
for (const icon of manifest.icons) await readFile(new URL('idle-game/' + icon.src, root))
await readFile(new URL('idle-game/sw.js', root))
process.stdout.write('Both Pages applications, game manifest, CSP and SW checks passed\n')
