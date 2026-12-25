// SPDX-License-Identifier: GPL-3.0-only
// Nuvio supplies a TMDB ID and, for TV, a season and episode.
var base = 'http://127.0.0.1:48621/'
async function request(path) {
  try {
    var response = await fetch(base + path, {headers: {'X-BoxyTV': '1'}})
    var body = await response.json()
    if (!response.ok) {
      console.error('BoxyTV lookup failed (' + response.status + ')')
      return []
    }
    return Array.isArray(body) ? body : []
  } catch (_) {
    console.error('BoxyTV local service unavailable')
    return []
  }
}
function getStreams(id, type, season, episode) {
  type = type || 'movie'
  if (!/^\d+$/.test(id) || !/^(movie|tv)$/.test(type)) return Promise.resolve([])
  if (type === 'tv' && (!/^\d+$/.test(season) || !/^[1-9]\d*$/.test(episode))) return Promise.resolve([])
  return request(type + '/' + id + (type === 'tv' ? '/' + season + '/' + episode : ''))
}
function search(query) {
  return request('search?q=' + encodeURIComponent(query))
}
module.exports = {getStreams: getStreams, search: search}
