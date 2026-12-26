// SPDX-License-Identifier: GPL-3.0-only
// BoxyTV 2.4.0. Adapted 2026-12-26 from AlanAAL/BoxTV and Nuvio Team ShowBox.
// Changes: standalone private login, scoped redirects, app metadata and extra version parsing.
var mapping = 'https://id-mapping-api-showbox-proxy.hf.space/api/media/'
var agent = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36'

// The endpoint must restrict access to the owner's network and disable shared caching.
async function privateLogin() {
  var endpoint = 'https://raw.githubusercontent.com/AlanAAL/BoxTV/refs/heads/main/cookie.txt'
  try {
    var r = await fetch(endpoint, {method:'GET', credentials:'omit', redirect:'manual',
      cache:'no-store', headers:{Accept:'text/plain','Cache-Control':'no-store'}})
    if (!r.ok || r.redirected || (r.url && r.url!==endpoint)) throw new Error()
    var body = (await r.text()).replace(/^\uFEFF/,'')
    if (!body || body.length>65536 || /^\s*</.test(body)) throw new Error()
    // A single bare value is the owner's FebBox ui token.
    var raw = body.trim()
    if (/^[A-Za-z0-9._~+\/%-]{16,8192}={0,2}$/.test(raw)) {
      return {host:'https://www.febbox.com',value:raw}
    }
    var rows = body.split(/\r?\n/)
    for (var i=0; i<rows.length; i++) {
      var row = rows[i].replace(/^#HttpOnly_/,'').split('\t')
      if (row.length!==7 || row[5]!=='ui') continue
      var domain = row[0].toLowerCase().replace(/^\./,'')
      if (!/^(www\.)?feb(box|cloud)\.com$/.test(domain)) continue
      if (domain.indexOf('www.')!==0 && row[1]!=='TRUE') continue
      if (!['/','/console','/console/','/console/video_quality_list'].includes(row[2])) continue
      if (!/^\d+$/.test(row[4]) || (+row[4] && +row[4]<=Date.now()/1000)) continue
      if (!/^[\x21-\x7e]+$/.test(row[6]) || /[;",\\]/.test(row[6]) || row[6]==='PLACEHOLDER') continue
      return {host:'https://www.'+domain.replace(/^www\./,''),value:row[6]}
    }
    console.warn('BoxyTV: expected a raw FebBox token or a Netscape ui entry')
  } catch (_) { console.warn('BoxyTV: private cookie file unavailable') }
  return null
}

function candidates(data) {
  var rows = []
  var tags = String(data.html || (data.data && data.data.html) || '').match(/<[^>]*\bdata-url\s*=[^>]*>/gi) || []
  tags.forEach(function(tag) {
    var url = tag.match(/\bdata-url\s*=\s*(["'])(.*?)\1/i)
    var quality = tag.match(/\bdata-quality\s*=\s*(["'])(.*?)\1/i)
    if (url) rows.push({url:url[2].replace(/&amp;/g,'&'), quality:quality && quality[2]})
  })
  var sources = data.sources || (data.data && data.data.sources)
  if (Array.isArray(sources)) sources.forEach(function(s) {
    if (s) rows.push({url:s.file || s.url, quality:s.quality || s.label})
  })
  return rows
}

function getQualityEmoji(_0x2e4b3c){switch(_0x2e4b3c){case "Original":return'✨';case'4K':return'🌟';case "1440p":return'⚡';case "1080p":return'🔥';case "720p":return'💎';case'480p':return "🗜️";default:return'📼';
}}
function getSubheadingQualityLabel(_0xc5b276,_0x4a266c){if(_0xc5b276==="Original"&&_0x4a266c){const _0x22e515=_0x4a266c['match'](/(\d{3,4})[pP]/);
if(_0x22e515)return'✨ '+_0x22e515[0x1]+'p';
return'✨ Original';
}const _0x84cace=getQualityEmoji(_0xc5b276);
return _0x84cace+' '+_0xc5b276;
}
function getFileContainerFormat(_0x4e9021){if(!_0x4e9021)return "📦 MKV";
const _0x1e0105=_0x4e9021['toUpperCase']();
if(_0x1e0105['includes'](".MP4")||_0x1e0105["includes"]("MP4"))return "📦 MP4";
if(_0x1e0105['includes']('.AVI')||_0x1e0105["includes"]("AVI"))return'📦 AVI';
if(_0x1e0105["includes"](".TS")||_0x1e0105['includes']("M2TS"))return "📦 TS";
return "📦 MKV";
}
function parseFilenameMetadata(_0x169c64){if(!_0x169c64)return{'line3':'🎞️ H.264 | 📺 SDR | 🎧 Stereo','source':"📥 WEB-DL"};
const _0x2fa54d=_0x169c64["toUpperCase"]();
let _0xc8ef74='';
if(_0x2fa54d['includes']("HEVC")||_0x2fa54d["includes"]("H265")||_0x2fa54d["includes"]("H.265")||_0x2fa54d["includes"]('X265'))_0xc8ef74="🎞️ HEVC";else{if(_0x2fa54d["includes"]('AVC')||_0x2fa54d['includes']('H264')||_0x2fa54d['includes']('H.264')||_0x2fa54d['includes']("X264"))_0xc8ef74='🎞️ H.264';else _0x2fa54d["includes"]('AV1')&&(_0xc8ef74="🎞️ AV1");
}let _0x3a214d='';
if(_0x2fa54d['includes']('DV')||_0x2fa54d['includes']("DOLBY VISION")||_0x2fa54d["includes"]('DOLBYVISION'))_0x3a214d="🌈 DV";else{if(_0x2fa54d["includes"]("HDR10+"))_0x3a214d="✨ HDR10+";else{if(_0x2fa54d["includes"]("HDR10"))_0x3a214d='✨ HDR10';else{if(_0x2fa54d['includes']("HDR"))_0x3a214d="✨ HDR";else _0x2fa54d['includes']("SDR")&&(_0x3a214d="📺 SDR");
}}}let _0x124e61='';
if(_0x2fa54d['includes']('ATMOS'))_0x124e61="🔊 Atmos";else{if(_0x2fa54d["includes"]("DDP5.1")||_0x2fa54d["includes"]('DD+5.1')||_0x2fa54d['includes']('EAC3 5.1'))_0x124e61='🎧 DDP 5.1';else{if(_0x2fa54d["includes"]("DDP7.1")||_0x2fa54d['includes']("DD+7.1")||_0x2fa54d["includes"]('EAC3 7.1'))_0x124e61='🎧 DDP 7.1';else{if(_0x2fa54d['includes']('DD5.1')||_0x2fa54d['includes']("AC3 5.1")||_0x2fa54d["includes"]('5.1'))_0x124e61="🎧 DD 5.1";else{if(_0x2fa54d["includes"]('AAC'))_0x124e61='🎧 AAC';else _0x2fa54d["includes"]("DTS")&&(_0x124e61="🎧 DTS");
}}}}const _0x36ab00=[_0xc8ef74,_0x3a214d,_0x124e61]['filter'](Boolean),_0x6a1bec=_0x36ab00['length']>0x0?_0x36ab00["join"](' | '):"🎞️ H.264 | 📺 SDR | 🎧 Stereo";
let _0x330116='📥 WEB-DL';
if(_0x2fa54d['includes']('BLURAY')||_0x2fa54d["includes"]('BLU-RAY')||_0x2fa54d["includes"]('BDREMUX'))_0x330116='💿 BluRay';else{if(_0x2fa54d["includes"]("WEBRIP")||_0x2fa54d["includes"]('WEB-RIP'))_0x330116="🌐 WEB-Rip";else{if(_0x2fa54d['includes']('TELESYNC')||_0x2fa54d['includes']('TS')||_0x2fa54d['includes']("CAM"))_0x330116='📺 TELESYNC';else{if(_0x2fa54d["includes"]("HDTV"))_0x330116="📺 HDTV";else(_0x2fa54d["includes"]("WEBDL")||_0x2fa54d['includes']('WEB-DL'))&&(_0x330116="📥 WEB-DL");
}}}return{'line3':_0x6a1bec,'source':_0x330116};
}
function getQualityFromName(_0x2d088c){if(!_0x2d088c)return'Unknown';
const _0x7bee4=_0x2d088c["toUpperCase"]();
if(_0x7bee4==="ORG"||_0x7bee4==='ORIGINAL')return "Original";
if(_0x7bee4==='4K'||_0x7bee4==="2160P")return'4K';
if(_0x7bee4==='1440P'||_0x7bee4==='2K')return "1440p";
if(_0x7bee4==="1080P"||_0x7bee4==="FHD")return "1080p";
if(_0x7bee4==='720P'||_0x7bee4==='HD')return'720p';
if(_0x7bee4==="480P"||_0x7bee4==='SD')return "480p";
if(_0x7bee4==='360P')return "360p";
if(_0x7bee4==='240P')return'240p';
const _0x342995=_0x2d088c["match"](/(\d{3,4})[pP]?/);
if(_0x342995){const _0x592d82=parseInt(_0x342995[0x1]);
if(_0x592d82>=0x870)return'4K';
if(_0x592d82>=0x5a0)return'1440p';
if(_0x592d82>=0x438)return "1080p";
if(_0x592d82>=0x2d0)return "720p";
if(_0x592d82>=0x1e0)return "480p";
if(_0x592d82>=0x168)return "360p";
return'240p';
}return'Unknown';
}
function formatFileSize(_0x4a4f7b){if(!_0x4a4f7b)return'Unknown Size';
if(typeof _0x4a4f7b==="string"&&(_0x4a4f7b['includes']('GB')||_0x4a4f7b['includes']('MB')||_0x4a4f7b["includes"]('KB')))return _0x4a4f7b;
if(typeof _0x4a4f7b==="number"){const _0x25425b=_0x4a4f7b/(0x400*0x400*0x400);
if(_0x25425b>=0x1)return _0x25425b['toFixed'](0x2)+" GB";
const _0x429eca=_0x4a4f7b/(0x400*0x400);
return _0x429eca["toFixed"](0x2)+' MB';
}return _0x4a4f7b;
}
async function extractFebBoxShare(_0x521d70,_0x393e98,_0x56a732,_0x4411af,_0x4a1c83,_0x317524,_0x4e45a6,fetch,host){const _0x2823e2=[];try{const _0x214951=_0x393e98==='tv'?0x2:0x1,_0x18780d="https://www.febbox.com/mbp/to_share_page?box_type="+_0x214951+"&mid="+_0x521d70+'&json=1',_0x5f0859=await fetch(_0x18780d)["then"](_0x5679e8=>_0x5679e8["json"]());
if(!_0x5f0859||_0x5f0859["code"]!==0x1||!_0x5f0859["data"])return[];
const _0x16f024=_0x5f0859['data']["share_link"]||_0x5f0859["data"]["shareLink"];
if(!_0x16f024)return[];
const _0x3d60d7=_0x16f024.split(/[?#]/)[0].replace(/\/$/,"")["split"]('/')["pop"](),_0x110653='https://www.febbox.com/file/file_share_list?share_key='+_0x3d60d7,_0xbe1eb1=await fetch(_0x110653,{'headers':{'Accept-Language':'en'}})["then"](_0x37fb83=>_0x37fb83["json"]());
if(!_0xbe1eb1||_0xbe1eb1["code"]!==0x1||!_0xbe1eb1['data']||!_0xbe1eb1["data"]["file_list"])return[];
let _0x25468f=[];
if(_0x393e98==="movie")_0x25468f=_0xbe1eb1['data']["file_list"];else{const _0x51aab6="season "+_0x56a732,_0x5d66a0=_0xbe1eb1["data"]["file_list"]["find"](_0x1b3fa1=>_0x1b3fa1["file_name"]&&_0x1b3fa1["file_name"]["toLowerCase"]()===_0x51aab6);
if(!_0x5d66a0)return[];
const _0x1964de='https://www.febbox.com/file/file_share_list?share_key='+_0x3d60d7+"&parent_id="+_0x5d66a0["fid"]+'&page=1',_0x2209f6=await fetch(_0x1964de,{'headers':{'Accept-Language':'en'}})['then'](_0x131ab6=>_0x131ab6['json']());
if(!_0x2209f6||_0x2209f6['code']!==0x1||!_0x2209f6['data']||!_0x2209f6["data"]['file_list'])return[];
const _0x17fbb4=String(_0x56a732)["padStart"](0x2,'0'),_0x24a838=String(_0x4411af)['padStart'](0x2,'0');_0x25468f=_0x2209f6["data"]['file_list']["filter"](_0x37db69=>_0x37db69['file_name']&&(_0x37db69["file_name"]['toLowerCase']()['includes']('s'+_0x17fbb4+'e'+_0x24a838)||_0x37db69['file_name']["toLowerCase"]()["includes"]('s'+_0x56a732+'e'+_0x4411af)));
}const _0x71004e={'Accept':"*/*",'Accept-Language':'en-US,en;q=0.8','Connection':'keep-alive','Range':'bytes=0-','Referer':host+'/','User-Agent':'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'},_0x57ee1a=_0x4a1c83["startsWith"]("ui=")?_0x4a1c83:"ui="+_0x4a1c83;
for(const _0x29259e of _0x25468f){const _0xef87aa='https://www.febbox.com/console/video_quality_list?fid='+_0x29259e["fid"]+'&share_key='+_0x3d60d7,_0x5a5936=await qualityRequest(_0xef87aa,_0x57ee1a,host)['then'](_0x380830=>_0x380830["json"]())['catch'](()=>null);

if (!_0x5a5936) continue;
if (!_0x5a5936.html && _0x5a5936.data) _0x5a5936.html = _0x5a5936.data.html;
const extra = candidates(_0x5a5936);
const oldCount = _0x2823e2.length;
if (_0x5a5936.html && cheerio) { try {

const _0x836de1=cheerio['load'](_0x5a5936['html']);_0x836de1("div.file_quality")["each"]((_0x233c3e,_0x4f2e55)=>{const _0x5e71ad=_0x836de1(_0x4f2e55),_0x548b96=_0x5e71ad['attr']('data-url'),_0x187d55=_0x5e71ad["attr"]('data-quality'),_0x164e25=_0x5e71ad["find"](".size")["text"]()['trim']();
if(_0x548b96){const _0x371112=getQualityFromName(_0x187d55),_0x1882b6=getSubheadingQualityLabel(_0x371112,_0x29259e['file_name']||_0x548b96),_0x3ca865=formatFileSize(_0x164e25||_0x29259e["file_size"]),_0x1b6e60=getFileContainerFormat(_0x29259e["file_name"]||_0x548b96),_0x219d04=parseFilenameMetadata(_0x29259e['file_name']||_0x548b96),_0x10f83d="ShowBox | "+_0x371112+' | Cookie '+_0x317524,_0x99e4e=_0x393e98==='tv'?"🎬 "+(_0x4e45a6['title']||'Unknown')+" - ("+(_0x4e45a6["year"]||'')+') | S'+String(_0x56a732)['padStart'](0x2,'0')+' E'+String(_0x4411af)["padStart"](0x2,'0'):'🍿 '+(_0x4e45a6['title']||'Unknown')+' - ('+(_0x4e45a6['year']||'')+')',_0x38737d=_0x1882b6+' | 💾 '+_0x3ca865+' | '+_0x1b6e60,_0x46a170=_0x219d04['line3'],_0x1e40d5=_0x219d04["source"]+" | 🍪 Cookie #"+_0x317524,_0x1cd513=_0x99e4e+'\x0a'+_0x38737d+'\x0a'+_0x46a170+'\x0a'+_0x1e40d5;_0x2823e2['push']({'name':_0x10f83d,'title':_0x1cd513,'size':_0x1cd513,'description':_0x1cd513,'url':_0x548b96,'quality':'','language':'','headers':_0x71004e});
}});

}
catch (_) {} }
for (const item of extra) {
  if (!item.url || _0x2823e2.slice(oldCount).some(row=>row.url===item.url)) continue;
  const title = _0x29259e.file_name || _0x4e45a6.title;
  const quality = getQualityFromName(item.quality || 'Original');
  _0x2823e2.push({name:'ShowBox | '+quality, title:title, description:title, size:_0x29259e.file_size,
    quality:quality, url:item.url, headers:_0x71004e});
}
}}catch(_0x5a5b82){console.error('BoxyTV: share extraction failed');
}return _0x2823e2;
}
function processShowBoxResponse(_0x4420f9,_0x59b34e,_0xe8c7ce,_0x439155,_0x26d574,_0xd2aed0){const _0x5f00bc=[];try{if(!_0x4420f9||!_0x4420f9['success']||!_0x4420f9['versions']||!Array['isArray'](_0x4420f9["versions"]))return _0x5f00bc;_0x4420f9["versions"]["forEach"](function(_0x1721b3,_0x3979ff){const _0x5cb4d0=_0x1721b3['size']||'Unknown';_0x1721b3["links"]&&Array["isArray"](_0x1721b3['links'])&&_0x1721b3["links"]['forEach'](function(_0x3088fc){if(!_0x3088fc['url'])return;
const _0x515fce=getQualityFromName(_0x3088fc['quality']||'Unknown'),_0x5d3476=getSubheadingQualityLabel(_0x515fce,_0x3088fc["url"]),_0x469b0d=_0x3088fc['size']||_0x5cb4d0,_0x599972=formatFileSize(_0x469b0d),_0x4690d3=getFileContainerFormat(_0x3088fc['url']),_0x4f5954=parseFilenameMetadata(_0x3088fc["url"]);
let _0x3796e4='ShowBox';_0x4420f9['versions']['length']>0x1&&(_0x3796e4+=' V'+(_0x3979ff+0x1));
const _0x39bf52=_0x3796e4+' | '+_0x515fce+" | Cookie "+_0xd2aed0,_0x2234b6=_0xe8c7ce==='tv'?"🎬 "+(_0x59b34e['title']||"Unknown")+' - ('+(_0x59b34e["year"]||'')+") | S"+String(_0x439155)["padStart"](0x2,'0')+' E'+String(_0x26d574)['padStart'](0x2,'0'):"🍿 "+(_0x59b34e["title"]||"Unknown")+" - ("+(_0x59b34e['year']||'')+')',_0x37d967=_0x5d3476+" | 💾 "+_0x599972+' | '+_0x4690d3,_0x42a0f8=_0x4f5954['line3'],_0x7f1f13=_0x4f5954['source']+' | 🍪 Cookie #'+_0xd2aed0,_0xdd5659=_0x2234b6+'\x0a'+_0x37d967+'\x0a'+_0x42a0f8+'\x0a'+_0x7f1f13;_0x5f00bc['push']({'name':_0x39bf52,'title':_0xdd5659,'size':_0xdd5659,'description':_0xdd5659,'url':_0x3088fc['url'],'quality':'','language':''});
});
});
}catch(_0x3ef880){console.error('BoxyTV: version parsing failed');
}return _0x5f00bc;
}
var cheerio
try { cheerio = require('cheerio-without-node-native') } catch (_) {}

// Public lookups follow ordinary redirects. Only the issuing site may receive ui.
async function qualityRequest(url,cookie,host) {
  var origin=host; url=url.replace('https://www.febbox.com/',host+'/')
  for (var n=0;n<4;n++) {
    if (url.indexOf(origin+'/console/video_quality_list?')!==0) throw new Error('Unexpected quality host')
    var response=await fetch(url,{headers:{Cookie:cookie},redirect:'manual'})
    if (response.ok) return response
    if ([301,302,303,307,308].indexOf(response.status)<0) break
    var next=response.headers && response.headers.get && response.headers.get('location')
    if (!next) break
    url=next.charAt(0)==='/' ? origin+next : next
  }
  throw new Error('Quality unavailable')
}

async function metadata(id,type) {
  if (typeof TMDB_API_KEY==='undefined' || !TMDB_API_KEY) return {}
  try {
    var res=await fetch('https://api.themoviedb.org/3/'+type+'/'+id+'?api_key='+encodeURIComponent(TMDB_API_KEY),{redirect:'manual'})
    if (res.ok) return (await res.json()) || {}
  } catch (_) {}
  return {}
}

async function getStreams(id,type,season,episode) {
  id=String(id).replace(/^tmdb:/i,'')
  type=String(type || 'movie').toLowerCase()
  if (type==='series' || type==='tvshow') type='tv'
  if (!/^\d+$/.test(id) || !/^(movie|tv)$/.test(type)) return []
  var tv=type==='tv'
  if (tv && (!/^\d+$/.test(season) || !/^\d+$/.test(episode) || !Number(episode))) return []
  if (tv) { season=Number(season); episode=Number(episode) }
  var path=type+'/'+id+(tv?'/'+season+'/'+episode:'')
  var result=[]
  try {
    var requests=await Promise.all([
      fetch(mapping+path,{headers:{'User-Agent':agent,Accept:'application/json','Accept-Language':'en-US,en;q=0.9'}}).then(r=>r.json()),
      privateLogin(), metadata(id,type)
    ])
    var info=requests[0] || {}, login=requests[1], details=requests[2]
    var nested=info.data || {}
    var meta={title:details.title || details.name || info.title || nested.title || nested.name || 'TMDB '+id,
      year:String(details.release_date || details.first_air_date || info.year || nested.year || '').slice(0,4)}
    for (var group of [info,nested]) {
      if (!Array.isArray(group.versions)) continue
      var versions=group.versions.filter(Boolean).map(v=>({
        size:v.size, links:(Array.isArray(v.links)?v.links:[]).map(link=>typeof link==='string'?{url:link}:link).filter(link=>link && typeof link.url==='string')
      }))
      var rows=processShowBoxResponse({success:true,versions:versions},meta,type,season,episode,1)
      result=result.concat(rows)
    }
    var mid=info.mid || info.id || nested.mid || nested.id
    if (login && /^\d+$/.test(mid)) {
      var host=login.host
      var fetchHost=async function(url,options) {
        return fetch(url.replace('https://www.febbox.com/',host+'/'),options)
      }
      var files=await extractFebBoxShare(mid,type,season,episode,login.value,1,meta,fetchHost,host)
      result=result.concat(files)
    }
  } catch (_) { console.error('BoxyTV: source lookup incomplete') }
  var seen=new Set()
  return result.filter(function(row) {
    if (!row || typeof row.url!=='string') return false
    row.url=row.url.replace(/^\/\//,'https://')
    if (!/^https:\/\/[a-z0-9.-]+(?::443)?\/[^\s]*$/i.test(row.url) || seen.has(row.url)) return false
    if (/\/(?:share|login|watch|embed)(?:\/|[?#]|$)|\.html?(?:[?#]|$)/i.test(row.url.split('?')[0])) return false
    seen.add(row.url)
    return true
  })
}
module.exports={getStreams:getStreams}



