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
const gameSW = await read('idle-game/sw.js')
for (const path of ['art/ship-on.webp','art/ship-off.webp','art/space-bg.webp','art/afk-chest.webp','art/zone-morning.webp','art/zone-day.webp','art/zone-evening.webp','art/cur-credits.webp','art/cur-xp.webp','art/cur-crystals.webp','art/cur-essence.webp','art/tile-energy.webp','art/tile-rage.webp','art/tile-shield.webp','art/tile-heal.webp','art/tile-meteor.webp','art/training-complete.webp','art/rules-robot.webp','art/profile-icon.webp','art/index-ring.webp','art/streak-flame.webp', ...Array.from({length:5}, (_, i) => `art/rank-${i + 1}.webp`), 'apple-touch-icon.png', ...manifest.icons.map(icon => icon.src)]) {
  await readFile(new URL('idle-game/' + path, root))
  assert.ok(gameSW.includes(path), path + ' must be precached')
}
for(const id of ['lyra','seira','mia','nox','vale','tara','airi','gretta','pix','selena','echo','runa','kaeli','oriel','morra','sirin','bronnie','volta','tea','astrid','ingrid','kira','ferra','snezhana']) {
  for(const suffix of ['', '-face']) {
    const path='art/hero-'+id+suffix+'.webp'
    const bytes=await readFile(new URL('idle-game/'+path,root))
    assert.equal(bytes.toString('ascii',0,4),'RIFF')
    assert.equal(bytes.toString('ascii',8,12),'WEBP')
    assert.ok(gameSW.includes(path),path+' must be precached')
  }
}
for(const path of ['art/faction-aurora.webp','art/faction-abyss.webp','art/faction-forge.webp','art/faction-nebula.webp','art/summon-bg.webp','art/loc-aurora-harbor.webp','art/loc-khara-canyons.webp','art/loc-selva-moon.webp']){
  await readFile(new URL('idle-game/'+path,root))
  assert.ok(gameSW.includes(path),path+' must be precached')
}
for(const id of ["aurora-harbor","khara-canyons","selva-moon","verdana-jungle","ferros-forges","aqua-city","nebula-observatory","nocturne","raider-citadel","rift-heart"]) {
  const path='art/loc-'+id+'.webp'
  const bytes=await readFile(new URL('idle-game/'+path,root))
  assert.equal(bytes.toString('ascii',0,4),'RIFF')
  assert.equal(bytes.toString('ascii',8,12),'WEBP')
  assert.ok(gameSW.includes(path),path+' must be precached')
}
for(const id of ["raider-captain","sand-golem","ice-queen","giant-flower","factory-titan","ruin-guardian","mad-oracle","fallen-shadow","abyss-queen","devourer"]) {
  for(const suffix of ['', '-face']){
    const path='art/boss-'+id+suffix+'.webp'
    const bytes=await readFile(new URL('idle-game/'+path,root))
    assert.equal(bytes.toString('ascii',0,4),'RIFF')
    assert.equal(bytes.toString('ascii',8,12),'WEBP')
    assert.ok(gameSW.includes(path),path+' must be precached')
  }
}
assert.ok(manifest.icons.some(icon => icon.src === 'icon-maskable-512.png' && icon.purpose === 'maskable'))
assert.ok(!gameSW.includes('art-src/'))
await assert.rejects(readFile(new URL('idle-game/art-src/ship-on.jpg', root)), { code: 'ENOENT' })
process.stdout.write('Both Pages applications, game manifest, CSP and SW checks passed\n')
