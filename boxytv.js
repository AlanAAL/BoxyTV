
var mapping = 'https://id-mapping-api-showbox-proxy.hf.space/api/media/'
var agent = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36'

// Private local copy only. Never publish a populated token.
var FEBBOX_UI = 'eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9.eyJpYXQiOjE3ODYzMDMwMTIsIm5iZiI6MTc4NjMwMzAxMiwiZXhwIjoxODE3NDA3MDMyLCJkYXRhIjp7InVpZCI6MjI4NzUxNywidG9rZW4iOiI3ZmJkMTA4NmNhOTU4YmIyMWY0ODlmZTU2M2EwNGMyMyJ9fQ.u46l0ueg6l6kdO6vcv9IuECUZUOAgWuFrF5lLnRfbeA'
var FEBCLOUD_UI = 'eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9.eyJpYXQiOjE3ODY1NDM3MjgsIm5iZiI6MTc4NjU0MzcyOCwiZXhwIjoxODE3NjQ3NzQ4LCJkYXRhIjp7InVpZCI6MjI4MjA3NSwidG9rZW4iOiJjNjg5ZGY3MTQzOTkyZWIwZmY4MjUwMTFlNDU4YWVjMCJ9fQ.RPEaP92Cx5fxw7xmUAPbsUc-kf09EP2YMya0x1HoitM'


async function read(url,headers,deadline,validate) {
  var label=url.indexOf(mapping)===0?'mapping':url.split('?')[0].split('/').pop()
  for(var attempt=0;attempt<2;attempt++){
    var start=Date.now(), remaining=deadline-start, timer, permanent=false
    if(remaining<=0) throw new Error('Lookup deadline')
    var ctrl=typeof AbortController==='function'?new AbortController():null
    try {
      var opts={headers:headers || {},redirect:'error'}
      if(ctrl) opts.signal=ctrl.signal
      var request=fetch(url,opts).then(function(r){
        if(!r.ok || r.redirected){
          permanent=r.redirected || (r.status>=400 && r.status<500 && r.status!==408)
          throw new Error('Rejected')
        }
        return r.json()
      })
      var data=typeof setTimeout==='function'?await Promise.race([request,new Promise(function(_,reject){
        timer=setTimeout(function(){
          reject(new Error('timeout'))
          if(ctrl) ctrl.abort()
        },Math.min(remaining,attempt?4000:20000))
      })]):await request
      if(!data || (validate && !validate(data))) throw new Error('Empty response')
      if(Date.now()-start>1000) console.warn('BoxyTV: '+label+' took '+(Date.now()-start)+'ms')
      return data
    } catch(err) {
      console.warn('BoxyTV: '+label+' failed after '+(Date.now()-start)+'ms')
      if(permanent || attempt || typeof setTimeout!=='function') throw err
      await new Promise(function(resolve){setTimeout(resolve,150)})
    } finally {
      if(typeof clearTimeout==='function') clearTimeout(timer)
    }
  }
}

