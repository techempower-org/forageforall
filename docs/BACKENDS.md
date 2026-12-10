# forageforall — outside backends

Tiered backlog of every outside source or service this project talks to (rule: every project with outside sources keeps this file).
Status: live · planned · idea. Account/plan: what it needs. Caveats: rights/terms. Token: the credential the call needs (name the vault item or the kind, never a value). Token-less by: a route that needs no credential, or "unclear".

| tier | backend | what for | account / plan | caveats | status | Token | Token-less by |
|---|---|---|---|---|---|---|---|
| real API | InstantDB (app database; admin SDK @instantdb/admin) | app data; the seed and sync scripts write listings and species | InstantDB app (INSTANT_APP_ID, .env.example:6); default API URI is the self-hosted https://instant-api.aws.realm.watch (scripts/seed-listings.ts:133, scripts/sync-listings.ts:29, scripts/seed-species.ts:38) | schema changes need `npm run schema:push` (CLAUDE.md:11); the project is AGPLv3 (CLAUDE.md:9) | live | INSTANT_ADMIN_TOKEN and INSTANT_APP_ID in .env (.env.example:6, .env.example:10) | unclear |
| vendor | Google Maps Platform (iOS, Android and web keys) | map view | Google Cloud project unclear | the infra README says self-hosted geocoding exists to avoid Google's Places API (infra/README.md:17) | live | GOOGLE_MAPS_IOS_KEY, GOOGLE_MAPS_ANDROID_KEY and EXPO_PUBLIC_GOOGLE_MAPS_WEB_KEY (.env.example:15-18) | unclear |
| real API | iNaturalist observations API, https://api.inaturalist.org/v1/observations | species and observation seed data | none named in repo | attribution link https://www.inaturalist.org/ (src/config/sourceLayers.ts:55) | live (seed scripts) | none named in repo | unclear |
| real API | GBIF occurrence search, https://api.gbif.org/v1/occurrence/search | occurrence seed data | none named in repo | attribution link https://www.gbif.org/ (src/config/sourceLayers.ts:65) | live (seed scripts) | none named in repo | unclear |
| real API | OpenStreetMap Overpass API, https://overpass-api.de/api/interpreter | listing seed data from OpenStreetMap | none named in repo | attribution link https://www.openstreetmap.org/copyright (src/config/sourceLayers.ts:76) | live (seed scripts) | none named in repo | unclear |
| feed | Falling Fruit API, https://fallingfruit.org/api/0.3/locations | listing seed data | sign-up named in code ("Sign up at https://fallingfruit.org/api", scripts/seed-listings.ts:501); account state unclear | attribution link https://fallingfruit.org/ (src/config/sourceLayers.ts:86) | live (seed scripts) | unclear (no key name in repo) | unclear |
| feed | San Francisco open data, https://data.sfgov.org/resource/tkzw-k3nq.json | listing seed data | none named in repo | attribution link https://data.sfgov.org/ (src/config/sourceLayers.ts:96) | live (seed scripts) | none named in repo | unclear |
| feed | New York City open data, https://data.cityofnewyork.us/resource/uvpi-gqnh.json | listing seed data | none named in repo | attribution link https://data.cityofnewyork.us/ (src/config/sourceLayers.ts:107) | live (seed scripts) | none named in repo | unclear |
| feed | ArcGIS open data, https://opendata.arcgis.com/datasets/c438d70cef49472d9e7b5be0543b6ee5_83.geojson | listing seed data | none named in repo | the city of this dataset is unclear in the repo; the only Portland reference is the attribution link https://www.portlandmaps.com/ (src/config/sourceLayers.ts:118) | live (seed scripts) | none named in repo | unclear |
| real API | Nominatim, self-hosted geocoding on OpenStreetMap data | optional private geocoding for operators who avoid Google | self-hosted; no account named | optional (infra/README.md:15-17) | idea | unclear | unclear |
| real API | Sentry, self-hosted error monitoring | opt-in error reporting through a Settings toggle (infra/README.md:9-11) | self-hosted; no account named | opt-in; the app wiring is not checked here | idea | unclear | unclear |

## Where this came from

- Stack, schema push: CLAUDE.md:9, CLAUDE.md:11.
- InstantDB: .env.example:6-10; scripts/seed-listings.ts:26, 133; scripts/sync-listings.ts:15, 29; scripts/seed-species.ts:20, 38.
- Google Maps keys: .env.example:15-18; infra/README.md:17.
- iNaturalist: scripts/seed-listings.ts:344; src/config/sourceLayers.ts:55.
- GBIF: scripts/seed-listings.ts:396; src/config/sourceLayers.ts:65.
- Overpass and OpenStreetMap: scripts/seed-listings.ts:462; src/config/sourceLayers.ts:76.
- Falling Fruit: scripts/seed-listings.ts:501, 508; src/config/sourceLayers.ts:86.
- San Francisco open data: scripts/seed-listings.ts:557; src/config/sourceLayers.ts:96.
- New York City open data: scripts/seed-listings.ts:598; src/config/sourceLayers.ts:107.
- ArcGIS open data and Portland link: scripts/seed-listings.ts:641; src/config/sourceLayers.ts:118.
- Nominatim: infra/README.md:15-17.
- Sentry: infra/README.md:9-11.

Skeleton written 2026-12-10 from the repo's own files only; unclear cells are for the owner.
