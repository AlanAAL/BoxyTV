
 // BoxyTV 2.8.0 | GPL-3.0-only
// Standalone Nuvio scraper

var mapping = 'https://id-mapping-api-showbox-proxy.hf.space/api/media/'
var host = 'https://www.febcloud.com'
var agent = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36'

var FEBCLOUD_UI = 'eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9.eyJpYXQiOjE3ODY1NDM3MjgsIm5iZiI6MTc4NjU0MzcyOCwiZXhwIjoxODE3NjQ3NzQ4LCJkYXRhIjp7InVpZCI6MjI4MjA3NSwidG9rZW4iOiJjNjg5ZGY3MTQzOTkyZWIwZmY4MjUwMTFlNDU4YWVjMCJ9fQ.RPEaP92Cx5fxw7xmUAPbsUc-kf09EP2YMya0x1HoitM'


async function read(url, headers) {
  var r = await fetch(url, {
    headers: headers || {},
    redirect: 'error'
  })

  if (!r.ok || r.redirected) {
    throw new Error('Request rejected')
  }

  return r.json()
}

function streamRows(data) {
  var rows = new Map()

  function merge(s) {
    if (!s || typeof s.url !== 'string') return

    var url = s.url.trim()
      .replace(/&amp;/g, '&')
      .replace(/^\/\//, 'https://')

    if (!/^https:\/\/[a-z0-9.-]+(?::\d+)?\/[^\s]*$/i.test(url)) return

    if (/\/(?:login|share|watch|embed|page)(?:\/|$)|\.(html?|php|jpg)$/i.test(url.split(/[?#]/)[0])) return

    var row = rows.get(url) || { url: url }

    Object.keys(s).forEach(function(k) {
      if (
        k !== 'url' &&
        s[k] != null &&
        s[k] !== '' &&
        typeof s[k] !== 'object'
      ) {
        row[k] = s[k]
      }
    })

    rows.set(url, row)
  }

  var html = [
    data.html,
    data.data && data.data.html
  ].filter(Boolean).join(' ')

  var chunks = html.split(
    /(?=<[a-z][^>]*\bdata-(?:url|hls|src)\s*=)/i
  )

  chunks.forEach(function(chunk) {
    var tag = chunk.split('>')[0]

    function attr(key) {
      var m = tag.match(
        new RegExp(
          '\\bdata-' + key +
          '\\s*=\\s*([\\x22\\x27])(.*?)\\1',
          'i'
        )
      )

      return m && m[2]
    }

    if (attr('hls')) {
      merge({
        url: attr('hls'),
        format: 'HLS'
      })
    }

    if (!attr('url') && !attr('src')) return

    var text = chunk
      .replace(/<[^>]*>/g, ' ')
      .replace(/&nbsp;/gi, ' ')

    var bytes = text.match(
      /\d+(?:[.,]\d+)?\s*[KMGT]i?B\b/i
    )

    var res = text.match(
      /\b(?:2160|1440|1080|720|576|480|360|240)p\b/i
    )

    merge({
      url: attr('url') || attr('src'),
      duration: attr('duration'),
      quality: attr('quality') || attr('label'),
      height: attr('height') || (res && res[0]),
      size: attr('size') || attr('file-size') || (bytes && bytes[0]),
      codec: attr('codec'),
      audio: attr('audio'),
      format: attr('format'),
      filename: attr('filename'),
      bitrate: attr('bitrate'),
      source: attr('source')
    })
  })

  ;[
    data.sources,
    data.data && data.data.sources,
    data.hls,
    data.data && data.data.hls,
    data.playlist,
    data.data && data.data.playlist
  ].forEach(function(list, index) {
    if (!list) return

    if (!Array.isArray(list)) {
      list = typeof list === 'object' && !list.url && !list.file
        ? Object.keys(list).map(function(k) {
            return typeof list[k] === 'string'
              ? { url: list[k], quality: k }
              : list[k]
          })
        : [list]
    }

    list.forEach(function(s) {
      if (!s) return

      if (typeof s === 'string') {
        return merge({
          url: s,
          format: index === 2 || index === 3 ? 'HLS' : ''
        })
      }

      if (s.hls) {
        merge({ url: s.hls, format: 'HLS' })
      }

      merge({
        url: s.url || s.file || s.src || s.play_url || s.stream_url,
        quality: s.quality || s.label,
        height: s.height || s.resolution,
        filename: s.file_name || s.filename,
        size: s.file_size_bytes || s.size_bytes || s.filesize || s.size || s.file_size,
        codec: s.video_codec || s.codec,
        audio: s.audio_codec || s.audio,
        source: s.release_source || s.source,
        duration: s.duration_seconds || s.duration,
        format: index === 2 || index === 3
          ? 'HLS'
          : s.container || s.format || s.type,
        bitrate: s.bitrate_bps || s.bitrate || s.bandwidth || (s.bitrate_kbps * 1000)
      })
    })
  })

  html.replace(
    /(?:file|src|hls)\s*[:=]\s*["'](https:\/\/[^"']+\.m3u8(?:\?[^"']*)?)["']/gi,
    function(_, url) {
      merge({ url: url, format: 'HLS' })
    }
  )

  return Array.from(rows.values())
}

function formatSize(value) {
  var text = String(value || '').trim()

  var label = text.match(
    /^(\d+(?:[.,]\d+)?)\s*([KMGT]i?B)$/i
  )

  if (label) {
    return label[1].replace(',', '.') + ' ' + label[2].toUpperCase()
  }

  if (!/^\d+$/.test(text) || +text <= 0) return ''

  var n = +text
  var unit = 0

  while (n >= 1024 && unit < 4) {
    n /= 1024
    unit++
  }

  return n.toFixed(unit ? 2 : 0) +
    ' ' + ['B', 'KB', 'MB', 'GB', 'TB'][unit]
}

function sizeBytes(value) {
  var m = String(value || '').match(
    /^([\d.,]+)\s*([KMGT]?)i?B?$/i
  )

  return m
    ? Number(m[1].replace(',', '.')) *
      Math.pow(1024, ' KMGT'.indexOf(m[2].toUpperCase()))
    : 0
}

function isHls(s) {
  return /\.m3u8(?:[?#]|$)/i.test(s.url) ||
    /hls|mpegurl|m3u8/i.test(s.format || s.quality || '')
}

function playlistUrl(line, base) {
  if (typeof URL === 'function') {
    return new URL(line, base).href
  }

  if (/^https:\/\//i.test(line)) return line
  if (/^\/\//.test(line)) return 'https:' + line

  var root = base.match(/^https:\/\/[^/]+/i)[0]
  var path = base.slice(root.length).split(/[?#]/)[0]

  if (line[0] === '?') return root + path + line

  var full = line[0] === '/'
    ? line
    : path.slice(0, path.lastIndexOf('/') + 1) + line

  var parts = []
  var bare = full.split(/[?#]/)[0]

  bare.split('/').forEach(function(p) {
    if (p === '..') parts.pop()
    else if (p && p !== '.') parts.push(p)
  })

  return root + '/' + parts.join('/') + full.slice(bare.length)
}

async function variants(s, headers) {
  if (!isHls(s)) return []

  var timer
  var ctrl = typeof AbortController === 'function'
    && new AbortController()

  async function parse() {
    var opts = { headers: headers }

    if (ctrl) opts.signal = ctrl.signal

    var res = await fetch(s.url, opts)

    if (!res.ok) return []

    var lines = (await res.text()).trim().split(/\r?\n/)

    if (lines[0].trim() !== '#EXTM3U') return []

    var out = []
    var attrs

    lines.forEach(function(line) {
      line = line.trim()

      if (line.indexOf('#EXT-X-STREAM-INF:') === 0) {
        attrs = {}

        line.slice(18).replace(
          /([\w-]+)=("[^"]*"|[^,]*)/g,
          function(_, k, v) {
            attrs[k] = v.replace(/"/g, '')
          }
        )
      } else if (attrs && line && line[0] !== '#') {
        var a = attrs
        attrs = null

        try {
          var url = playlistUrl(line, res.url || s.url)

          if (!/^https:\/\//i.test(url)) return

          out.push({
            url: url,
            format: 'HLS',
            height: a.RESOLUTION,
            codec: a.CODECS,
            audio: /mp4a/i.test(a.CODECS || '') ? 'AAC' : '',
            bitrate: a['AVERAGE-BANDWIDTH'] || a.BANDWIDTH,
            duration: s.duration
          })
        } catch (_) {}
      }
    })

    return out
  }

  try {
    if (typeof setTimeout !== 'function') {
      return await parse()
    }

    return await Promise.race([
      parse(),
      new Promise(function(resolve) {
        timer = setTimeout(function() {
          resolve([])
          if (ctrl) ctrl.abort()
        }, 900)
      })
    ])
  } catch (_) {
    return []
  } finally {
    if (typeof clearTimeout === 'function') clearTimeout(timer)
  }
}

function streamCard(s, f, info, tv, season, episode) {
  var meta = info.data || info
  var parent = String(f.file_name || '')
  var label = String(s.quality || '').trim()

  var original = /^(org|orig|original|source|raw)$/i.test(label)

  var filename = s.filename ||
    s.url.split(/[?#]/)[0].split('/').pop() || ''

  try {
    filename = decodeURIComponent(filename)
  } catch (_) {}

  var own = filename + (original ? ' ' + parent : '')

  function find(text, re) {
    var m = String(text || '').match(re)
    return m ? m[0] : ''
  }

  // Quality

  var h = String(s.height || '').replace(/^\d+x/i, '')

  var quality = find(
    h + ' ' + label + ' ' + own,
    /\b(?:4320|2160|1440|1080|720|576|540|480|360|240)p?\b/i
  )

  if (quality) {
    quality = parseInt(quality, 10) + 'p'
  } else {
    quality = ({
      UHD: '2160p',
      '4K': '2160p',
      FHD: '1080p',
      HD: '720p',
      SD: '480p'
    })[label.toUpperCase()] || (original ? 'Original' : label)
  }

  quality = quality || 'Auto'

  // File size

  var size = formatSize(s.size) ||
    (original ? formatSize(f.file_size_bytes || f.file_size) : '')

  // Container

  var format = find(
    s.format,
    /\b(?:mp4|mkv|webm|m4v|mov|avi|m3u8|mpd|ts)\b/i
  ) || find(
    filename,
    /\.(?:mp4|mkv|webm|m4v|mov|avi|m3u8|mpd|ts)$/i
  ).slice(1)

  if (!format && original) {
    format = find(parent, /\.\w+$/).slice(1)
  }

  if (isHls(s)) format = 'HLS'

  // Video codec

  var codec = find(
    (s.codec || '') + ' ' + own,
    /(?:x26[45]|h\.?26[45]|HEVC|AVC1?|AV1|VP9|hvc1)/i
  )

  if (/^(avc1?|x264|h\.?264)$/i.test(codec)) {
    codec = 'H.264'
  }

  if (/^(hevc|hvc1|x265|h\.?265)$/i.test(codec)) {
    codec = 'H.265'
  }

  // Audio codec

  var audio = find(
    (s.audio || '') + ' ' + own,
    /Atmos|TrueHD|DTS(?:-HD)?|E-?AC-?3|AC-?3|DDP(?:\d\.\d)?|AAC|Opus/i
  )

  // Release source

  var source = find(
    (s.source || '') + ' ' + own + ' ' + parent,
    /WEB[ ._-]?DL|WEBRip|Blu[ ._-]?Ray|HDTV|REMUX|DVDRip/i
  ).replace(/web[ ._-]?dl/i, 'WEB-DL')

  // Bitrate

  var rate = String(s.bitrate || '').trim()
  var mb = rate.match(/^([\d.]+)\s*(Mbps|kbps|bps)$/i)

  var bps = mb
    ? +mb[1] * ({
        mbps: 1e6,
        kbps: 1000,
        bps: 1
      })[mb[2].toLowerCase()]
    : (/^\d+$/.test(rate) && +rate >= 100000 ? +rate : 0)

  var seconds = Number(
    s.duration || f.duration_seconds || f.duration
  )

  var bytes = sizeBytes(
    s.size || (original && (f.file_size_bytes || f.file_size))
  )

  if (!bps && seconds > 0 && bytes > 0) {
    bps = 8 * bytes / seconds
  }

  if (!size && seconds > 0 && bps > 0) {
    size = '~' + formatSize(Math.round(seconds * bps / 8))
  }

  // Movie or TV show title

  var year = find(
    meta.year || meta.release_date || meta.first_air_date || parent,
    /(?:19|20)\d{2}/
  )

  var name = meta.title || meta.name ||
    parent
      .replace(/\.[^.]+$/, '')
      .replace(/[._]+/g, ' ')
      .split(/\b(?:19\d\d|20\d\d|s\d+e\d+|\d{3,4}p|web[- ]?dl|bluray)\b/i)[0]
      .replace(/[\s(-]+$/, '') || 'Video'

  var ep = tv
    ? ' S' + String(season).padStart(2, '0') +
      ':E' + String(episode).padStart(2, '0')
    : ''

  var facts = [
    format.toUpperCase(),
    source,
    codec,
    audio,
    bps ? '~' + (bps / 1e6).toFixed(1) + ' Mbps' : ''
  ].filter(Boolean)

  // Three-line display

  var text = [
    '🍿 ' + name + ep + (year ? ' (' + year + ')' : ''),
    '🧊 ' + quality + (size ? ' - ' + size : ''),
    '📺 ' + (facts.join(' - ') || 'Unknown')
  ].join('\n')

  return {
    name: 'FebCloud',
    title: text,
    description: text,
    quality: quality,
    size: size,
    url: s.url,
    headers: {
      'User-Agent': agent,
      Referer: host + '/',
      Accept: '*/*'
    }
  }
}

function episodeMatches(name, season, episode, inFolder) {
  var match = name.match(
    /(?:^|[^a-z0-9])s(\d+)[ ._-]*e(\d+)|\b(\d+)x(\d+)/i
  )

  if (match) {
    return +(match[1] || match[3]) === +season &&
      +(match[2] || match[4]) === +episode
  }

  var ep = name.match(
    /(?:^|[^a-z0-9])(?:episode|ep|e)[ ._-]*(\d+)|^(\d+)\b/i
  )

  return inFolder && ep && +(ep[1] || ep[2]) === +episode
}

async function getStreams(id, type, season, episode) {
  type = type || 'movie'

  if (!/^\d+$/.test(id) || !/^(movie|tv)$/.test(type)) {
    return []
  }

  var tv = type === 'tv'

  if (tv && (!/^\d+$/.test(season) || !/^[1-9]\d*$/.test(episode))) {
    return []
  }

  var token = FEBCLOUD_UI.trim().replace(/^ui=/, '')

  if (token && /[;\s,"\\]/.test(token)) return []

  var headers = {
    'User-Agent': agent,
    Referer: host + '/',
    'Accept-Language': 'en'
  }

  var results = []
  var seen = new Set()

  try {
    var path = type + '/' + id +
      (tv ? '/' + season + '/' + episode : '')

    var info = await read(mapping + path)

    var mid = info.mid || info.id ||
      (info.data && (info.data.mid || info.data.id))

    if (!/^\d+$/.test(mid)) return []

    var share = await read(
      host + '/mbp/to_share_page?box_type=' +
      (tv ? 2 : 1) + '&mid=' + mid + '&json=1',
      headers
    )

    var key = String(
      share.data && (share.data.share_link || share.data.link)
    ).match(/\/share\/([\w-]+)/)

    if (!key) return []

    async function list(parent) {
      var base = host + '/file/file_share_list?share_key=' +
        key[1] +
        (parent ? '&parent_id=' + encodeURIComponent(parent) : '')

      var all = []
      var ids = new Set()

      for (var page = 1; ; page++) {
        var payload

        try {
          payload = (await read(base + '&page=' + page, headers)).data
        } catch (_) {
          break
        }

        if (!payload || !Array.isArray(payload.file_list)) break

        var before = all.length

        payload.file_list.forEach(function(file) {
          if (file && file.fid != null && !ids.has(file.fid)) {
            ids.add(file.fid)
            all.push(file)
          }
        })

        if (
          before === all.length ||
          !(
            Number(payload.has_more || payload.has_next) ||
            page < Number(payload.total_pages || payload.last_page) ||
            all.length < Number(payload.total)
          )
        ) break
      }

      return all
    }

    var files = await list()

    if (tv) {
      var pattern = new RegExp(
        '(?:^|[ ._-])s(?:eason)?[ ._-]*0*' +
        Number(season) + '(?:$|[ ._-])',
        'i'
      )

      var folders = files.filter(function(f) {
        return Number(f.is_dir) && pattern.test(f.file_name)
      })

      var groups = await Promise.all(
        folders.map(function(f) {
          return list(f.fid)
        })
      )

      files = files.filter(function(f) {
        return episodeMatches(
          String(f.file_name), season, episode, false
        )
      })

      groups.forEach(function(group) {
        files = files.concat(
          group.filter(function(f) {
            return episodeMatches(
              String(f.file_name), season, episode, true
            )
          })
        )
      })
    }

    var fileIds = new Set()

    files = files.filter(function(f) {
      if (fileIds.has(f.fid)) return false
      fileIds.add(f.fid)

      return !Number(f.is_dir) &&
        /\.(mp4|mkv|m4v|mov|webm|avi|ts|m3u8|mpg|mpeg)$/i.test(f.file_name)
    })

    await Promise.all(files.map(async function(f) {
      try {
        var requestHeaders = {
          'User-Agent': agent,
          Referer: host + '/',
          'X-Requested-With': 'XMLHttpRequest'
        }

        if (token) requestHeaders.Cookie = 'ui=' + token

        if (!f.duration && !f.duration_seconds) {
          f.duration = Number(f.runtime) || 0
        }

        var data = await read(
          host + '/console/video_quality_list?fid=' +
          encodeURIComponent(f.fid) +
          '&share_key=' + key[1],
          requestHeaders
        )

        var sources = streamRows(data)

        function includeExtra(value, hls) {
          if (!value) return

          var rows = streamRows(
            hls ? { hls: value } : { sources: value }
          )

          rows.forEach(function(row) {
            var prior = sources.find(function(s) {
              return s.url === row.url
            })

            if (!prior) {
              sources.push(row)
            } else {
              Object.keys(row).forEach(function(k) {
                if (!prior[k]) prior[k] = row[k]
              })
            }
          })
        }

        ;[f, f.data, data, data.data].forEach(function(item) {
          if (!item || typeof item !== 'object') return

          ;[
            item.hls_url,
            item.m3u8,
            item.playlist_url,
            item.hls,
            item.hls_sources
          ].forEach(function(v) {
            includeExtra(v, true)
          })

          ;[
            item.external_sources,
            item.externalSources,
            item.sources,
            item.streams,
            item.qualities
          ].forEach(function(v) {
            includeExtra(v, false)
          })
        })

        var children = await Promise.all(
          sources.map(function(s) {
            return variants(s, headers)
          })
        )

        sources.concat.apply(sources, children).forEach(function(s) {
          if (seen.has(s.url)) return

          try {
            results.push(
              streamCard(s, f, info, tv, season, episode)
            )

            seen.add(s.url)
          } catch (_) {}
        })
      } catch (_) {}
    }))
  } catch (err) {
    console.error('FebCloud:', err.message)
  }

  return results
}

module.exports = {
  getStreams: getStreams
}
