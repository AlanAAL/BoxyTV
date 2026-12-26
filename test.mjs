import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'
const manifest=JSON.parse(readFileSync(new URL('manifest.json',import.meta.url)))
const code=readFileSync(new URL(manifest.scrapers[0].filename,import.meta.url),'utf8')
function load(conf,info={mid:2}) {
  const calls=[]
  const ctx={module:{},global:{SCRAPER_SETTINGS:conf},console:{error(){}},fetch:async(url,opts)=>{
    calls.push({url,opts})
    if(url.endsWith('blocked.mp4')) return {ok:false,status:405}
    if(opts.method==='HEAD') return {ok:true,url,headers:{'content-type':url.endsWith('page')?'text/html':'video/mp4'}}
    let result
    if(url.includes('api/media')) result=info
    if(url.includes('to_share_page')) result={data:{share_link:'https://www.febcloud.com/share/demo'}}
    if(url.includes('file_share_list')) result={data:{file_list:[{fid:4,file_name:'Demo.S01E02.mp4'},{fid:5,file_name:'Demo.S01E20.mp4'}]}}
    if(url.includes('quality_list')) result={html:'<div data-url="https://media.invalid/one.mp4" data-quality="HD"><div data-url="https://media.invalid/page">',sources:[{file:'https://media.invalid/two.mp4'}]}
    return {ok:true,json:async()=>result}
  }}
  vm.runInNewContext(code,ctx)
  return {...ctx.module.exports,calls}
}
test('settings and missing login',async()=>{
 const p=load({})
 assert.equal((await p.onSettings())[1].isPassword,true)
 assert.equal((await p.getStreams(1)).length,0)
 assert.equal(p.calls.length,1)
})
for(const host of ['febcloud','febbox']) test(host+' standalone lookup',async()=>{
 const p=load(host==='febcloud'?{cloudUi:'synthetic'}:{uiToken:'synthetic'})
 const rows=await p.getStreams(1,'tv',1,2)
 assert.equal(rows.length,2)
 assert.ok(rows.every(r=>r.title.includes('S01 E02') && r.headers.Referer && r.headers['User-Agent'] && !r.headers.Cookie))
 const auth=p.calls.filter(c=>c.opts.headers.Cookie)
 assert.equal(auth.length,1)
 assert.equal(new URL(auth[0].url).hostname,'www.'+host+'.com')
 assert.ok(p.calls.every(c=>!c.url.includes('synthetic') && c.url.startsWith('https://')))
})
test('movie and deduplication',async()=>assert.equal((await load({cloudUi:'synthetic'}).getStreams(1,'movie')).length,2))
test('both routes, multiple versions, rejected HEAD, overlapping URLs',async()=>{
 const p=load({cloudUi:'synthetic'},{mid:2,versions:[
   {links:[{url:'https://media.invalid/one.mp4'},{url:'https://media.invalid/new.mkv'}]},
   {links:[{url:'https://media.invalid/blocked.mp4'}]}
 ]})
 const rows=await p.getStreams(1)
 assert.equal(rows.length,4)
 assert.equal(new Set(rows.map(r=>r.url)).size,4)
 assert.ok(rows.some(r=>r.name.includes('V2')))
 assert.ok(p.calls.every(c=>!c.url.includes('synthetic')))
})
test('API survives missing share and produces detailed Nuvio card',async()=>{
 const p=load({cloudUi:'synthetic'},{versions:[{links:[{url:'https://media.invalid/show.mkv',
   file_name:'Nocturne.2026.S01E03.1080p.WEB-DL.Atmos.mkv',quality:'ORG',size:'3.55 GB'}]}]})
 const [row]=await p.getStreams(1,'tv',1,3)
 assert.equal(row.name,'ShowBox V1 | Original | Cookie 1')
 assert.equal(row.size,row.title)
 assert.equal(row.title,'🎬 Nocturne - (2026) | S01 E03\n✨ 1080p | 💾 3.55 GB | 📦 MKV\n🔊 Atmos\n📥 WEB-DL | 🍪 Cookie #1')
})
