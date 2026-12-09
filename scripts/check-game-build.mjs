import assert from 'node:assert/strict'
import { readFile,readdir } from 'node:fs/promises'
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
for(const name of ['nav-cabins','cabin-aurora','cabin-abyss','cabin-forge','cabin-nebula',...Array.from({length:4},(_,index)=>'cabin-abyss-'+(index+2))]){
  const path='art/'+name+'.webp'
  const bytes=await readFile(new URL('idle-game/'+path,root))
  assert.equal(bytes.toString('ascii',0,4),'RIFF')
  assert.equal(bytes.toString('ascii',8,12),'WEBP')
  const navigation=name==='nav-cabins'
  assert.equal(gameSW.includes(path),navigation,path+' must '+(navigation?'be precached':'load on opening a cabin'))
  if(!navigation)assert.ok(bytes.length<=180000,path+' must fit 180 KB')
}
const figurePath='art/vale-fig-1.webp'
const figureBytes=await readFile(new URL('idle-game/'+figurePath,root))
assert.equal(figureBytes.toString('ascii',0,4),'RIFF')
assert.equal(figureBytes.toString('ascii',8,12),'WEBP')
assert.equal(gameSW.includes(figurePath),false,figurePath+' must load on entering the cabin')
const heroData=await readFile(new URL('../idle-game/src/meta/hero-catalog.ts',import.meta.url),'utf8')
const live=heroData.split('export const heroCatalog')[1].split('\n]')[0]
const upcoming=heroData.split('export const upcomingHeroes')[1]?.split('\n]')[0]??''
for(const [block,released] of [[live,true],[upcoming,false]]){
  const ids=[...block.matchAll(/id:"([a-z]+)"/g)].map(match=>match[1])
  for(const id of ids)for(const suffix of ['', '-face']){
    const path='art/hero-'+id+suffix+'.webp'
    const bytes=await readFile(new URL('idle-game/'+path,root))
    assert.equal(bytes.toString('ascii',0,4),'RIFF')
    assert.equal(bytes.toString('ascii',8,12),'WEBP')
    assert.equal(gameSW.includes(path),released&&suffix==='-face',path+' must cache only released faces')
  }
}
for(const path of ['art/faction-aurora.webp','art/faction-abyss.webp','art/faction-forge.webp','art/faction-nebula.webp','art/summon-bg.webp','art/loc-aurora-harbor.webp','art/loc-khara-canyons.webp','art/loc-selva-moon.webp']){
  await readFile(new URL('idle-game/'+path,root))
  assert.ok(gameSW.includes(path),path+' must be precached')
}
const beyondData=await readFile(new URL('../idle-game-beyond/src/logic.ts',import.meta.url),'utf8')
for(const [,id] of beyondData.matchAll(/id:'([a-z]+)',name:/g)){
  const path='art/hero-'+id+'.webp'
  const bytes=await readFile(new URL('idle-game/'+path,root))
  assert.equal(bytes.toString('ascii',0,4),'RIFF')
  assert.equal(gameSW.includes(path),false,path+' must load on demand')
}
assert.ok(gameSW.includes('art/nav-beyond.webp'))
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

const assets=await readdir(new URL('idle-game/assets/',root))
// Modules emit ui-*.js; the hash order does not identify the screen.
const uiChunks=await Promise.all(assets.filter(name=>/^ui-.*\.js$/.test(name)).map(async name=>({name,code:await read('idle-game/assets/'+name)})))
const cabinsChunk=uiChunks.find(chunk=>chunk.code.includes('cabin-room'))?.name
assert.ok(cabinsChunk,'Cabins UI must remain a separate lazy chunk')
assert.ok(!game.includes(cabinsChunk),'Cabins must load on entry')

for(const name of ['event-tree','hero-vale-newyear','hero-echo-newyear']){
  const path='art/'+name+'.webp'
  const bytes=await readFile(new URL('idle-game/'+path,root))
  assert.equal(bytes.toString('ascii',0,4),'RIFF')
  assert.equal(bytes.toString('ascii',8,12),'WEBP')
  assert.ok(!gameSW.includes(path),path+' must load on entering its screen')
}

const navigatorChunk=uiChunks.find(chunk=>chunk.code.includes('navigator-map'))?.name
assert.ok(navigatorChunk,'Navigator UI must remain a separate lazy chunk')
assert.ok(!game.includes(navigatorChunk),'Navigator must load on entry')
