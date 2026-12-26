# BoxyTV 2

Standalone ShowBox scraper for Nuvio. No local server, file access, Node installation or library list is required for playback.

## Install

Add this repository in Nuvio's provider settings. Refresh the repository if you previously installed version 1. Check that BoxyTV shows version 2.1.0.

```text
https://raw.githubusercontent.com/AlanAAL/BoxyTV/main/manifest.json
```

Open BoxyTV settings and fill in the masked ui field for the site that issued your login. Use FebCloud if your account is on www.febcloud.com. Use FebBox only if www.febbox.com serves your account directly. Leave the other field empty. Never transfer a session between sites. Use only a trusted Nuvio installation. Masking does not guarantee encrypted storage. Do not post credentials in GitHub, logs or support messages.

Search in Nuvio and select an authorized movie or episode. Nuvio supplies the TMDB ID. The scraper sends the ID and episode numbers to the upstream ShowBox mapping service, collects every returned versions[].links entry, lists the corresponding share, requests video qualities from your selected host and checks media response headers. Player requests receive the referer, range and user agent. No session value is included in mapping URLs or playback headers.

The mapping service receives no cookie and may return zero versions. File-host qualities are resolved independently when a ShowBox ID is available. Identical final URLs appear once. Direct media filenames are retained when HEAD is unsupported, so some candidates can still fail during playback.

If no streams appear, check the provider version, login domain and session validity. Mapping timeouts, unavailable files, blocked HEAD requests and host restrictions can prevent playback. Tests use simulated sources. Live authenticated playback remains unverified.

## Development

Run `node --test test.mjs` to exercise the manifest and provider in an isolated JavaScript context. No build step. Version 1 helper files are obsolete and should not be run.

GPL-3.0-only. Independent implementation based on the [BoxTV](https://github.com/AlanAAL/BoxTV) manifest and the [Nuvio Team](https://github.com/NuvioPlugin/All-in-One-Nuvio) provider interface. ShowBox v32 by phisher98 was inspected as a functional reference. No Kotlin binary is distributed.


### Version 2.1

The public cookie.txt is intentionally empty. The scraper never loads public credentials. Do not edit this tracked file to add a login. Use provider settings. The detailed ShowBox cards display available release metadata. The cookie number labels the single configured account slot. Missing metadata is omitted.

