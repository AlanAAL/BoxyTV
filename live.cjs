const mod={}
const src=require('fs').readFileSync('boxytv.js','utf8')
if(!src.includes("var FEBCLOUD_UI = ''")) throw Error('Public test requires blank settings')
async function observe(url,opts){
 const t=Date.now()
 if(opts.headers.Cookie) throw Error('Public requests only')
 const r=await fetch(url,{...opts,signal:AbortSignal.timeout(6000)})
 const data=await r.json()
 console.log(new URL(url).pathname,r.status,Date.now()-t,'ms',data.login_required?'Login required':'')
 return {ok:r.ok,json:async()=>data}
}
new Function('module','fetch',src)(mod,observe)
;(async()=>{for(let i=0;i<2;i++){
 const t=Date.now()
 const rows=await mod.exports.getStreams(253376,'tv',1,1)
 console.log('Elapsed',Date.now()-t,'ms. Links',rows.length)
}})()
