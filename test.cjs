const assert=require('node:assert/strict')
const code=require('fs').readFileSync('boxytv.js','utf8')
const mod={}
let slow=false, calls=[]
async function mock(url,opts){
  calls.push(url)
  assert.notEqual(opts.method,'HEAD')
  if(url.includes('cdn.test')){
    assert(!opts.headers.Cookie)
    if(slow) return new Promise(()=>{})
    return {ok:true,text:async()=> '#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=4000000,AVERAGE-BANDWIDTH=3200000,RESOLUTION=1280x720,CODECS="avc1.42,mp4a.40"\nlow/index.m3u8\n#EXT-X-STREAM-INF:BANDWIDTH=6500000,RESOLUTION=1920x1080\n/high.m3u8'}
  }
  let data=url.includes('/api/media/')?{mid:55,title:'Example'}:
    url.includes('to_share_page')?{data:{link:'/share/test'}}:
    url.includes('file_share_list')?{data:{total:2,file_list:[{fid:url.endsWith('page=1')?1:2,file_name:url.endsWith('page=1')?'Example.S01E02.mp4':'Example.S01E01.2160p.WEB-DL.mkv',duration:3600,file_size:4294967296}]}}:
    {html:'<div data-url="https://cdn.test/orig.mkv" data-quality="ORG"></div><div data-url="https://cdn.test/med.mp4" data-quality="480p">900 MB</div>',data:{sources:[{file:'https://cdn.test/med.mp4',quality:'480p'}],hls_url:'https://cdn.test/master.m3u8'}}
  return {ok:true,json:async()=>data}
}
new Function('module','fetch',code.replace("var FEBCLOUD_UI = ''","var FEBCLOUD_UI = 'fixture'"))(mod,mock)
;(async()=>{
 const run=()=>mod.exports.getStreams(1,'tv',1,1)
 let rows=await run()
 console.log(rows.map(x=>x.title))
 assert.equal(rows.length,5)
 assert.equal(rows[0].size,'4.00 GB')
 assert.equal(rows[1].size,'900 MB')
 assert.match(rows[3].title,/720p.*HLS.*3.2 Mbps/)
 assert.equal(rows[3].url,'https://cdn.test/low/index.m3u8')
 assert.match(rows[4].title,/1080p.*6.5 Mbps/)
 assert(!calls.some(x=>x.includes('fid=1')))
 slow=true
 assert.equal((await run()).length,3)
 assert.equal(calls.filter(x=>x.includes('/api/media/')).length,1)
 console.log('Passed')
})()
