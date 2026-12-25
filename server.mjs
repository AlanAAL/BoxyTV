// SPDX-License-Identifier: GPL-3.0-only
import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {homedir} from 'node:os'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'

const home = process.env.BOXYTV_DIR || join(homedir(), '.boxytv')
const feb = 'https://www.febbox.com'
const mapping = 'https://id-mapping-api-showbox-proxy.hf.space/api/media/'
const headers = {'User-Agent':'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36', Referer:feb+'/'}
const fail = (status,message) => { throw Object.assign(new Error(message),{status}) }

export function cookie(text,path,now=Date.now()/1000,target='www.febbox.com') {
  const rows = []
  for (const line of text.replace(/^\uFEFF/,'').split(/\r?\n/)) {
    const fields = line.replace(/^#HttpOnly_/,'').split('\t')
    if (fields.length !== 7) continue
    const [domain,sub,p,secure,expires,name,value] = fields
    const host = domain.toLowerCase().replace(/^\./,'')
    if (host !== target && !(host === target.slice(4) && sub === 'TRUE')) continue
    if (!/^(TRUE|FALSE)$/.test(secure) || !/^\d+$/.test(expires) || (+expires && +expires <= now)) continue
    if (!p.startsWith('/') || !(path===p || path.startsWith(p.endsWith('/')?p:p+'/'))) continue
    if (name !== 'ui' || !/^[\x21-\x7e]+$/.test(value) || /[;",\\]/.test(value) || value==='PLACEHOLDER') continue
    rows.push({p,value})
  }
  if (!rows.length) fail(401,'Missing or expired FebBox ui cookie')
  return 'ui='+rows.sort((a,b)=>b.p.length-a.p.length)[0].value
}

const hosts = [feb,'https://www.febcloud.com']
async function json(url, jar, hops=0) {
  const u = new URL(url)
  const h = hosts.includes(u.origin) ? {...headers,'Accept-Language':'en','X-Requested-With':'XMLHttpRequest'} : {}
  if (jar && hosts.includes(u.origin)) h.Cookie=cookie(jar,u.pathname,undefined,u.hostname)
  const r=await fetch(u,{headers:h,redirect:'manual',signal:AbortSignal.timeout(45000)})
  if (r.status>=300 && r.status<400 && r.headers.has('location')) {
    await r.body?.cancel()
    const next=new URL(r.headers.get('location'),u)
    if(hops>=4 || !hosts.includes(u.origin) || !hosts.includes(next.origin) ||
       next.pathname!==u.pathname) fail(502,'Unexpected service redirect')
    return json(next,jar,hops+1)
  }
  if ([401,403].includes(r.status)) fail(401,'Access denied. Check FebBox sign-in and permissions')
  if (!r.ok) fail(502,'Upstream request failed')
  return r.json()
}

export async function lookup(path, item) {
  const mid=item.mid || await json(mapping+path).then(r=>r.mid || r.id || r.data?.mid)
  if (!/^\d+$/.test(mid)) fail(404,'No ShowBox match')
  const [type,,season,episode]=path.split('/')
  const share=await json(feb+'/mbp/to_share_page?box_type='+(type==='tv'?2:1)+'&mid='+mid+'&json=1')
  const key=share.data?.share_link?.match(/\/share\/([\w-]+)/)?.[1]
  if (!key) fail(404,'No FebBox share')
  async function list(parent='') {
    const r=await json(feb+'/file/file_share_list?share_key='+key+(parent?'&parent_id='+encodeURIComponent(parent)+'&page=1':''))
    if (!Array.isArray(r.data?.file_list)) fail(502,'Cannot list share')
    return r.data.file_list
  }
  let files=await list()
  if (type==='tv') {
    const folder=files.find(f=>new RegExp('^season\\s*0*'+season+'$','i').test(f.file_name))
    if (folder) files=await list(folder.fid)
    const match=new RegExp('(?:s0*'+season+'[ ._-]*e0*'+episode+'|\\b0*'+season+'x0*'+episode+'|\\b(?:episode|ep|e)\\s*0*'+episode+')(?!\\d)','i')
    files=files.filter(f=>match.test(f.file_name) && !new RegExp('s(?!0*'+season+'e)\\d+e','i').test(f.file_name))
  }
  return {key, files:files.filter(f=>!Number(f.is_dir) && /\.(mp4|mkv|m4v|webm|mov)$/i.test(f.file_name))}
}

export function sources(data) {
  const out=[]
  for(const [tag] of (data.html || '').matchAll(/<[^>]*\bdata-url\s*=[^>]*>/gi)) {
    const attr=name=>tag.match(new RegExp(name+'\\s*=\\s*(["\'])(.*?)\\1','i'))?.[2]?.replace(/&amp;/g,'&')
    out.push({url:attr('data-url'),quality:attr('data-quality')})
  }
  for(const s of data.sources || data.data?.sources || []) out.push({url:s.file || s.url,quality:s.label || s.quality})
  return out
}

// Only follow HTTPS redirects within the media hosting domain. Never forward cookies.
export async function probe(raw) {
  if (!raw) return
  let u=new URL(raw,feb)
  for(let hop=0;hop<5;hop++) {
    if(u.protocol!=='https:' || u.username || u.password || u.port ||
       !/(^|\.)(febbox|febcloud)\.com$/i.test(u.hostname)) return
    const r=await fetch(u,{headers:{...headers,Range:'bytes=0-511'},redirect:'manual',signal:AbortSignal.timeout(6500)})
    try {
      if ([301,302,303,307,308].includes(r.status) && r.headers.has('location')) {
        u=new URL(r.headers.get('location'),u)
        continue
      }
      if (!r.ok || !r.body) return
      const reader=r.body.getReader()
      try {
        const {value}=await reader.read()
        if (!value) return
        const bytes=Buffer.from(value)
        if (bytes.toString('ascii',4,8)==='ftyp' || bytes.toString('hex',0,4)==='1a45dfa3' ||
            bytes.toString('utf8').trimStart().startsWith('#EXTM3U')) return u.href
      } finally { await reader.cancel() }
    } finally { if(!r.body?.locked) await r.body?.cancel() }
  }
}

export async function resolve(path,item,jar) {
  const endpoint='/console/video_quality_list'
  let origin=feb
  try { cookie(jar,endpoint) } catch {
    cookie(jar,endpoint,undefined,'www.febcloud.com')
    origin=hosts[1]
  }
  const {key,files}=await lookup(path,item)
  if (!files.length) fail(404,'No matching video file')
  const results=new Map()
  for(const f of files) {
    try {
      const data=await json(origin+endpoint+'?fid='+encodeURIComponent(f.fid)+'&share_key='+key,jar)
      await Promise.allSettled(sources(data).map(async s=>{
        const url=await probe(s.url)
        if (!url) return
        const quality=String(s.quality || 'Original')
        results.set(url,{name:'BoxyTV '+quality,title:item.title+'\n'+f.file_name,quality,url,
          size:f.file_size,provider:'BoxyTV',headers:{...headers}})
      }))
    } catch(e) { if(e.status===401) throw e }
  }
  if (!results.size) fail(502,'No verified media. Check session, permissions and media host')
  return [...results.values()]
}

export function service(dir=home) {
  return createServer(async(req,res)=>{
    const send=(status,value)=>{
      res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'})
      res.end(JSON.stringify(value))
    }
    try {
      if(req.method!=='GET' || req.headers.host!=='127.0.0.1:48621' || req.headers.origin || req.headers['x-boxytv']!=='1') return send(403,[])
      const u=new URL(req.url,'http://127.0.0.1:48621')
      const library=JSON.parse(await readFile(join(dir,'library.json'),'utf8'))
      const path=u.pathname.slice(1)
      if(path==='search') {
        const q=(u.searchParams.get('q')||'').toLowerCase()
        return send(200,library.filter(i=>i.title.toLowerCase().includes(q)).map(({id,title,type})=>({id,title,type})))
      }
      if(!/^(movie\/\d+|tv\/\d+\/\d+\/[1-9]\d*)$/.test(path)) return send(400,[])
      const [type,id]=path.split('/')
      const item=library.find(i=>i.type===type && String(i.id)===id)
      if(!item) fail(404,'Title absent from private library')
      const jar=await readFile(join(dir,'cookie.txt'),'utf8').catch(()=>fail(401,'Cannot read cookie.txt'))
      send(200,await resolve(path,item,jar))
    } catch(e) {
      const msg=e.status ? e.message : e.code==='ENOENT'?'Missing library.json':'Check library format and upstream connection'
      console.error('BoxyTV:',msg)
      send(e.status || 502,{error:msg})
    }
  })
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href)
  service().listen(48621,'127.0.0.1',()=>console.log('BoxyTV ready on loopback port 48621'))
