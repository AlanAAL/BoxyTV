const assert=require('node:assert/strict')
const mod={}
const src=require('fs').readFileSync('boxytv.js','utf8')
async function fetchMock(url,opts) {
  assert(!url.includes('mapping'))
  assert(!opts.headers.Cookie)
  if(url.includes('febbox.com'))return {ok:false,redirected:true}
  if(url.includes('cdn.test')) return {ok:true,text:async()=> '#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=3100000,RESOLUTION=1280x720\n../low.m3u8?sig=a&b=c\n#EXT-X-STREAM-INF:BANDWIDTH=6100000,RESOLUTION=1920x1080\n/high.m3u8'}
  const file=fid=>({fid,file_name:'The.Girlfriend.S01E01.WEB-DL.mkv'})
  const link=n=>'https://cdn.test/'+n+'.mp4'
  const parent=new URL(url).searchParams.get('parent_id')
  const data=url.includes('to_share_page')?{data:{link:'/share/example'}}:
    url.includes('file_share_list')?{data:{file_list:parent?[file(parent)]:[file(1),{fid:2,is_dir:1,file_name:'Season 1'},{fid:3,is_dir:1,file_name:'S01 4K'}]}}:
    url.includes('fid=1')?{sources:[{file:link(1),size:1000000000}],data:{sources:[{url:link(2),size:2000000000}]}}:
    url.includes('fid=2')?{streams:[link(3)],qualities:[link(4)],hls_url:'https://cdn.test/live/master.m3u8'}:
    {external_sources:[link(5)],data:{externalSources:[link(6),link(5)]}}
  return {ok:true,json:async()=>data}
}
new Function('module','fetch','URL','setTimeout',src.replace("var FEBBOX_UI = ''","var FEBBOX_UI = 'fixture'"))(mod,fetchMock,undefined,undefined)
mod.exports.getStreams(253376,'tv',1,1).then(rows=>{
 assert.equal(new Set(rows.map(r=>r.url)).size,9)
 assert.equal(rows.length,9)
 assert(rows.find(r=>r.url.endsWith('low.m3u8?sig=a&b=c')).title.includes('3.1 Mbps'))
 assert(rows.find(r=>r.url.endsWith('1.mp4')).title.includes('2.6 Mbps'))
 assert(rows.find(r=>r.url.endsWith('2.mp4')).title.includes('5.1 Mbps'))
 console.log('Passed: six direct, one master, two variants')
})
