import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'
const manifest=JSON.parse(readFileSync(new URL('manifest.json',import.meta.url)))
const code=readFileSync(new URL(manifest.scrapers[0].filename,import.meta.url),'utf8')
function load(conf) {
  const calls=[]
  const ctx={module:{},global:{SCRAPER_SETTINGS:conf},console:{error(){}},fetch:async(url,opts)=>{
    calls.push({url,opts})
    if(opts.method==='HEAD') return {ok:true,url,headers:{'content-type':url.endsWith('page')?'text/html':'video/mp4'}}
    let result
    if(url.includes('api/media')) result={mid:2}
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
 assert.equal(p.calls.length,0)
})
for(const host of ['febcloud','febbox']) test(host+' standalone lookup',async()=>{
 const p=load(host==='febcloud'?{cloudUi:'synthetic'}:{uiToken:'synthetic'})
 const rows=await p.getStreams(1,'tv',1,2)
 assert.equal(rows.length,2)
 assert.ok(rows.every(r=>r.title.endsWith('E02.mp4') && r.headers.Referer && r.headers['User-Agent'] && !r.headers.Cookie))
 const auth=p.calls.filter(c=>c.opts.headers.Cookie)
 assert.equal(auth.length,1)
 assert.equal(new URL(auth[0].url).hostname,'www.'+host+'.com')
 assert.ok(p.calls.every(c=>!c.url.includes('synthetic') && c.url.startsWith('https://')))
})
test('movie and deduplication',async()=>assert.equal((await load({cloudUi:'synthetic'}).getStreams(1,'movie')).length,2))
