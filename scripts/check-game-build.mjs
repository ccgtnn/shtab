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
for(const name of ['nav-cabins','cabin-aurora','cabin-abyss','cabin-forge','cabin-nebula']){
  const path='art/'+name+'.webp'
  const bytes=await readFile(new URL('idle-game/'+path,root))
  assert.equal(bytes.toString('ascii',0,4),'RIFF')
  assert.equal(bytes.toString('ascii',8,12),'WEBP')
  const navigation=name==='nav-cabins'
  assert.equal(gameSW.includes(path),navigation,path+' must '+(navigation?'be precached':'load on opening a cabin'))
  if(!navigation)assert.ok(bytes.length<=180000,path+' must fit 180 KB')
}
for(const id of ['lyra','seira','mia','nox','vale','tara','airi','gretta','pix','selena','echo','runa','kaeli','oriel','morra','sirin','bronnie','volta','tea','astrid','ingrid','kira','ferra','snezhana','eliana','vespera','ragna','yunona']) {
  for(const suffix of ['', '-face']) {
    const path='art/hero-'+id+suffix+'.webp'
    const bytes=await readFile(new URL('idle-game/'+path,root))
    assert.equal(bytes.toString('ascii',0,4),'RIFF')
    assert.equal(bytes.toString('ascii',8,12),'WEBP')
    assert.ok(gameSW.includes(path),path+' must be precached')
  }
}
const heroData=await readFile(new URL('../idle-game/src/meta/hero-catalog.ts',import.meta.url),'utf8')
const upcoming=heroData.split('export const upcomingHeroes')[1]?.split('\n]')[0]??''
const hiddenIds=[...upcoming.matchAll(/id:"([a-z]+)"/g)].map(match=>match[1])
assert.ok(hiddenIds.length>0,'Upcoming catalog must declare its hidden assets')
for(const id of hiddenIds)for(const suffix of ['', '-face']){
  const path='art/hero-'+id+suffix+'.webp'
  const bytes=await readFile(new URL('idle-game/'+path,root))
  assert.equal(bytes.toString('ascii',0,4),'RIFF')
  assert.equal(bytes.toString('ascii',8,12),'WEBP')
  assert.ok(!gameSW.includes(path),path+' must not be precached before release')
}
for(const path of ['art/faction-aurora.webp','art/faction-abyss.webp','art/faction-forge.webp','art/faction-nebula.webp','art/summon-bg.webp','art/loc-aurora-harbor.webp','art/loc-khara-canyons.webp','art/loc-selva-moon.webp']){
  await readFile(new URL('idle-game/'+path,root))
  assert.ok(gameSW.includes(path),path+' must be precached')
}
const locations=await readFile(new URL('../idle-game/src/meta/campaign-locations.ts',import.meta.url),'utf8')
const chapters=[...locations.matchAll(/"id":"([a-z-]+)","bossArtId":"([a-z-]+)"/g)]
assert.equal(chapters.length,20)
for(const [index,[,location,boss]] of chapters.entries()){
  for(const [name,precache] of [['loc-'+location,index<10],['boss-'+boss,index<10],['boss-'+boss+'-face',true]]){
    const path='art/'+name+'.webp'
    const bytes=await readFile(new URL('idle-game/'+path,root))
    assert.equal(bytes.toString('ascii',0,4),'RIFF')
    assert.equal(bytes.toString('ascii',8,12),'WEBP')
    assert.equal(gameSW.includes(path),precache,path+(precache?' must be precached':' must load on demand'))
  }
}
assert.ok(manifest.icons.some(icon => icon.src === 'icon-maskable-512.png' && icon.purpose === 'maskable'))
assert.ok(!gameSW.includes('art-src/'))
await assert.rejects(readFile(new URL('idle-game/art-src/ship-on.jpg', root)), { code: 'ENOENT' })
process.stdout.write('Both Pages applications, game manifest, CSP and SW checks passed\n')
