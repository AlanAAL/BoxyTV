import test from 'node:test'
import assert from 'node:assert/strict'
import {cookie,service,resolve,probe} from './server.mjs'
import {mkdtemp,writeFile,rm,readFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {once} from 'node:events'
const jar='#HttpOnly_.febbox.com\tTRUE\t/\tTRUE\t0\tui\tsynthetic'
const manifest=JSON.parse(await readFile(new URL('manifest.json',import.meta.url)))
const addon=(await import('./'+manifest.scrapers[0].filename)).default

test('manifest and Nuvio entry point',async()=>{
  assert.deepEqual(manifest.scrapers[0].supportedTypes,['movie','tv'])
  assert.deepEqual(await addon.getStreams('bad'),[])
  assert.deepEqual(await addon.getStreams(1,'tv'),[])
})
test('domain, expiration, injection and path rules',()=>{
  assert.equal(cookie(jar,'/console'),'ui=synthetic')
  for(const bad of ['',jar.replace('TRUE','FALSE'),jar.replace('febbox','other'),jar.replace('\t0','\t1'),jar+';other=x',jar.replace('/','/con')])
    assert.throws(()=>cookie(bad,'/console'),{status:401})
})
test('local search, denied origins and missing cookie',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'boxytv-'))
  await writeFile(join(dir,'library.json'),JSON.stringify([{title:'Sample',id:1,type:'movie'}]))
  const server=service(dir).listen(48621,'127.0.0.1')
  await once(server,'listening')
  t.after(async()=>{server.close();await rm(dir,{recursive:true})})
  assert.equal((await addon.search('amp'))[0].id,1)
  const url='http://127.0.0.1:48621/movie/1'
  assert.equal((await fetch(url,{headers:{Origin:'null','X-BoxyTV':'1'}})).status,403)
  assert.equal((await fetch(url,{headers:{'X-BoxyTV':'1'}})).status,401)
})
test('TV lookup, multiple qualities, manual redirect and HTML rejection',async t=>{
  const seen=[]
  t.mock.method(globalThis,'fetch',async (url,opts)=>{
    const u=new URL(url)
    seen.push([u,opts.headers])
    if(u.pathname.includes('api/media')) return Response.json({mid:8})
    if(u.pathname.includes('to_share')) return Response.json({data:{share_link:'https://www.febbox.com/share/example'}})
    if(u.pathname.includes('file_share')) return Response.json({data:{file_list:u.searchParams.has('parent_id') ?
      [{fid:3,file_name:'Demo.S01E02.mp4'},{fid:4,file_name:'Demo.S01E020.mp4'}]:[{fid:2,file_name:'Season 1'}]}})
    if(u.pathname.includes('quality_list')) return Response.json({html:'<div data-url="/jump" data-quality="HD"></div><div data-url="/second" data-quality="4K"></div><div data-url="/page"></div>'})
    if(u.pathname==='/jump') return new Response(null,{status:302,headers:{Location:'/first'}})
    return new Response(u.pathname==='/page'?'<html>login':'0000ftypisom')
  })
  const rows=await resolve('tv/1/1/2',{title:'Demo'},jar)
  assert.equal(rows.length,2)
  assert.ok(rows.every(x=>x.headers.Referer && x.headers['User-Agent'] && !x.headers.Cookie))
  assert.equal(await probe('https://other.invalid/video'),undefined)
  const auth=seen.filter(([,h])=>h.Cookie)
  assert.equal(auth.length,1)
  assert.equal(auth[0][0].searchParams.get('fid'),'3')
  assert.equal(auth[0][1].Cookie,'ui=synthetic')
  assert.ok(seen.every(([u])=>!u.href.includes('synthetic')))
})