function streamRows(data) {
  var rows = new Map()
  function merge(s) {
    if (!s || typeof s.url !== 'string') return
    var url = s.url.trim().replace(/&amp;/g,'&').replace(/^\/\//,'https://')
    if (!/^https:\/\/[a-z0-9.-]+(?::\d+)?\/[^\s]*$/i.test(url)) return
    if (/\/(?:login|share|watch|embed|page)(?:\/|$)|\.(html?|php|jpg|srt|vtt)$/i.test(url.split(/[?#]/)[0])) return
    var row = rows.get(url) || {url:url}
    Object.keys(s).forEach(function(k) {
      if (k!=='url' && s[k]!=null && s[k]!=='' && typeof s[k]!=='object') row[k]=s[k]
    })
    rows.set(url,row)
  }
  var html = [data.html,data.data && data.data.html].filter(Boolean).join(' ')
  // Limit each extraction to the HTML belonging to one quality.
  var chunks = html.split(/(?=<[a-z][^>]*\bdata-(?:url|hls|src)\s*=)/i)
  chunks.forEach(function(chunk) {
    var tag = chunk.split('>')[0]
    function attr(key) {
      var m=tag.match(new RegExp('\\bdata-'+key+'\\s*=\\s*([\\x22\\x27])(.*?)\\1','i'))
      return m && m[2]
    }
    if(attr('hls')) merge({url:attr('hls'),format:'HLS'})
    if (!attr('url') && !attr('src')) return
    var size = chunk.match(/class\s*=\s*["'][^"']*\bsize\b[^"']*["'][^>]*>([\s\S]*?)<\//i)
    var text = chunk.replace(/<[^>]*>/g,' ').replace(/&nbsp;/gi,' ')
    var bytes = (size ? size[1].replace(/<[^>]*>/g,' ').replace(/&nbsp;/gi,' ') : text).match(/\d+(?:[.,]\d+)?\s*[KMGT]i?B\b/i)
    var res = text.match(/\b(?:2160|1440|1080|720|576|480|360|240)p\b/i)
    merge({url:attr('url') || attr('src'),duration:attr('duration'),quality:attr('quality') || attr('label'),height:attr('height') || (res && res[0]),
      size:attr('size') || attr('file-size') || (bytes && bytes[0]), codec:attr('codec'),audio:attr('audio'),
      format:attr('format'),filename:attr('filename'),bitrate:attr('bitrate'),source:attr('source')})
  })
  ;[data.sources,data.data && data.data.sources,data.hls,data.data && data.data.hls,data.playlist,data.data && data.data.playlist].forEach(function(list,index) {
    if (!list) return
    if (!Array.isArray(list)) list=typeof list==="object" && !list.url && !list.file ? Object.keys(list).map(function(k){return typeof list[k]==="string"?{url:list[k],quality:k}:list[k]}) : [list]
    if (!Array.isArray(list)) return
    list.forEach(function(s) {
      if (!s) return
      if (typeof s==='string') return merge({url:s,format:index===2 || index===3?"HLS":""})
      if(s.hls) merge({url:s.hls,format:"HLS"})
      merge({url:s.url || s.file || s.src || s.play_url || s.stream_url,quality:s.quality || s.label,height:s.height || s.resolution,
        filename:s.file_name || s.filename,size:s.file_size_bytes || s.size_bytes || s.filesize || s.size || s.file_size,
        codec:s.video_codec || s.codec,audio:s.audio_codec || s.audio,source:s.release_source || s.source,
        duration:s.duration_seconds || s.duration,format:index===2 || index===3?"HLS":s.container || s.format || s.type,bitrate:s.bitrate_bps || s.bitrate || s.bandwidth || (s.bitrate_kbps*1000),language:s.language})
    })
  })
  html.replace(/(?:file|src|hls)\s*[:=]\s*["'](https:\/\/[^"']+\.m3u8(?:\?[^"']*)?)["']/gi,function(_,url){
    merge({url:url,format:'HLS'})
  })
  return Array.from(rows.values())
}

function renditionSize(value) {
  var text = String(value || '').trim()
  var label = text.match(/^(\d+(?:[.,]\d+)?)\s*([KMGT]i?B)$/i)
  if (label) return label[1].replace(',','.')+' '+label[2].toUpperCase()
  if (!/^\d+$/.test(text) || +text<=0) return ''
  var n=+text, unit=0
  while (n>=1024 && unit<4) {n/=1024; unit++}
  return n.toFixed(unit?2:0)+' '+['B','KB','MB','GB','TB'][unit]
}

function playlistUrl(line,base) {
  if(typeof URL==='function') return new URL(line,base).href
  if(/^https:\/\//i.test(line)) return line
  if(/^\/\//.test(line)) return 'https:'+line
  if(/^[a-z]+:/i.test(line)) return ''
  var root=base.match(/^https:\/\/[^/]+/i)[0]
  var path=base.slice(root.length).split(/[?#]/)[0]
  if(line[0]==='?') return root+path+line
  var full=line[0]==='/'?line:path.slice(0,path.lastIndexOf('/')+1)+line
  var parts=[], bare=full.split(/[?#]/)[0]
  bare.split('/').forEach(function(p){
    if(p==='..') parts.pop()
    else if(p && p!=='.') parts.push(p)
  })
  return root+'/'+parts.join('/')+full.slice(bare.length)
}

function isHls(s) {
  return /\.m3u8(?:[?#]|$)/i.test(s.url) || /hls|mpegurl|m3u8/i.test(s.format || s.quality || '')
}

async function variants(s,headers) {
  if (!isHls(s)) return []
  var timer, ctrl=typeof AbortController==='function' && new AbortController()
  async function parse() {
    var opts={headers:headers}
    if(ctrl) opts.signal=ctrl.signal
    var res=await fetch(s.url,opts)
    if(!res.ok) return []
    var lines=(await res.text()).trim().split(/\r?\n/)
    if(lines[0].trim()!=='#EXTM3U') return []
    var out=[], attrs
    lines.forEach(function(line){
      line=line.trim()
      if(line.indexOf('#EXT-X-STREAM-INF:')===0){
        attrs={}
        line.slice(18).replace(/([\w-]+)=("[^"]*"|[^,]*)/g,function(_,k,v){attrs[k]=v.replace(/"/g,'')})
      } else if(attrs && line && line[0]!=='#'){
        var a=attrs
        attrs=null
        try {
          var url=/^https:\/\//i.test(line)?line:playlistUrl(line,res.url || s.url)
          if(!/^https:\/\/[a-z0-9.-]+(?::\d+)?\//i.test(url)) return
          out.push({url:url,format:'HLS',height:a.RESOLUTION,codec:a.CODECS,
            audio:/mp4a/i.test(a.CODECS || '')?'AAC':'',bitrate:a['AVERAGE-BANDWIDTH'] || a.BANDWIDTH,
            duration:s.duration,language:s.language})
        } catch (_) {}
      }
    })
    try { boxMedia(lines,s,out,res.url || s.url) } catch (_) {} return out
  }
  try {
    if(typeof setTimeout!=='function') return await parse()
    return await Promise.race([parse(),new Promise(function(resolve){
      timer=setTimeout(function(){resolve([]);if(ctrl) ctrl.abort()},900)
    })])
  } catch (_) {return []}
  finally {if(typeof clearTimeout==='function') clearTimeout(timer)}
}

function sizeBytes(value) {
  var m=String(value || '').match(/^([\d.,]+)\s*([KMGT]?)i?B?$/i)
  return m?Number(m[1].replace(',','.'))*Math.pow(1024,' KMGT'.indexOf(m[2].toUpperCase())):0
}

function streamCard(s,f,info,tv,season,episode) {
  var meta=info.data || info
  var parent=String(f.file_name || '')
  var label=String(s.quality || '').trim()
  var original=/^(org|orig|original|source|raw)$/i.test(label)
  var filename=s.filename || s.url.split(/[?#]/)[0].split('/').pop() || ''
  try {filename=decodeURIComponent(filename)} catch (_) {}
  var own=filename+(original?' '+parent:'')
  function find(text,re) {var m=String(text || '').match(re);return m?m[0]:''}
  var h=String(s.height || '').replace(/^\d+x/i,'')
  var q=find(h+' '+label+' '+own,/\b(?:4320|2160|1440|1080|720|576|540|480|360|240)p?\b/i)
  if (q) q=parseInt(q,10)+'p'
  else q=({UHD:'2160p','4K':'2160p',FHD:'1080p',HD:'720p',SD:'480p'})[label.toUpperCase()] || (original?'Original':label)
  var size=renditionSize(s.size) || (original?renditionSize(f.file_size_bytes || f.file_size):'')
  var format=find(s.format || '',/\b(?:mp4|mkv|webm|m4v|mov|avi|m3u8|mpd|ts)\b/i) ||
    find(filename,/\.(?:mp4|mkv|webm|m4v|mov|avi|m3u8|mpd|ts)$/i).slice(1)
  if (!format && original) format=find(parent,/\.\w+$/).slice(1)
  if(isHls(s)) {format="HLS"; if(!q) q="Auto"}
  var codec=find((s.codec || '')+' '+own,/(?:x26[45]|h\.?26[45]|HEVC|AVC1?|AV1|VP9|hvc1)/i)
  if(/^(avc1?|x264)$/i.test(codec)) codec="H.264"
  if(/^(hevc|hvc1|x265)$/i.test(codec)) codec="H.265"
  var audio=find((s.audio || '')+' '+own,/Atmos|TrueHD|DTS(?:-HD)?|E-?AC-?3|AC-?3|DDP(?:\d\.\d)?|AAC|Opus/i)
  var source=find((s.source || '')+' '+own+' '+parent,/WEB[ ._-]?DL|WEBRip|Blu[ ._-]?Ray|HDTV|REMUX|DVDRip/i).replace(/web[ ._-]?dl/i,'WEB-DL')
  var rate=String(s.bitrate || '').trim()
  var mb=rate.match(/^([\d.]+)\s*(Mbps|kbps|bps)$/i)
  var bps=mb ? +mb[1]*({mbps:1e6,kbps:1000,bps:1})[mb[2].toLowerCase()] : (/^\d+$/.test(rate) && +rate>=100000 ? +rate : 0)
  var seconds=Number(s.duration || f.duration_seconds || f.duration)
  var bytes=sizeBytes(s.size || (original && (f.file_size_bytes || f.file_size)))
  if(!bps && seconds>0 && bytes>0) bps=8*bytes/seconds
  if(!size && seconds>0 && bps>0) size="~"+renditionSize(Math.round(seconds*bps/8))
  var year=find(meta.year || meta.release_date || meta.first_air_date || parent,/(?:19|20)\d{2}/)
  var name=meta.title || meta.name || parent.replace(/\.[^.]+$/,'').replace(/[._]+/g,' ').split(/\b(?:19\d\d|20\d\d|s\d+e\d+|\d{3,4}p|web[- ]?dl|bluray)\b/i)[0].replace(/[\s(-]+$/,'') || 'Video'
  var ep=tv?' • S'+String(season).padStart(2,'0')+'E'+String(episode).padStart(2,'0'):''
  var facts=[q,format.toUpperCase(),source,codec,audio,bps?'~'+(bps/1e6).toFixed(1)+' Mbps':''].filter(Boolean)
  var lines=['🎬 '+name+(year?' ('+year+')':'')+ep]
  if (facts.length) lines.push('🎞️ '+facts.join(' • '))
  lines.push('📡 Source: FebBox')
  if (size) lines.push('💾 '+size)
  var text=lines.join('\n')
  return {name:'📺 BoxyTV'+(q?' 🧊 '+q:'')+' • FebBox',title:text,description:text,size:size,
    quality:q,language:s.language || '',url:s.url,headers:{'User-Agent':agent,Referer:'https://www.febcloud.com/','Accept':'*/*'}}
}

// Cache only public identifiers. Never cache signed links or sessions.
var lookupCache=new Map()
async function publicLookup(url,headers,deadline) {
  var entry=lookupCache.get(url)
  if(entry && entry.until>Date.now()) return entry.value
  var value=await read(url,headers,deadline,function(v){
    var d=v.data || {}
    return url.indexOf(mapping)===0 ? /^\d+$/.test(v.mid || v.id || d.mid || d.id) :
      /\/share\/[\w-]+/.test(d.share_link || d.link)
  })
  if(value && (value.id || value.mid || (value.data && (value.data.mid || value.data.id || value.data.share_link || value.data.link)))) {
    if(lookupCache.size>=32) lookupCache.delete(lookupCache.keys().next().value)
    var cached = url.indexOf(mapping)===0 ? {id:value.id,mid:value.mid,title:value.title,name:value.name,year:value.year,
      data:value.data && {id:value.data.id,mid:value.data.mid,title:value.data.title,name:value.data.name,year:value.data.year}} :
      {data:{share_link:value.data && (value.data.share_link || value.data.link)}}
    lookupCache.set(url,{value:cached,until:Date.now()+300000})
  }
  return value
}

function episodeMatches(name, season, episode, inFolder) {
  var match = name.match(/(?:^|[^a-z0-9])s(\d+)[ ._-]*e(\d+)|\b(\d+)x(\d+)/i)
  if (match) return +(match[1] || match[3]) === +season && +(match[2] || match[4]) === +episode
  var ep = name.match(/(?:^|[^a-z0-9])(?:episode|ep|e)[ ._-]*(\d+)|^(\d+)\b/i)
  return inFolder && ep && +(ep[1] || ep[2]) === +episode
}

async function getStreams(id, type, season, episode) {
  type = type || 'movie'
  if (!/^\d+$/.test(id) || !/^(movie|tv)$/.test(type)) return []
  var tv = type === 'tv'
  if (tv && (!/^\d+$/.test(season) || !/^[1-9]\d*$/.test(episode))) return []
  var settings=typeof SCRAPER_SETTINGS==='object' && SCRAPER_SETTINGS || {}
  var cloud=String(settings.febcloud_ui || FEBCLOUD_UI).trim()
  var box=String(settings.febbox_ui || FEBBOX_UI).trim()
  var useBox=box && !cloud
  var token=(useBox ? box : cloud).replace(/^ui=/,'')
  if (token && /[;\s,"\\]/.test(token)) return []
  var host = useBox ? 'https://www.febbox.com' : 'https://www.febcloud.com'
  var headers = {'User-Agent':agent, Referer:host+'/', 'Accept-Language':'en'}
  var results = []
  var seen = {}
  var deadline=Date.now()+30000
  var stage = 'ShowBox mapping'
  try {
    var path = type+'/'+id+(tv ? '/'+season+'/'+episode : '')
    var seriesKey=type+'/'+id
    // Previously verified public series mapping. Episode runtime from TVmaze 3303073.
    var info=seriesKey==='tv/253376' ? {mid:23506,title:'The Girlfriend'} :
      await publicLookup(mapping+path,undefined,deadline)
    var mid = info.mid || info.id || (info.data && (info.data.mid || info.data.id))
    if (!/^\d+$/.test(mid)) throw new Error()
    stage = 'share lookup'
    var sharePath='/mbp/to_share_page?box_type='+(tv?2:1)+'&mid='+mid+'&json=1'
    var share
    try {share=await publicLookup(host+sharePath,headers,deadline)}
    catch (err) {
      if(!useBox) throw err
      host='https://www.febcloud.com'
      headers.Referer=host+'/'
      token=''
      share=await publicLookup(host+sharePath,headers,deadline)
    }
    var key = String(share.data && (share.data.share_link || share.data.link)).match(/\/share\/([\w-]+)/)
    if (!key) throw new Error()
    stage = 'file listing'
    async function list(parent) {
      var base=host+'/file/file_share_list?share_key='+key[1]+(parent?'&parent_id='+encodeURIComponent(parent):'')
      var all=[], ids=new Set()
      for(var page=1;;page++){
        var payload
        try {payload=(await read(base+'&page='+page,headers,deadline,function(v){return v.data && Array.isArray(v.data.file_list) && (page>1 || v.data.file_list.length>0)})).data} catch (_) {break}
        if(!payload || !Array.isArray(payload.file_list)) break
        var before=all.length
        payload.file_list.forEach(function(file){
          if(file && file.fid!=null && !ids.has(file.fid)){ids.add(file.fid);all.push(file)}
        })
        if(before===all.length || !(Number(payload.has_more || payload.has_next) ||
          page<Number(payload.total_pages || payload.last_page) || all.length<Number(payload.total))) break
      }
      return all
    }
    var files = await list()
    if (tv) {
      var pattern=new RegExp('(?:^|[ ._-])s(?:eason)?[ ._-]*0*'+Number(season)+'(?:$|[ ._-])','i')
      var folders=files.filter(function(f){return Number(f.is_dir) && pattern.test(f.file_name)})
      var groups=await Promise.all(folders.map(function(f){return list(f.fid)}))
      files=files.filter(function(f){return episodeMatches(String(f.file_name),season,episode,false)})
      groups.forEach(function(group){
        files=files.concat(group.filter(function(f){return episodeMatches(String(f.file_name),season,episode,true)}))
      })
      var fileIds=new Set()
      files=files.filter(function(f){
        if(fileIds.has(f.fid)) return false
        fileIds.add(f.fid)
        return true
      })
    }
    if(seriesKey==='tv/253376') files=files.filter(function(f){
      return !/^my[ ._-]+girlfriend[ ._-]+is[ ._-]+the[ ._-]+man\b/i.test(f.file_name)
    })
    stage = 'video qualities'
    await Promise.all(files.filter(function(f){
      return !Number(f.is_dir) && /\.(mp4|mkv|m4v|mov|webm|avi|ts|m3u8|mpg|mpeg)$/i.test(f.file_name)
    }).map(async function(f) {
      try {
        var requestHeaders={'User-Agent':agent,Referer:host+'/', 'X-Requested-With':'XMLHttpRequest'}
        if(token) requestHeaders.Cookie='ui='+token
        if(!f.duration && !f.duration_seconds) f.duration=Number(f.runtime) || (path==='tv/253376/1/1'?3120:0)
        var data={}
        try {
          data=await read(host+'/console/video_quality_list?fid='+encodeURIComponent(f.fid)+'&share_key='+key[1],requestHeaders,deadline,function(v){return Object.keys(v).length>0})
          if(data.login_required) console.warn('BoxyTV: FebCloud sign-in required for qualities')
        } catch (_) {console.warn('BoxyTV: quality request failed')}
        var sources=streamRows(data)
        function includeExtra(value, hls){
          if(!value) return
          var rows=streamRows(hls?{hls:value}:{sources:value})
          rows.forEach(function(row){
            var prior=sources.find(function(s){return s.url===row.url})
            if(!prior) sources.push(row)
            else Object.keys(row).forEach(function(k){if(!prior[k]) prior[k]=row[k]})
          })
        }
        // Also accept independently supplied HLS manifests for this file.
        ;[f,f.data,data,data.data].forEach(function(item){
          if(!item || typeof item!=='object') return
          ;[item.hls_url,item.m3u8,item.playlist_url,item.hls,item.hls_sources].forEach(function(v){includeExtra(v,true)})
          ;[item.external_sources,item.externalSources,item.sources,item.streams,item.qualities].forEach(function(v){includeExtra(v,false)})
          if(Array.isArray(item)) includeExtra(item,false)
        })
        var children=await Promise.all(sources.map(function(s){return variants(s,headers)}))
        sources.concat.apply(sources,children).forEach(function(s) {
          if (seen[s.url]) return
          try {
            var row=streamCard(s,f,info,tv,season,episode)
            row.headers.Referer=host+'/'
            try { boxTracks(row,s,f,data) } catch (_) {}
            results.push(row)
            seen[s.url]=true
          } catch (_) { console.warn('BoxyTV: skipped malformed stream metadata') }
        })
      } catch (_) {}
    }))
  } catch (_) {}
  if (!results.length) {
    lookupCache.delete(mapping+path)
    if(sharePath) lookupCache.delete(host+sharePath)
  }
  if (!results.length) console.error('BoxyTV: no playable sources at '+stage+'. Check your host and sign-in.')
  return boxDisplay(results,info,id,tv,season,episode).catch(function(){return results})
}
function onSettings(){
  return [
    {type:'info',description:'Use one provider. Settings may be visible and stored as plain text. FebCloud takes priority.'},
    {type:'text',key:'febcloud_ui',label:'FebCloud UI',placeholder:'Private FebCloud UI value',defaultValue:''},
    {type:'text',key:'febbox_ui',label:'FebBox UI',placeholder:'Private FebBox UI value',defaultValue:''}
  ]
}
module.exports = {getStreams:getStreams,onSettings:onSettings}

// Enrich existing streams without fetching additional resources.
function boxMedia(lines,master,variants,base) {
  var tracks=[], groups={}, pending
  lines.forEach(function(raw){
    var line=raw.trim()
    if(/^#EXT-X-(MEDIA|STREAM-INF):/.test(line)){
      var a={}
      line.replace(/([\w-]+)=("[^"]*"|[^,]*)/g,function(_,k,v){a[k]=v.replace(/"/g,'')})
      if(line.indexOf('#EXT-X-STREAM-INF:')===0) pending=a
      else if(a.TYPE==='AUDIO'||a.TYPE==='SUBTITLES'){
        var uri=''
        try { if(a.URI) uri=playlistUrl(a.URI,base) } catch (_) {}
        tracks.push({kind:a.TYPE,group:a['GROUP-ID'],language:a.LANGUAGE,name:a.NAME,url:uri})
      }
    } else if(pending && line && line[0]!=='#'){
      try { groups[playlistUrl(line,base)]=pending } catch (_) {}
      pending=null
    }
  })
  master.mediaTracks=tracks
  variants.forEach(function(v){
    var g=groups[v.url] || {}
    v.mediaTracks=tracks.filter(function(t){return t.group && g[t.kind]===t.group})
    v.parentUrl=master.url
  })
}

function boxTracks(row,s,file,response) {
  var languages={}, audio=[], subs=[], links=[], used=new Set()
  ;['en eng English 🇺🇸','fr fra fre French Français 🇫🇷','ar ara Arabic العربية 🇸🇦',
    'es spa Spanish Español 🇪🇸','de deu ger German Deutsch 🇩🇪','it ita Italian 🇮🇹',
    'pt por Portuguese 🇵🇹','ja jpn Japanese 🇯🇵','ko kor Korean 🇰🇷','zh zho chi Chinese 🇨🇳',
    'hi hin Hindi 🇮🇳','tr tur Turkish 🇹🇷','ru rus Russian 🇷🇺','nl nld dut Dutch 🇳🇱',
    'pl pol Polish 🇵🇱','sv swe Swedish 🇸🇪','da dan Danish 🇩🇰','fi fin Finnish 🇫🇮',
    'no nor Norwegian 🇳🇴','th tha Thai 🇹🇭','id ind Indonesian 🇮🇩','vi vie Vietnamese 🇻🇳',
    'fa fas per Persian 🇮🇷','ur urd Urdu 🇵🇰','he heb Hebrew 🇮🇱','el ell Greek 🇬🇷',
    'ro ron Romanian 🇷🇴','uk ukr Ukrainian 🇺🇦','bn ben Bengali 🇧🇩','ta tam Tamil 🇮🇳',
    'te tel Telugu 🇮🇳','cs ces Czech 🇨🇿','hu hun Hungarian 🇭🇺'].forEach(function(entry){
      var words=entry.split(' '), flag=words.pop()
      words.forEach(function(w){languages[w.toLowerCase()]=[words[0],flag]})
    })
  function add(t,kind) {
    if(!t) return
    if(Array.isArray(t)) return t.forEach(function(v){add(v,kind)})
    if(typeof t==='string'){
      if(/^https:\/\//i.test(t)) t={url:t}
      else if(/[,|]/.test(t)) return t.split(/[,|]/).forEach(function(v){add(v,kind)})
      else t={language:t}
    }
    if(typeof t!=='object') return
    var k=String(kind || t.kind || t.codec_type || t.type || '').toLowerCase()
    var sound=k==='audio'
    if(!sound && !/^(subtitles?|captions?|text|subs?)$/.test(k)) return
    var label=String(t.language || t.lang || t.srclang || (t.tags && t.tags.language) || t.label || t.name || '').trim()
    var key=label.toLowerCase().split(/[\s(_-]/)[0]
    var match=Object.prototype.hasOwnProperty.call(languages,key) && languages[key]
    var code=match?match[0]:'und'
    var region=label.match(/^[a-z]{2,3}[-_]([a-z]{2})\b/i)
    var flag=match?match[1]:''
    if(region && match && typeof String.fromCodePoint==='function'){
      var cc=region[1].toUpperCase()
      flag=String.fromCodePoint(127397+cc.charCodeAt(0),127397+cc.charCodeAt(1))
    }
    var badge=match?flag+' '+code.toUpperCase():''
    var list=sound?audio:subs
    if(badge && list.indexOf(badge)<0) list.push(badge)
    var url=String(t.url || t.file || t.src || t.link || '').replace(/&amp;/g,'&')
    if(!sound && /^https:\/\/[a-z0-9.-]+(?::\d+)?\/[^\s]+$/i.test(url) &&
      !/\.m3u8(?:[?#]|$)/i.test(url) && (!t.group || /\.(srt|vtt|ass|ssa)(?:[?#]|$)/i.test(url)) && !used.has(url)){
      used.add(url)
      links.push({url:url,language:code,name:t.name || t.label || label || 'Subtitles'})
    }
  }
  function collect(x){
    if(!x || typeof x!=='object') return
    ;[x.audio_tracks,x.audioTracks,x.audio_languages,x.audio_language,x.audio_lang,x.audio,x.audios].forEach(function(v){add(v,'audio')})
    ;[x.subtitle_tracks,x.subtitleTracks,x.subtitles,x.subtitle,x.subs,x.captions,x.subtitle_languages].forEach(function(v){add(v,'subtitles')})
    add(x.tracks)
    add(x.streams)
  }
  add(s.mediaTracks)
  add(s.language,'audio')
  ;[response,response.data,file,file.data,file.ffmpeg_info].forEach(function(x){
    collect(x)
    if(!x) return
    ;[x.sources,x.qualities,x.streams,x.external_sources,x.externalSources,x.hls,Array.isArray(x)?x:null].forEach(function(arr){
      if(!Array.isArray(arr)) return
      arr.forEach(function(v){
        if(!v) return
        var url=String(v.url || v.file || v.src || v.play_url || v.stream_url || '').replace(/&amp;/g,'&')
        if(url && (url===s.url || url===s.parentUrl)) collect(v)
      })
    })
  })
  if(links.length) row.subtitles=links
  if(audio.length) row.audioTracks=audio
  if(subs.length) row.subtitleLanguages=subs
}

var boxSubCache=new Map()
async function boxExternal(imdb,tv,season,episode) {
  if(!/^tt\d+$/.test(imdb)) return []
  var key=tv?'series/'+imdb+':'+Number(season)+':'+Number(episode):'movie/'+imdb
  var cached=boxSubCache.get(key)
  if(cached && cached.until>Date.now()) return cached.rows
  var timer
  try {
    var request=fetch('https://opensubtitles-v3.strem.io/subtitles/'+key+'.json',{headers:{Accept:'application/json'}})
      .then(function(r){return r.ok?r.json():null})
    var data=typeof setTimeout==='function'?await Promise.race([request,new Promise(function(done){
      timer=setTimeout(function(){done(null)},1100)
    })]):await request
    if(!data || !Array.isArray(data.subtitles)) return []
    var rows=[], seen=new Set()
    data.subtitles.forEach(function(t){
      if(!t || !/^https:\/\/[a-z0-9.-]+\//i.test(t.url) || seen.has(t.url)) return
      seen.add(t.url)
      var lang=String(t.lang || 'und').toLowerCase()
      rows.push({url:t.url,language:lang,name:'OpenSubtitles • '+lang.toUpperCase()+' #'+(rows.length+1)})
    })
    if(boxSubCache.size>=24) boxSubCache.clear()
    if(rows.length) boxSubCache.set(key,{rows:rows,until:Date.now()+300000})
    return rows
  } catch (_) {return []}
  finally {if(timer && typeof clearTimeout==='function') clearTimeout(timer)}
}

async function boxDisplay(rows, info, id, tv, season, episode) {
  if (!rows.length) return rows;

  info = info || {};
  var meta = info.data || {};

  var imdb = tv && String(id) === '253376'
    ? 'tt32267726'
    : info.imdb_id || info.imdbId || info.imdb ||
      meta.imdb_id || meta.imdbId || meta.imdb;

  var external = await boxExternal(imdb, tv, season, episode);

  rows.forEach(function(row) {
    var q = row.quality || 'Auto';
    var lines = (row.title || '').split('\n');

    // Movie or TV show title
    var title = lines[0]
      .replace(/^🎬\s*/, '')
      .replace(/\s*•\s*S\d+E\d+/gi, '')
      .replace(/\s+S\d+E\d+/gi, '')
      .trim();

    // Extract year
    var yearMatch = title.match(/\s*\((\d{4})\)$/);
    var year = yearMatch ? yearMatch[1] : '';

    if (yearMatch) {
      title = title.replace(yearMatch[0], '').trim();
    }

    // Add season and episode
    if (tv) {
      title += ' S' + String(season).padStart(2, '0') +
               'E' + String(episode).padStart(2, '0');
    }

    if (year) {
      title += ' (' + year + ')';
    }

    // Quality and file size
    var qualityLine = '📺 ' + q;

    if (row.size) {
      qualityLine += ' - ' + row.size;
    }

    // Technical specifications
    var specs = lines.find(function(line) {
      return line.indexOf('🎞️') === 0;
    }) || '';

    var facts = specs
      .replace(/^🎞️\s*/, '')
      .split(' • ')
      .map(function(fact) {
        return fact.trim();
      })
      .filter(function(fact) {
        return fact && fact !== q;
      });

    // Remove duplicate specifications
    facts = Array.from(new Set(facts));

    // Final three-line display
    var body = [
      '🍿 ' + title,
      qualityLine
    ];

    if (facts.length) {
      body.push('🎞️ ' + facts.join(' - '));
    }

    // Preserve external subtitles
    if (external.length) {
      var known = new Set(
        (row.subtitles || []).map(function(t) {
          return t.url;
        })
      );

      row.subtitles = (row.subtitles || []).concat(
        external.filter(function(t) {
          return !known.has(t.url);
        })
      );
    }

    // Final Nuvio display fields
    row.name = '';
    row.title = row.description = body.join('\n');
    row.audioLanguage = row.language || '';
    row.resolution = q;
    row.fileSize = row.size;
    row.quality = row.title;
    row.size = '';
    row.language = '';
  });

  return rows;
}
  return rows
}
