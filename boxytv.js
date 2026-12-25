
// BoxyTV 2.2.1 | GPL-3.0-only
// Standalone Nuvio scraper.
// Remote cookie retrieval through a configurable URL.

// =====================================================
// CONFIGURATION
// =====================================================

// Replace LINK with your raw cookie.txt URL.
var COOKIE_URL = 'https://raw.githubusercontent.com/AlanAAL/BoxTV/refs/heads/main/cookie.txt';

var mapping = 'https://id-mapping-api-showbox-proxy.hf.space/api/media/';

var agent = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36';

// =====================================================
// COOKIE RETRIEVAL
// =====================================================

async function privateLogin() {
  try {
    var response = await fetch(COOKIE_URL, {
      method: 'GET',
      credentials: 'omit',
      redirect: 'error',
      cache: 'no-store',
      headers: { Accept: 'text/plain' }
    });

    if (!response.ok || response.redirected) {
      throw new Error('Cookie retrieval failed');
    }

    var content = await response.text();
    var rows = content.split(/\r?\n/);

    for (var i = 0; i < rows.length; i++) {
      var row = rows[i]
        .replace(/^#HttpOnly_/, '')
        .split('\t');

      if (row.length !== 7 || row[5] !== 'ui') continue;

      var domain = row[0].toLowerCase().replace(/^\./, '');

      if (!/^(www\.)?feb(box|cloud)\.com$/.test(domain)) continue;

      if (domain.indexOf('www.') !== 0 && row[1] !== 'TRUE') continue;

      if (!['/', '/console', '/console/', '/console/video_quality_list'].includes(row[2])) continue;

      if (!/^\d+$/.test(row[4]) || (+row[4] && +row[4] <= Date.now() / 1000)) continue;

      if (!/^[\x21-\x7e]+$/.test(row[6]) ||
          /[;",\\]/.test(row[6]) ||
          row[6] === 'PLACEHOLDER') continue;

      return {
        host: 'https://www.' + domain.replace(/^www\./, ''),
        value: row[6]
      };
    }

    console.warn('BoxyTV: no valid cookie found');

  } catch (e) {
    console.warn('BoxyTV: remote cookie retrieval unavailable');
  }

  return null;
}

// =====================================================
// HTTP HELPERS
// =====================================================

async function read(url, headers) {
  var r = await fetch(url, {
    credentials: 'omit',
    headers: headers || {},
    redirect: 'error'
  });

  if (!r.ok || r.redirected) {
    throw new Error('Upstream request rejected');
  }

  return r.json();
}

// =====================================================
// SOURCE EXTRACTION
// =====================================================

function candidates(data) {
  var rows = [];

  var html = String(data.html || (data.data && data.data.html) || '');

  var tags = html.match(/<[^>]*\bdata-url\s*=[^>]*>/gi) || [];

  tags.forEach(function(tag) {
    var url = tag.match(/\bdata-url\s*=\s*(["'])(.*?)\1/i);
    var quality = tag.match(/\bdata-quality\s*=\s*(["'])(.*?)\1/i);

    if (url) {
      rows.push({
        url: url[2].replace(/&amp;/g, '&'),
        quality: quality && quality[2]
      });
    }
  });

  var sources = data.sources || (data.data && data.data.sources);

  if (Array.isArray(sources)) {
    sources.forEach(function(s) {
      if (s) {
        rows.push({
          url: s.file || s.url,
          quality: s.quality || s.label
        });
      }
    });
  }

  return rows;
}

// =====================================================
// EPISODE MATCHING
// =====================================================

function episodeMatches(name, season, episode, inFolder) {
  var match = name.match(
    /(?:^|[^a-z0-9])s(\d+)[ ._-]*e(\d+)|\b(\d+)x(\d+)/i
  );

  if (match) {
    return +(match[1] || match[3]) === +season &&
           +(match[2] || match[4]) === +episode;
  }

  var ep = name.match(
    /(?:^|[^a-z0-9])(?:episode|ep|e)[ ._-]*(\d+)|^(\d+)\b/i
  );

  return !!(inFolder && ep &&
    +(ep[1] || ep[2]) === +episode);
}

// =====================================================
// STREAM DISPLAY
// =====================================================

function card(file, size, quality, source, meta, season, episode) {
  var raw = String(file || '').replace(/\.[a-z0-9]{2,5}$/i, '');

  var year = String(
    meta.year || meta.release_date || meta.first_air_date || raw
  ).match(/\b(?:19|20)\d{2}\b/);

  var name = meta.title || meta.name ||
    raw.replace(/[._]+/g, ' ')
      .split(/\b(?:19\d\d|20\d\d|s\d+e\d+|\d{3,4}p|web[- ]?dl|bluray)\b/i)[0]
      .replace(/[\s(-]+$/, '') || 'ShowBox';

  var original = /^(org|original|orig)$/i.test(quality);

  var label = original ? 'Original' :
    ({
      HD: '720p',
      FHD: '1080p',
      UHD: '4K',
      '1080': '1080p',
      '720': '720p'
    })[quality] || quality;

  var pixels = raw.match(/(?:2160|1440|1080|720|480|360)p|4K/i);
  var format = String(file).match(/\.(mp4|mkv|m3u8|mov|avi|ts|webm|m4v|mpd)$/i);
  var sound = raw.match(/Atmos|DTS[- .]?HD|TrueHD|DDP(?:\d\.\d)?|EAC3|AC3|AAC|DTS/i);
  var origin = raw.match(/WEB[- .]?DL|WEBRip|Blu[- .]?Ray|HDTV|REMUX|DVDRip/i);

  if (size && /^\d+$/.test(size)) {
    size = +size >= 1073741824
      ? (+size / 1073741824).toFixed(2) + ' GB'
      : (+size / 1048576).toFixed(1) + ' MB';
  }

  function two(n) {
    return ('0' + n).slice(-Math.max(2, String(n).length));
  }

  var lines = [
    (episode ? '🎬 ' : '🍿 ') + name +
    (year ? ' - (' + year[0] + ')' : '') +
    (episode ? ' | S' + two(season) + ' E' + two(episode) : '')
  ];

  var facts = ['✨ ' + (original && pixels ? pixels[0] : label)];

  if (size) facts.push('💾 ' + size);
  if (format) facts.push('📦 ' + format[1].toUpperCase());

  lines.push(facts.join(' | '));

  if (sound) lines.push('🔊 ' + sound[0]);
  lines.push('📥 ' + (origin ? origin[0] : source));

  return {
    name: 'ShowBox | ' + label,
    body: lines.join('\n')
  };
}

// =====================================================
// MAIN STREAM FUNCTION
// =====================================================

async function getStreams(id, type, season, episode) {
  type = type || 'movie';

  if (!/^\d+$/.test(String(id)) ||
      !/^(movie|tv)$/.test(type)) return [];

  var tv = type === 'tv';

  if (tv &&
      (!/^\d+$/.test(String(season)) ||
       !/^[1-9]\d*$/.test(String(episode)))) return [];

  var login = await privateLogin();

  var host = login
    ? login.host
    : 'https://www.febcloud.com';

  var headers = {
    'User-Agent': agent,
    Referer: host + '/',
    'Accept-Language': 'en'
  };

  var results = [];
  var seen = {};

  async function add(s, title, size, source, meta) {
    if (!s || typeof s.url !== 'string') return;

    var url = s.url.replace(/^\/\//, 'https://');

    var valid = /^https:\/\/[a-z0-9.-]+(?::443)?\/[^\s]*$/i;

    if (!valid.test(url) || seen[url]) return;

    var playback = {
      'User-Agent': agent,
      Referer: host + '/'
    };

    var supplied = s.headers || {};
    var ref = supplied.Referer || supplied.referer;

    if (ref && valid.test(ref)) playback.Referer = ref;

    var ua = supplied['User-Agent'] || supplied['user-agent'];

    if (ua && /^[\x20-\x7e]{1,512}$/.test(ua)) {
      playback['User-Agent'] = ua;
    }

    var direct = /\.(mp4|mkv|m3u8|webm|mov|m4v|avi|ts|mpd)(?:[?#]|$)/i
      .test(url.split(/[?#]/)[0]);

    try {
      var check = await fetch(url, {
        method: 'HEAD',
        credentials: 'omit',
        headers: playback,
        redirect: 'follow'
      });

      var mime = check.headers &&
        typeof check.headers.get === 'function'
        ? check.headers.get('content-type')
        : '';

      if (!check.ok) {
        if (!direct || [403, 405, 501].indexOf(check.status) < 0) return;
      } else {
        if (check.url && !valid.test(check.url)) return;

        if (!/^(video\/|application\/(?:vnd\.apple\.mpegurl|x-mpegurl|x-matroska|dash\+xml)|audio\/(?:x-)?mpegurl)/i.test(mime || '') &&
            !(direct && (!mime || /^application\/(?:octet-stream|force-download)/i.test(mime)))) {
          return;
        }

        url = check.url || url;
      }
    } catch (e) {
      if (!direct) return;
    }

    if (seen[url]) return;

    seen[url] = true;

    var q = String(s.quality || s.label || 'Original');

    if (!/\.(m3u8|mpd)(?:[?#]|$)/i.test(url)) {
      playback.Range = 'bytes=0-';
    }

    var display = card(
      title,
      s.size || size,
      q,
      source,
      meta || {},
      tv && season,
      tv && episode
    );

    results.push({
      name: display.name,
      title: display.body,
      description: display.body,
      size: display.body,
      quality: '',
      language: s.language || '',
      url: url,
      headers: playback
    });
  }

  // ===================================================
  // SHOWBOX MAPPING
  // ===================================================

  var api = [];
  var stage = 'ShowBox mapping';
  var info = {};

  try {
    var path = type + '/' + id +
      (tv ? '/' + season + '/' + episode : '');

    info = await read(mapping + path);

    [info, info.data].forEach(function(group) {
      if (!group || !Array.isArray(group.versions)) return;

      group.versions.forEach(function(v, i) {
        if (!v || !Array.isArray(v.links)) return;

        v.links.forEach(function(link) {
          var s = typeof link === 'string'
            ? { url: link }
            : link;

          if (!s) return;

          api.push(add(
            s,
            s.file_name || s.filename || s.name ||
              v.file_name || v.name || 'Version ' + (i + 1),
            v.size,
            'ShowBox V' + (i + 1),
            info.data || info
          ));
        });
      });
    });

    // =================================================
    // FEBBOX SHARE LOOKUP
    // =================================================

    stage = 'ShowBox ID';

    var mid = info.mid || info.id ||
      (info.data && (info.data.mid || info.data.id));

    if (!/^\d+$/.test(String(mid))) throw new Error();

    stage = 'share lookup';

    var share = await read(
      host + '/mbp/to_share_page?box_type=' +
      (tv ? 2 : 1) + '&mid=' + mid + '&json=1',
      headers
    );

    var key = String(
      share.data && (share.data.share_link || share.data.link)
    ).match(/\/share\/([\w-]+)/);

    if (!key) throw new Error();

    // =================================================
    // FILE LISTING
    // =================================================

    stage = 'file listing';

    async function list(parent) {
      var data = await read(
        host + '/file/file_share_list?share_key=' +
        key[1] +
        (parent
          ? '&parent_id=' + encodeURIComponent(parent) + '&page=1'
          : ''),
        headers
      );

      return data.data.file_list || [];
    }

    var files = await list();

    if (tv) {
      var folder = files.find(function(f) {
        return new RegExp(
          '^season\\s*0*' + season + '$',
          'i'
        ).test(f.file_name);
      });

      if (folder) files = await list(folder.fid);

      files = files.filter(function(f) {
        return episodeMatches(
          String(f.file_name),
          season,
          episode,
          !!folder
        );
      });
    }

    // =================================================
    // VIDEO QUALITY EXTRACTION
    // =================================================

    stage = 'video qualities';

    await Promise.all(
      files.filter(function(f) {
        return !Number(f.is_dir) &&
          /\.(mp4|mkv|m4v|mov|webm|avi|ts|m3u8|mpd)$/i.test(f.file_name);
      }).map(async function(f) {
        try {
          var qualityHeaders = {
            'User-Agent': agent,
            Referer: host + '/',
            'X-Requested-With': 'XMLHttpRequest'
          };

          if (login) {
            qualityHeaders.Cookie = 'ui=' + login.value;
          }

          var data = await read(
            host + '/console/video_quality_list?fid=' +
            encodeURIComponent(f.fid) +
            '&share_key=' + key[1],
            qualityHeaders
          );

          await Promise.all(
            candidates(data).map(function(s) {
              return add(
                s,
                f.file_name,
                f.file_size,
                'FebCloud',
                info.data || info
              );
            })
          );
        } catch (e) {}
      })
    );

  } catch (e) {
    console.warn('BoxyTV: extraction failed at ' + stage);
  }

  await Promise.all(api);

  if (!results.length) {
    console.error('BoxyTV: no playable sources at ' + stage);
  }

  return results;
}

module.exports = {
  getStreams: getStreams
};
