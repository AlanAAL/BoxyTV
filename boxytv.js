// BoxyTV 2.0.0 | GPL-3.0-only
// Standalone Nuvio scraper. No filesystem or local service.
var mapping = 'https://id-mapping-api-showbox-proxy.hf.space/api/media/'
var agent = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36'

async function onSettings() {
  return [
    {type:'header', label:'BoxyTV | Sign in to your file host'},
    {type:'text', key:'cloudUi', label:'FebCloud ui', isPassword:true, placeholder:'www.febcloud.com', description:'Use only a session issued by FebCloud.'},
    {type:'text', key:'uiToken', label:'FebBox ui', isPassword:true, placeholder:'www.febbox.com', description:'For accounts using FebBox directly. Leave blank if using FebCloud.'}
  ]
}

function settings() {
  if (typeof SCRAPER_SETTINGS !== 'undefined' && SCRAPER_SETTINGS) return SCRAPER_SETTINGS
  if (typeof global !== 'undefined' && global.SCRAPER_SETTINGS) return global.SCRAPER_SETTINGS
  if (typeof window !== 'undefined' && window.SCRAPER_SETTINGS) return window.SCRAPER_SETTINGS
  return {}
}

async function read(url, headers) {
  var r = await fetch(url, {headers:headers || {}, redirect:'error'})
  if (!r.ok || r.redirected) throw new Error('Upstream request rejected')
  return r.json()
}

function candidates(data) {
  var rows = []
  var tags = String(data.html || '').match(/<[^>]*\bdata-url\s*=[^>]*>/gi) || []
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
  var conf = settings()
  var cloud = String(conf.cloudUi || '').trim()
  var token = String('eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9.eyJpYXQiOjE3ODY1NDM3MjgsIm5iZiI6MTc4NjU0MzcyOCwiZXhwIjoxODE3NjQ3NzQ4LCJkYXRhIjp7InVpZCI6MjI4MjA3NSwidG9rZW4iOiJjNjg5ZGY3MTQzOTkyZWIwZmY4MjUwMTFlNDU4YWVjMCJ9fQ.RPEaP92Cx5fxw7xmUAPbsUc-kf09EP2YMya0x1HoitM
').trim().replace(/^ui=/,'')  if (!token || /[;\s,"\\]/.test(token)) {
    console.error('BoxyTV: configure the ui value for your file host')
    return []
  }
  var host = cloud ? 'https://www.febcloud.com' : 'https://www.febbox.com'
  var headers = {'User-Agent':agent, Referer:host+'/', 'Accept-Language':'en'}
  var results = []
  var seen = {}
  var stage = 'ShowBox mapping'
  try {
    var path = type+'/'+id+(tv ? '/'+season+'/'+episode : '')
    var info = await read(mapping+path)
    var mid = info.mid || info.id || (info.data && (info.data.mid || info.data.id))
    if (!/^\d+$/.test(mid)) throw new Error()
    stage = 'share lookup'
    var share = await read(host+'/mbp/to_share_page?box_type='+(tv?2:1)+'&mid='+mid+'&json=1',headers)
    var key = String(share.data && (share.data.share_link || share.data.link)).match(/\/share\/([\w-]+)/)
    if (!key) throw new Error()
    stage = 'file listing'
    async function list(parent) {
      var data = await read(host+'/file/file_share_list?share_key='+key[1]+(parent?'&parent_id='+encodeURIComponent(parent)+'&page=1':''),headers)
      return data.data.file_list
    }
    var files = await list()
    if (tv) {
      var folder = files.find(function(f){return new RegExp('^season\\s*0*'+season+'$','i').test(f.file_name)})
      if (folder) files = await list(folder.fid)
      files = files.filter(function(f){return episodeMatches(String(f.file_name),season,episode,!!folder)})
    }
    stage = 'video qualities'
    await Promise.all(files.filter(function(f){
      return !Number(f.is_dir) && /\.(mp4|mkv|m4v|mov|webm)$/i.test(f.file_name)
    }).map(async function(f) {
      try {
        var data = await read(host+'/console/video_quality_list?fid='+encodeURIComponent(f.fid)+'&share_key='+key[1],
          {'User-Agent':agent, Referer:host+'/', Cookie:'ui='+token, 'X-Requested-With':'XMLHttpRequest'})
        await Promise.all(candidates(data).map(async function(s) {
          try {
            if (!/^https:\/\/[a-z0-9.-]+\//i.test(s.url)) return
            var check = await fetch(s.url,{method:'HEAD',headers:headers,redirect:'follow'})
            var mime = check.headers && typeof check.headers.get==='function' ? check.headers.get('content-type') :
              check.headers && (check.headers['content-type'] || check.headers['Content-Type'])
            var url = check.url || s.url
            if (!check.ok || !/^https:\/\/[a-z0-9.-]+\//i.test(url) || seen[url]) return
            if (!/^(video\/|application\/(?:vnd.apple.mpegurl|x-mpegurl|x-matroska))/i.test(mime || '') &&
                !((!mime || /^application\/octet-stream/i.test(mime)) && /\.(mp4|mkv|m3u8|webm|mov|m4v)(?:[?#]|$)/i.test(url))) return
            seen[url] = true
            var q = String(s.quality || 'Original')
            results.push({name:'BoxyTV | '+q, title:f.file_name, description:f.file_name, size:f.file_size,
              quality:q, language:'', url:url, headers:{'User-Agent':agent,Referer:host+'/',Range:'bytes=0-'}})
          } catch (_) {}
        }))
      } catch (_) {}
    }))
  } catch (_) {}
  if (!results.length) console.error('BoxyTV: no playable sources at '+stage+'. Check your host and sign-in.')
  return results
}
module.exports = {getStreams:getStreams, onSettings:onSettings}
