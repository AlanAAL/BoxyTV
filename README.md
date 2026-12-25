# BoxyTV 2.2.0

Add or refresh this provider repository in Nuvio.

https://raw.githubusercontent.com/AlanAAL/BoxyTV/main/manifest.json

This standalone version has no settings and no local server. It fetches the public cookie.txt on each lookup to check that it is empty. Contents are ignored. Never store credentials there. A failed check does not block lookup.

Nuvio supplies a TMDB ID and episode numbers. BoxyTV collects public ShowBox version links and queries FebCloud for available file qualities. Only use content you have permission to access. Sources requiring a login are unavailable. Results may be empty. Matching final URLs appear once. Cards show available release details.

Run node --test test.mjs for mocked provider checks. Live playback has not been verified.

GPL-3.0-only. Independent implementation based on the [BoxTV](https://github.com/AlanAAL/BoxTV) manifest and the [Nuvio Team](https://github.com/NuvioPlugin/All-in-One-Nuvio) provider interface. ShowBox v32 by phisher98 was inspected as a functional reference. No Kotlin binary is distributed.


