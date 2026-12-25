# BoxyTV

A Nuvio JavaScript scraper and a local Node.js resolver for ShowBox titles you are authorized to access. This build targets a native Nuvio host running on the same machine as Node. A TV or phone cannot reach a separate PC through its own loopback address. Browser-only clients and clients that block local HTTP are unsupported.

## Install

1. Download [this repository](https://github.com/AlanAAL/BoxyTV/archive/refs/heads/main.zip), extract it and install Node.js 22 or newer. No npm dependencies or build step.
2. Create a private folder named `.boxytv` under your user profile, outside the checkout. On Windows use `%USERPROFILE%\.boxytv`. You can override this path with BOXYTV_DIR. Restrict access to your own account.
3. Save a Netscape-format export for your own logged-in account as `cookie.txt` there. See cookie.example.txt for the seven tab-separated columns. Export only the necessary FebBox site entry. If your login uses www.febcloud.com, use its own site-scoped ui cookie. Never relabel cookies across domains. Replace the file to renew the session. Never upload it or paste it in a chat.
4. In that same private folder save `library.json` as UTF-8. List only titles you have permission to stream, using numeric TMDB IDs. Adding a TV series permits all episodes. Example format (replace with your own authorized selection)

```json
[
  {"type":"movie","id":10331,"title":"Night of the Living Dead"}
]
```

5. From the extracted project folder run `node server.mjs` and leave it running. Stop with Ctrl+C. The service binds only to 127.0.0.1 on port 48621. Other local programs can request links for listed titles, so use a trusted machine. Do not expose this port to a network.
6. Add this provider repository in Nuvio, enable BoxyTV, then find a listed title using Nuvio search and open its streams.

```text
https://raw.githubusercontent.com/AlanAAL/BoxyTV/main/manifest.json
```

## How it works

Nuvio supplies metadata and calls getStreams with a TMDB ID, type and optional season and episode. The additional search function searches library titles locally. The helper checks the library, then requests the ShowBox ID from the mapping service used by the upstream provider. That service sees the ID and episode numbers. To skip it, add a known numeric ShowBox ID as `mid` on the library entry.

The helper obtains the share key, lists files and matches season folders and episode names. It reads cookie.txt afresh and uses only an unexpired, path-matching ui cookie for the matching HTTPS quality endpoint. Cookies never go to the mapping service or player. The helper parses quality attributes or JSON sources, follows bounded media redirects on FebBox and FebCloud domains, checks MP4, Matroska or HLS signatures and returns unique links with playback headers. Treat signed links as private. Other CDNs, nonstandard episode names and media requiring player cookies may give no results.

## Checks and troubleshooting

Run `node --test test.mjs` with the service stopped. Tests use synthetic data and a real loopback listener. For a public metadata-only check run the following from the project folder.

```sh
node --input-type=module -e "import {lookup} from './server.mjs'; console.log((await lookup('movie/10331',{})).files.length)"
```

The helper reports missing files, expired sessions, missing titles and upstream failures without printing cookies or signed URLs. A 401 can also mean a redirect needs a separate login at the destination. A 502 means the service could not verify a source or contact an upstream. The mapping service can take tens of seconds to wake up.

Public movie lookup has been checked. Authenticated playback and native Nuvio compatibility remain unverified. No account credentials are distributed.

## Credits

GPL-3.0-only. Independent implementation following the provider interface of [BoxTV](https://github.com/AlanAAL/BoxTV) and [Nuvio Team](https://github.com/NuvioPlugin/All-in-One-Nuvio). Manifest adapted for the local service in December 2026. [ShowBox v32](https://github.com/phisher98/cloudstream-extensions-phisher) was inspected as a functional reference. No Kotlin binary or provider code is bundled.
