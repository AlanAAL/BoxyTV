# BoxyTV 2.4.0

Add or refresh this provider in Nuvio.

https://raw.githubusercontent.com/AlanAAL/BoxyTV/main/manifest.json

The active scraper is boxytv-24.js. It runs directly in Nuvio without a local service or provider settings. Use only for authorized content. Older scripts in the repository are obsolete.

Nuvio supplies the TMDB ID, season and episode. The provider combines version links returned by the public ShowBox mapping service with FebBox share files and quality variants. It accepts both the original HTML quality list and JSON source arrays. The player opens the chosen media URL. No video is prefetched during lookup.

Login requires access to the owner's restricted HTTPS endpoint. The public mapping service receives the title and episode identifiers without a session token. Public metadata requests follow redirects. Authenticated requests stay on the issuing host. If the service requires another site's login or the endpoint is inaccessible, some or all results may be unavailable. Never put credentials in this repository. The endpoint must enforce its own access controls and prevent shared caching.

### Credits

Derived from [BoxTV](https://github.com/AlanAAL/BoxTV) and [Nuvio Team ShowBox](https://github.com/NuvioPlugin/All-in-One-Nuvio). GPL-3.0-only, see LICENSE. Modified December 2026 for independent login, host-scoped redirects, metadata lookup, additional sources and duplicate removal. This version has not been tested on Google TV.
