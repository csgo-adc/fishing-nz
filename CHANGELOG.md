# Changelog

## 1.0.87 — 2026-12-17 (build code 88)

- **Store release preparation (Apple App Store & Google Play).** Added release notes for `1.0.87` (build `88`)
  across all five languages in `server/fishial-proxy/app-versions.json` covering the new Notifications inbox,
  Notification settings, automatic fishing window suggestions, and regional rules alerts; prepared signed release
  builds and store release workflows.

## 1.0.86 — 2026-12-17 (build code 87)

- **Push notifications, In-App Inbox, and Backend Fishing Window Suggestions.**
  - **Admin CMS (`/admin/notifications`):** Compose and send targeted push & in-app inbox broadcasts (English + optional `zh-Hans`, `zh-Hant`, `ko`, `hi` translations) filtered by platform, rules area, language, or app version, with live audience estimation, test push, chunked 35-item dispatch, scheduled delivery, open-rate tracking, and 1-click **Notify area** / **Announce** shortcuts from Rules and Skills.
  - **Backend Window Suggester (Cloudflare Free Plan):** Added `0016_notifications.sql`, `push-sender.ts` (direct APNs HTTP/2 + FCM HTTP v1 with cached auth tokens), `window-suggester.ts`, and `notifications.ts` running across chunked Worker crons (`0 4 * * *` and `*/5 * * * *`). Evaluates Open-Meteo forecasts and LINZ tide predictions only for devices that opted in and saved a fishing plan, creating `/w/<shortId>` shared-window links with safety hard gates, cooldowns, deduplication, active-trip conflict checks, and Thursday Weekend Outlook digests.
  - **Android & iOS:** Added FCM (`FishdaysMessagingService`, `NotificationStore`) and native APNs (`NotificationService`), dedicated notification device IDs, Notification Settings (with watched-plan summary, Any day / Weekends only, category switches, and contextual OS permission prompts), In-App Inbox with unread badges, and deep-link routing on tap. See `docs/notifications.md`.

## 1.0.85 — 2026-12-13 (build code 86)

- **Store release preparation (Apple App Store & Google Play).** Added release notes for `1.0.85` (build `86`)
  across all five languages in `server/fishial-proxy/app-versions.json` covering the new Fishing skills guide,
  window-loading scenes & calmer styling, and updated MPI fishing rules; built signed release packages for both stores.

## 1.0.84 — 2026-12-13 (build code 85)

- **Fishing skills page on Android and iPhone (offline-first & CMS-managed).** Added **More → Fishing skills**,
  launching with 3 categories and 16 New Zealand guides: 6 knots (Improved Clinch, Uni, Palomar, Non-Slip Loop,
  Double Uni, Dropper Loop), 5 NZ rigs (Strayline, Ledger / Paternoster, Running Sinker, Softbait, Surfcasting),
  and 5 fish care & safety guides (Iki Jime & Bleeding, Catch & Release, Circle Hooks vs. J-Hooks, Rock & Coastal
  Safety, Handling Spiny & Sharp Fish). Each guide includes step-by-step native vector animations (Compose Canvas
  and SwiftUI Canvas with Play/Pause, Prev/Next step, `0.5x`/`1x` speed, clickable steps, and Reduce Motion support),
  local bookmarking, and full translations across all 5 app languages.
- **CMS management, R2 media uploads & Workers AI translation.** Added `/admin/skills` in the CMS backed by D1
  migration `0015_fishing_skills.sql` and R2 bucket `catchcheck-skills-media` (`SKILLS_MEDIA`) so categories and
  skills (vector animations, MP4/WebM videos, GIFs, or images up to 15 MB) can be created, translated, previewed as
  drafts, and published without an app release. Both apps sync `GET /v1/skills/catalog` automatically with ETag
  checks.
- **Permanent interactive skill share links (`/s/<slug>`).** Users can share any guide as a permanent short link
  (`https://fishing.fishnz.space/s/<slug>`, with `?lang=` when shared in another language). The Worker serves a
  full interactive web preview page with canvas/video/GIF playback, language switcher, **Copy link**, and
  deep-linking straight into the Android and iOS apps (`/.well-known/apple-app-site-association` and
  `AndroidManifest.xml`). See `docs/fishing-skills.md`.

## 1.0.83 — 2026-12-10 (build code 84)

- **Calmer, more consistent look on Android and iPhone.** One accent colour: Android's purple secondary colours
  (selected chips, the bottom bar's indicator) are now a soft version of the app's blue. Filter and choice chips are
  a soft grey with no outline, pale blue when selected (Android `ui/Chips.kt` wraps every `FilterChip`; iPhone
  `ChoiceButton`). Fishing window cards show the outlook as a coloured dot and word instead of an emoji badge, the
  day in grey and the time in navy, keeping blue for things to tap. "See all N windows" and the Today card's
  "Choose a place" are plain links instead of outlined/bordered buttons.
- **The fishing-window loading card blends in.** It is now a normal card in the app's surface colour: the six scenes
  are drawn as light line art in the app's blue on a pale backdrop (dark in dark mode), 112 high, with a thin
  progress line and the caption in the normal text colours. The boat scene's chips are gone. Same scenes, picking
  and captions as 1.0.82. docs/window-loading-scenes.md. Needs store builds; no API or CMS deploy.

## 1.0.82 — 2026-12-10 (build code 83)

- **Animated scenes while fishing windows load.** On Android and iPhone, Home's best-window card and the Fishing
  windows screen no longer show a spinner while searching: a 180-high card plays one of six sea scenes, picked at
  random each time and never twice in a row (boat at dawn with Tide/Wind/Waves/Sun chips, sonar sweep, hourly
  scan, lighthouse, school of fish, tide gauge with the moon). A caption steps through "Reading the tides…",
  "Checking the wind…", "Measuring the waves…", "Lining up sunrise and sunset…" and "Picking your best window…"
  above the old "Finding the best times …" line. Still with "Remove animations"/Reduce Motion. New captions and
  "Sun" are translated in all four catalogues. `ui/WindowLoadingScene.kt`, `Views/WindowLoadingScene.swift`,
  docs/window-loading-scenes.md. Needs store builds; no API or CMS deploy.

## 1.0.81 — 2026-12-04 (build code 82)

- **Fishing rules updated from MPI's pages of 4 December 2026.** All 8 areas were saved from MPI in a normal browser
  and published in the CMS, so the apps get them on their next sync. Auckland/Kermadec (MPI reviewed 01.11.26):
  the 1 November Auckland–Coromandel limits (octopus 1, crabs 10, squid 10, sea cucumber 5, green-lipped mussels 10,
  other shellfish 10), the new intertidal shellfish closure table and tarakihi 10. Central (18.11.26): tarakihi 10
  and the western Taranaki closure from 16 December. Challenger (01.11.26): tarakihi 10, butterfish 5. South-East
  (01.11.26): tarakihi 10, the Lyttelton Harbour/Whakaraupō and Rāpaki mātaitai limits and Akaroa Taiāpure limits.
  Kaikōura: the rock lobster closure that ended on 30 September is gone. Southland, Chatham Rise and Fiordland: no
  limit changes, page text refreshed. The bundled offline copy (`data/offline_rules.json` and both app copies) is
  refreshed from the API.
- **Rules parser reads MPI's newer page layout.** MPI's pages no longer have a `<main>`: the rules sit in
  `<div role="main">`, after empty `.main-content` divs, which both parsers picked, so the CMS refused a normally
  saved page ("too little text or no headings"). `content_root` in `tools/crawl_mpi_rules.py` (also used by
  `import_manual_mpi_rules.py`) and `contentRoot` in `src/rules-parse.ts` now take the first of `main`,
  `[role="main"]`, `article`, `#content`, `.main-content` that holds a heading. A trimmed copy of the new Chatham
  Rise page (`tests/fixtures/mpi-chatham-rise-2026-11.html`) checks both parsers give the same result; the
  September page still parses as before. Until the API is deployed, today's 8 uploads used copies with that div
  renamed to `<main>`, which parse identically. Needs an API deploy; the bundled rules reach users with the next
  store builds.

## 1.0.80 — 2026-11-22 (build code 81)

- **Animated launch scene and welcome page.** Every cold start on Android and iPhone now opens with a short scene:
  the fish's tile sits on a night sea where the system splash left it, the sky brightens into dawn, the sun rises,
  three layers of waves roll in, and "Kia ora · Fishdays - NZ" fades in; the fish bobs, ripples spread, stars twinkle,
  bubbles rise and the sun glints on the water. Returning users see it fade and zoom into the app after about 2 s (a
  tap skips it); on the first launch the tide comes in and it becomes a welcome page (tagline, three highlights, **Get
  started**) before the unchanged setup questions and tour. Update pop-ups, notices, shared windows and sheets wait
  until it has gone. Android starts on the night-sea window background and removes the system splash at once;
  iPhone's launch screen shows the same tile on `LaunchBackground`. Reduced motion keeps it still. New text in all
  four languages, plus two forecast messages from 1.0.79 that were missing. `ui/LaunchScene.kt`,
  `Views/LaunchScene.swift`, artwork from `tools/export_launch_art.cjs`; see `docs/launch-scene.md`. Run on the
  Android emulator (debug and release); the iPhone app was built but not run (no simulator on this Mac). Needs store
  builds; no API or CMS deploy.

## 1.0.79 — 2026-11-18 (build code 80)

- **Weather forecast loads again when Open-Meteo's NZ server hangs.** Since 13 November `api.open-meteo.com` sends
  New Zealand to a single server (51.81.167.44) that often leaves connections hanging until they time out
  (open-meteo/open-meteo#2329), so the Weather page, Home weather, fishing windows and place conditions showed "could
  not be loaded". Measured from NZ on 18 November: 2 of 10 requests answered. Android and iPhone now send every
  `/v1/forecast` request through one helper (`OpenMeteo.kt`; `OpenMeteo` in `FishingScoringService.swift`) that gives
  the main server 6–10 s, then retries the same request on `historical-forecast-api.open-meteo.com`. That host runs on
  a different server and returned the same forecast, value for value, for all four request types the apps send; it
  answered 10 of 10. After a failure the second server goes first for 30 minutes. Marine requests are unchanged.
  Unit tests on both platforms; a live Android load with the main server blocked took 7.7 s, then 0.7 s. Needs new
  store builds; no API or CMS deploy.

## 1.0.78 — 2026-11-11 (build code 79)

- **Release note for Android 1.0.77 (78)** in `server/fishial-proxy/app-versions.json`, in all five languages: the app
  now names the AI services a photo goes to before sending it, and asks again if they change. It is the Play release
  note too; the in-app update pop-up shows it once the API is deployed. No app code changed.

## 1.0.77 — 2026-11-11 (build code 78)

- **Photo consent names the AI services from the CMS.** New public `GET /v1/fish/providers` gives the main and backup
  services' names, whether they train on photos, whether any is in China, and a version. Android and iPhone fetch it at
  launch, keep the last answer for use offline, and build the consent dialog and the Terms & privacy text from it, now:
  "…to an AI service that suggests a fish species: OpenAI, or Cloudflare's own AI if OpenAI is unavailable… neither
  service uses it to train AI." "Don't ask me again" is kept for that version only, so a change of AI services shows
  the consent again. The website privacy policy (updated 11 November 2026) lists the services in use and what each does
  with photos, generated from the CMS setup, and says the app asks again when they change. Translated into all four
  languages; the Play listing text (all five languages) now says photos go "to an AI service". Needs an API deploy and
  new store builds.

## 1.0.76 — 2026-11-11 (build code 77)

- **Free built-in fish identification with Cloudflare Workers AI.** New provider "Cloudflare Workers AI (built in)" on
  the CMS Fish ID page. It runs on the API's own Cloudflare account through a new `AI` binding in `wrangler.toml`, so
  there is no API key to manage and photos stay with Cloudflare. Default model Llama 4 Scout
  (`@cf/meta/llama-4-scout-17b-16e-instruct`); tested against the real service with the sample picture: Snapper, 80%,
  4.8 s. Free up to 10,000 neurons a day across all Workers AI models; when that runs out the CMS shows a quota failure
  and the backup provider is tried. Model names starting with `@` are now accepted. Needs an API and CMS deploy.
  No app code changed.

## 1.0.75 — 2026-11-11 (build code 76)

- **Chinese AI providers for fish identification.** The CMS Fish ID page lists five more providers under "China":
  Alibaba Qwen (Model Studio), Zhipu GLM (BigModel / Z.ai), Moonshot Kimi, ByteDance Doubao (Volcano Engine Ark) and
  DeepSeek, each with a default vision model, its endpoint filled in (editable for another region), a note on other
  regions and models, and a link to get an API key. They use each provider's OpenAI-compatible API in JSON object mode;
  when a provider rejects the JSON option, the request is retried once with the format in the prompt alone. Keys are
  saved encrypted in the CMS. The CMS privacy reminder now also says photos sent to a Chinese provider are handled
  under Chinese law, which the privacy policy has to disclose. See `docs/fish-identification-ai.md`. Needs an API and
  CMS deploy. No app code changed.

## 1.0.74 — 2026-11-11 (build code 75)

- **Release notes for 1.0.73 (74)** in `server/fishial-proxy/app-versions.json`, in all five languages: three lines
  for Android (windows open straight away, both store links in shares, the Home tour). The iPhone release replaces
  1.0.65 in App Review, so its notes keep the four 1.0.65 lines (new Home, Spots, rules, languages) before the three
  new ones, for people coming from 1.0.28. They fill App Store What's New and, once the API is deployed, the in-app
  update pop-up. No app code changed.

## 1.0.73 — 2026-11-11 (build code 74)

- **First-launch tour.** After the two setup questions, Home dims and lights up one part at a time with a short note
  and Skip, Back and Next: where you fish, Today, the best fishing window, your plan, the shortcuts and the tabs,
  ending on "You're all set" with Finish. Home scrolls to each part. It shows once (people who already use the app
  don't see it); **More → Settings → App tour** replays it. Same steps and words on Android (`AppTour.kt`) and iPhone
  (`AppTour.swift`), translated into all four languages; the update pop-up waits until the tour is closed.
- Tested on the Android emulator (first launch, every step, Finish, relaunch, replay, Chinese). The iPhone version
  builds, but this Mac has no iPhone simulator to run it on.

## 1.0.72 — 2026-11-11 (build code 73)

- **Shares give both store links.** "Share Fishdays - NZ" on the More page now sends the invitation with the App
  Store and Google Play links on their own lines, on Android and iPhone alike (Android sent only Google Play, iPhone
  only the App Store). "Share this window" messages end with "Get the Fishdays - NZ app:" and the same two links, below
  the window's own link. Translated in all four languages, with the links left as they are.

## 1.0.71 — 2026-11-11 (build code 72)

- **Fishing windows open instantly.** Android and iPhone keep the windows they found on the phone. **See all** now
  shows the windows Home already found instead of searching again, a GPS fix that moved less than 2 km no longer
  starts a new search, and opening the app later shows the last windows at once. Rules: up to 1 hour old they are used
  as they are; up to 6 hours old they show at once while a new search runs quietly; older ones, another plan, a move of
  more than 2 km or a new app build search again. Ended windows are left out, the last 6 plans are kept, and with no
  signal the last list (up to a day old) stands in with "Couldn't refresh". The results show "Updated 3:10 PM" and
  **Refresh**. See `docs/fishing-window-implementation.md`. Tested in the Android emulator, online and offline; the
  iPhone code builds and its regression passes, but this Mac has no iPhone simulator to run it.
- Translations for the two new texts in Chinese (Simplified and Traditional), Korean and Hindi.

## 1.0.70 — 2026-11-11 (build code 71)

- **Fishing rules updates in the CMS.** New **Rules** page: each area's MPI review date, when it was saved and why it
  may need checking. **Update** walks through opening the MPI page, saving it in the browser and uploading it; the
  API parses it the same way as `tools/crawl_mpi_rules.py` (checked against all 8 saved pages), previews every rule row
  that changed, was added or removed, refuses another area's page and warns about old or partly saved pages, then
  publishes it. The apps download published rules on their next sync, with no app update.
- **Automatic reminders.** MPI's bot protection has blocked every automated check since late September, so updates
  can't be downloaded by a server; instead the daily cron emails a reminder when an area was saved more than 30 days
  ago (adjustable) or when a date in MPI's own "recent rule changes" text has passed since it was saved (Auckland's
  15 October pāua closure, for example). At most one email a week for the same reasons. Address and timing are set on
  the Rules page; it defaults to `PUBLIC_SUPPORT_EMAIL`. New `CMS_BASE_URL` variable for the email link.
- See `docs/fishing-rules-updates.md`. Needs migration `0014_app_settings` (from 1.0.69) and an API and CMS deploy.
  No app code changed.

## 1.0.69 — 2026-11-11 (build code 70)

- **Fish identification: provider chosen in the CMS, with a backup.** Identification still runs in the API (the apps
  never hold an AI key), but the provider, model and API keys are now set on a new CMS page, **Fish ID**, with no
  deploy: OpenAI, Anthropic Claude (official SDK), Google Gemini or any OpenAI-compatible service such as OpenRouter.
  An optional backup provider is tried when the main one fails. Keys pasted in the CMS are stored encrypted in D1 and
  never shown again; the Worker secrets stay as the fallback. **Test** runs a provider with a sample picture or a photo
  before saving and shows the provider's own error.
- **Why it stopped:** identification worked until 11 October and every attempt since 25 October failed. The code and
  model were unchanged; the old code hid OpenAI's error, which points to the OpenAI key or project (revoked key,
  billing, or model access). The API now records each provider's last success and failure with the reason, shown on
  the CMS page, and logs it. See `docs/fish-identification-ai.md`.
- The apps get clearer messages: "busy right now" when every provider is out of quota, "temporarily unavailable"
  otherwise. Needs migration `0014_app_settings` and an API and CMS deploy. No app code changed.

## 1.0.68 — 2026-11-10 (build code 69)

- **New App Store screenshots.** Six 1320×2868 iPhone screenshots of the 1.0.65 app replace the three from October
  in `assets/app-store` and on App Store version 1.0.65 (6.9-inch display, scaled down for smaller iPhones): Home,
  best fishing window, Spots map, Fishing rules with Check my catch, tide curve and Weather, the same screens as
  Google Play. Taken on the iPhone 17 Pro Max simulator near Auckland with live data. No app code changed.

## 1.0.67 — 2026-11-10 (build code 68)

- **What's New for iPhone 1.0.65 (66).** New iOS release in `server/fishial-proxy/app-versions.json` with four notes
  in English, Simplified and Traditional Chinese, Korean and Hindi, covering what changed since 1.0.28, the version
  live on the App Store: the new Home, the Spots tab, the redesigned fishing rules and the four new languages. The
  English lines are the 1.0.57 and 1.0.61 notes. The App Store version page has one language, English (U.K.), which
  gets the English notes. Deploy the API for the in-app update pop-up to show them.

## 1.0.66 — 2026-11-09 (build code 67)

- **In App Store Connect:** 1.0.65 (66) was uploaded from the new workflow and processed. The workflow added App Store
  version 1.0.65 with that build. It has not been submitted for review.
- **App Store upload** now fills **What's New** from the iOS notes in `server/fishial-proxy/app-versions.json`, the
  same notes the in-app update pop-up shows, in each App Store language with English as the fallback. New actions:
  `whats-new` fills only What's New, and `status` shows the App Store versions, the version being prepared, its build
  and What's New per language. Every run of the version-page job ends with that status.

## 1.0.65 — 2026-11-09 (build code 66)

- **App Store upload** reads the API key only when exporting, so a run before the secrets exist still checks the
  iPhone tests, the archive and its signing.

## 1.0.64 — 2026-11-09 (build code 65)

- **App Store uploads without a Mac.** New manual **App Store upload** GitHub workflow: a macOS runner runs the iPhone
  regression tests, archives the app and signs it with the full Release entitlements. Xcode re-signs it with Apple's
  cloud-managed distribution certificate. The package is checked for version, build, signature, Associated Domains,
  Sign in with Apple and the Keychain group, then uploaded to App Store Connect. Once Apple has processed it, the build
  goes on the App Store version page, whose version number is updated (or the next version is added once the last
  is live). Nothing is submitted for review. Needs an App Store Connect API key with Admin access in three repository
  secrets; see `docs/app-store-release.md`.
- `tools/app_store_connect.py` holds the steps, with tests in `tools/tests/test_app_store_connect.py`;
  `tools/requirements.txt` adds `cryptography` for the API's signed tokens.

## 1.0.63 — 2026-10-27 (build code 64)

- **Translated Play listing sent for review.** The zh-CN, zh-TW, ko-KR and hi-IN listings and the English Languages
  section were submitted as 5 listing changes. This restarted the review of 62 (1.0.61), so the update and the new
  listing are reviewed together and publish together on approval.

## 1.0.62 — 2026-10-27 (build code 63)

- **Play listing in four more languages.** Short and full descriptions in Simplified Chinese (zh-CN), Traditional
  Chinese (zh-TW), Korean (ko-KR) and Hindi (hi-IN), in `assets/google-play/listing-translations.md`, using the same
  words the app shows in each language. The English full description gains a Languages section. All five are saved in
  Play Console but not yet submitted: sending them now would restart the review of 62 (1.0.61), so they go once 62 is
  approved.

## 1.0.61 — 2026-10-27 (build code 62)

- **Sent to Google Play.** 58 (1.0.57) and the new store listing went live on 27 October at 7:30 AM. The same day
  **62 (1.0.61)** was sent for review as a full rollout: languages, in-app updates and these fixes. en-AU release
  notes: Chinese (Simplified and Traditional), Korean and Hindi, updating inside the app, MPI rules stay in English.
- **Fewer English leftovers.** The translator now keeps a leading emoji or symbol ("🙂 Okay" → "🙂 一般"), matches
  lowercase copies of known texts and patterns ("near Auckland", "breakwater", "minimum"), never lets a gap run across
  " · " parts or sentences ("Updated 11:23 AM. Tide: …"), and writes weekday + day labels ("Thu 5" → "周四 5日",
  "5일(목)"). New patterns for tide highs and lows, moon light, tide ranges and distances. Same rules and tests on
  Android and iPhone; checked on screen in Chinese and Korean on both.
- **Settings → Language opens on Android** (the tab was refused before).
- **In-app update fix:** Android now uses Fragment 1.8.5, so Play's update sheet reports back reliably (release lint
  caught the old Fragment brought in by Play's update library).
- **"What's new" for 1.0.61** in all five languages in `server/fishial-proxy/app-versions.json`. Deploy the API for
  the pop-up notes and `/v1/app/version`.

## 1.0.60 — 2026-10-27 (build code 61)

- **Four more languages:** Simplified Chinese, Traditional Chinese, Korean and Hindi, on Android and iPhone. The app
  follows the phone's language by default; **Settings → Language** can choose another (Android 13+ and iOS also list
  it in the phone's own per-app language settings). Dates and times read the language's way. Place names, fish
  names and MPI rule wording stay English. iPhone permission prompts are translated too. `docs/languages.md`.
- One shared catalogue per language (`i18n/`, 1,474 texts), tools in `tools/i18n/`, translator tests on both
  platforms. Not yet done: a few joined phrases (for example "near Auckland" inside "Finding the best times…"),
  an iPhone screen check, translated store listings and the Play release.

## 1.0.59 — 2026-10-27 (build code 60)

- **Update without leaving the app.** When a newer version is out, Home shows an **Update available** sheet with what's
  new. On Android, copies from Google Play download it in the background with Play's in-app update and install it by
  themselves once the app has been out of sight for a minute ("Update downloaded · Restart" installs it at once). On
  iPhone, Update shows the App Store page inside the app. Android and iPhone.
- **At most three reminders per version:** the first time the store has it, 3 days later and 7 days after that (day
  10); the third says it won't ask again. Then only an **Update available** row at the top of More and a badge on More
  remain. Never on the first day of use, over setup, a window or a spot, on a day with another notice, while a trip is
  under way, or offline. A newer version starts again. Rules in `UpdatePolicy` on both platforms, with tests.
- **New `/v1/app/version` API** with "what's new" notes per language and an optional minimum build that shows a
  full-screen **Update required** page, edited in `server/fishial-proxy/app-versions.json`. Deploy the API for notes;
  without it the pop-up still appears, just without notes. `docs/in-app-updates.md` explains it all.

## 1.0.58 — 2026-10-27 (build code 59)

- **Live on Google Play, update sent for review.** The first production release, 45 (1.0.44), went live on
  27 October. The same day **58 (1.0.57)** was sent for Google's review as a full rollout with new release notes:
  Home, Spots, redesigned rules, the Tides widget curve and the simpler account page. No app code changed in 1.0.58.
- **New Google Play store listing** (in review with the update). Short description "Plan NZ fishing days: tides,
  weather, fishing windows, spots and bag limits". The full description covers the features added since October and
  now says usage statistics are on after a one-time notice instead of "off by default". Six new phone screenshots of
  1.0.57 (Home, Best fishing window, Spots, Fishing rules, Tide curve, Weather) replace the two from version 0.1,
  taken on a new 1080×1920 Android emulator with live Auckland data. The icon and the Fishing rules screenshot are
  labelled as AI-assisted. `assets/google-play/listing.md` and `docs/google-play-release.md` record it all.
- **Shared-window links on Android.** `ANDROID_DOWNLOAD_URL` now points at the Play page, and Google's Play app signing
  key is added to `ANDROID_CERT_SHA256`, so the shared-window page shows a working Android button and Play-installed
  copies can open `/w/` links directly. Takes effect when the API is deployed.

## 1.0.57 — 2026-10-26 (build code 58)

- **CMS charts show the biggest numbers.** Ranked charts (feature usage, API calls by type, screens, events, app
  versions) list the top 10 with "Show all", instead of dropping the top rows. Daily charts are column charts that
  cover the whole 7, 30 or 90 days instead of the last 14, with the peak day named.
- **One CMS header** with Accounts and Usage tabs, Refresh, "Updated 2 min ago" and Sign out on both pages. Dates
  read "26 Oct 2026" and "2 h ago" (exact time on hover) instead of US-style dates.
- **Accounts page tabs:** Users, Feedback and Charts sit under the summary numbers. Search runs as you type, with a
  clear button, a match count and "/" to jump to it. Tab, search and page stay in the address bar.
- **Plan changes ask first** ("Give paid access? Yes / Cancel") and confirm when saved. Unconfirmed users show
  "Confirm email first". New Country, Sign-in (Email or Google / Apple) and Activity → columns.
- **Feedback** shows category tags, star ratings, a Reply email link, Activity →, and a "new since your last visit"
  badge (remembered in this browser).
- **Usage page details open in a side panel** beside the list (over it on narrow screens) instead of far down the
  page. Esc or × closes it, Back steps through it, and links can open a person or device directly. Error counts
  above zero are highlighted, and device IDs have a Copy ID button.
- Only the CMS (`web/`) changed; the admin API is unchanged. The CMS proxy gained read-only `/users` and `/feedback`
  list routes so searching and paging no longer reload the whole dashboard.

## 1.0.56 — 2026-10-26 (build code 57)

- **Fewer data-source names on screens.** Android and iPhone no longer name LINZ, Open-Meteo or OpenStreetMap next to
  tide times, forecasts, fishing windows, place conditions, the catch log, ramps and wharves, or the shared conditions
  message, and drop "model data", "wave model" and "heights above Chart Datum". Examples: "Raglan tide station · LINZ"
  is now "Raglan tide station", "Forecast: Open-Meteo, refreshed 9:41 AM" is now "Updated 9:41 AM", "Details &
  sources" is now "Details", and the map styles are "Aerial" and "Topographic". Safety advice stays.
- **Tide problems show one plain message** instead of technical table errors. Older saved catches no longer show
  "LINZ" in their tide line.
- **New Data sources card** in Settings → Terms & privacy credits Open-Meteo, LINZ, the map providers, OpenStreetMap,
  DOC and MPI in one place, as their licences require.
- Unchanged: the credit line on the map, the privacy text naming Cloudflare, OpenAI and Open-Meteo, the photo consent
  screen, the independence notice, and MPI rule links. The shared-window web page footer is unchanged.

## 1.0.55 — 2026-10-26 (build code 56)

- **Account page shows your fishing.** Signed in, the header now shows fish caught, species and saved spots from this
  phone, when you joined and how many fish IDs are left today. iPhone shows your initials like Android.
- **Country is a searchable list** with names and flags, New Zealand first, instead of a two-letter code box.
- **Save changes** only turns on after you edit your name or country, then shows **Saved**.
- **Sign-in & security** joins the old Sign-in options and Password cards: one row each for email and password, Google
  and Apple, showing what is connected, then **Sign out of all devices**.
- **Delete account** lists what is deleted as short points. iPhone now also says recovery copies can remain for up to
  30 days, as Android and the privacy policy do; it opens as a sheet instead of an alert.
- Same words and colours on both apps: "Name", "Retry account check", a red sync error, and a **Privacy policy** link at
  the bottom of the iPhone page.
- New Android unit tests and an iPhone check (`tools/test_account_profile_swift.sh`) cover the header numbers, sign-up
  month, country list and flags.

## 1.0.54 — 2026-10-26 (build code 55)

- **Spots opens on the map.** The Spots tab now starts on **Map** instead of **List**; the nearest-first list is one tap
  away and still opens a spot on the map. Android and iPhone.

## 1.0.53 — 2026-10-26 (build code 54)

- **Pāua picture on South-East's place-named pāua rows.** MPI's South-East table lists two pāua rules by place only,
  Moeraki Mātaitai and East Otago Taiāpure; both now show the pāua picture. Catalogue change only, Android and iPhone.

## 1.0.52 — 2026-10-26 (build code 53)

- **Every species MPI's NZ Fishing Rules app lists.** 12 new species with pictures: gemfish, Ray's bream, red pigfish,
  cardinalfish, skipjack tuna, yellowfin tuna and swordfish; octopus, knobbed whelk and trough shell; kōura (freshwater
  crayfish) and slipper lobster. 106 illustrations in all, drawn from written descriptions like the earlier sets.
- **Species with no limit of their own now show in every area.** Fish and sharks with no size or daily limit of their
  own in an area are listed "in the 20 combined" (the area's figure): in Auckland that adds kahawai, rig, school shark,
  elephant fish, grey mullet and parore (MPI gives them only net mesh sizes there, so they were missing), mako,
  hammerhead, marlin, albacore, barracouta, hoki, wrasse and more. Shellfish with none (octopus, whelk, trough
  shell, kōura, slipper lobster, pūpū) are listed "in the 50 other shellfish", from MPI's "All others (combined)" row. They follow the rule rows under each chip
  (Finfish, Sharks and rays, Shellfish, Crayfish, All) under "No limit of their own", search finds them, and each
  opens a sheet with its pictures and the limit it counts toward. The card at the top is now "Fish with no limit of
  their own". Protected species, salmon, eels and baitfish are never listed this way. Shellfish use a new
  `"other_shellfish": true` flag, so older app versions don't show them under the finfish limit. Android and iPhone.
- **Southland's sizes for snapper, red gurnard, trevally and flatfish show again.** MPI's page puts that table's
  header row last; both apps now read it.

## 1.0.51 — 2026-10-25 (build code 52)

- **17 more species pictures.** MPI's grouped rules now show every common member: bass alongside hāpuku under
  Groper (Hāpuku)/Bass; black and greenback flounder, NZ brill and NZ turbot under Flatfish; orange and girdled wrasse
  under Wrasse; smooth skate, short-tailed stingray and eagle ray under Skates and rays (renamed from Skate). 94
  illustrations in all, drawn from written descriptions and checked like the first set.
- **Common catches with no limit of their own.** Under the combined finfish limit, the rules page lists John dory,
  leatherjacket, pōrae, sweep, blue maomao, red snapper and blue mackerel ("in the 20 combined"), three at first and
  **Show all 7**; search finds them too. Each opens a sheet with its pictures, "None" for its own minimum and the
  combined limit it counts toward. A common catch that gets its own rule in an area shows with that rule instead.
  The species catalogue marks them `"combined": true`; older app versions ignore them. Android and iPhone.

## 1.0.50 — 2026-10-25 (build code 51)

- **Fishing rules, redesigned.** Each species shows an illustration, its minimum size and daily limit as big figures
  and a size bar (0–100 cm, or 0–200 mm for shellfish), and the area's combined finfish limit is one big number.
  Chips filter Popular, Finfish, Sharks and rays, Shellfish, Crayfish or All; search also finds Māori names. Tapping a
  species opens larger pictures (with juvenile, adult, male, female or similar species where they differ), every rule
  and the MPI link. **Check my catch** compares a length with the species' minimum ("28 cm is under the 30 cm minimum.
  Release it carefully."). Android and iPhone.
- **Rules and pictures work with no signal.** The service has a new `/v1/rules/manifest` listing each area's version
  and each picture's hash, and serves 77 species illustrations from `public/species/` as static files. Both apps check
  it when they open (at most every 12 hours) and when the rules page opens, download only what changed and keep it on
  the phone; the page shows the copy kept on the phone first and says when it was last checked, with **Check now**.
  A copy of all 8 areas' rules is built into the apps for a first launch with no signal
  (`tools/build_offline_rules.py`). The illustrations were drawn from written descriptions, not copied from photos,
  and checked species by species (docs/data-sources.md).

## 1.0.49 — 2026-10-25 (build code 50)

- **Tides widgets with figures.** The widget now draws the tide from 8 hours ago to 16 hours ahead, eased between the
  LINZ highs and lows like the app's curve, with each high and low labelled ("H 9:40 PM") and a dot at now, plus
  "Coming in ↑ · 1.9 m" or "Going out ↓". Android's widget draws the curve for each widget's own size and redraws
  when resized; the next tide, moon and wind stay below it. On iPhone the medium widget shows the curve with the next
  tide, moon and wind (the wind now loads on iPhone too), the small widget has a bar showing how far the tide is
  between low and high, and a new round lock-screen widget shows the same as a gauge with the next tide time. The
  iPhone timeline has an entry every half hour so the dot moves along the curve.

## 1.0.48 — 2026-10-25 (build code 49)

- **First-launch setup.** A new install asks two questions before Home: fishing from land or a boat, and the phone's
  location or a town (or a spot or tide location). **Skip for now** goes straight to Home. Location is asked for here
  instead of in a cold prompt as the app opens. People updating from an earlier version don't see it.
- **New Home.** The place shows as a chip at the top. A **Today** card draws the day's tide as a curve with a dot at
  now and says whether it is coming in or going out, lists the highs and lows, and shows wind with its direction,
  temperature, the moon (spring, neap or medium tides) and sunset. **Best fishing window** now searches by itself as
  soon as the plan has a place, with one-tap Land/Boat and Today/Tomorrow/This weekend/Next 3 days chips, **Edit plan**
  for everything else and **See all windows**. Four shortcuts follow (Rules, Identify, Log catch, Trips), then the
  three nearest spots for land or boat (tap for the map, **See all** for the Spots tab), then fish identification,
  which the Identify shortcut scrolls to. Home's weather request also asks Open-Meteo for the wind direction and
  sunset. Android and iPhone.

## 1.0.47 — 2026-10-25 (build code 48)

- **Spots tab.** The Map tab is now **Spots** and opens on a list of every fishing spot: nearest first with its distance
  when location is on (otherwise by area), a search box for spot or area names, the All/Land/Boat filters, the nearest
  boat ramp (within 15 km) or wharf, breakwater or groyne (within 3 km), and a red note when the spot is in or near a
  no-fishing area or beside a Seafloor Protection Area. Tapping a spot switches to **Map** with its card open; **List**
  and **Map** switch back and forth without losing the map's place. Replaces the old **List** sheet. Android and iPhone.
- **Open in Maps instead of navigation.** The spot card's button and the boat ramp and wharf rows in window details
  now show the place as a pin in Google Maps or Apple Maps instead of starting turn-by-turn directions straight away;
  directions are one more tap there.

## 1.0.46 — 2026-10-25 (build code 47)

- **Wharves and breakwaters in land mode.** With **Land fishing** chosen, the map shows coastal wharves, breakwaters and
  groynes as brown pins (on Android once zoomed in) and tapping one opens its card ("Breakwater · © OpenStreetMap ·
  access and fishing rules not checked") with conditions, navigation and **Find a fishing window nearby**. A land
  window's details have a **Wharves and breakwaters nearby** card: the three nearest within 10 km with distance,
  direction and type ("780 m SW · wharf") and **Directions**, plus a reminder that ports, ferry wharves and some council
  wharves ban fishing. 516 structures from OpenStreetMap (`tools/build_shore_structures.py`, ODbL): sea coast only,
  without floating pontoons, private or no-fishing structures, short unnamed jetties, marina arms, industrial berths,
  port and marina areas, and no-fishing marine areas. Credited on the map and the card. Android and iPhone.
- The map's spot count no longer runs under the layer buttons on narrow phones; long text wraps instead.

## 1.0.45 — 2026-10-24 (build code 46)

- **First Google Play production release sent for review.** Google granted production access; the production release
  is bundle 45 (1.0.44) for all countries and regions, full rollout, publishing as soon as Google approves it.
  `docs/google-play-release.md` records the bundle checks, release notes, why the Data safety answers already cover
  account sync, and what to do once the app is live. Documentation only.

## 1.0.44 — 2026-10-22 (build code 45)

- **Google Play production access applied for.** `docs/google-play-release.md` records the closed test result (testers
  from friends, fishing clubs and a paid testing service; around 15 using the app almost daily; mostly positive
  feedback), the answers given in the 22 October production access application and what is left after approval: a
  signed bundle with a new version code, updated Data safety answers and a production release. Documentation only.

## 1.0.43 — 2026-10-20 (build code 44)

- **Boat ramps in boat mode.** With **Boat fishing** chosen, the map shows public boat ramps as teal pins (on Android
  once zoomed in) and tapping one opens its card with directions and conditions. A boat window's details have a
  **Boat ramps nearby** card: the three nearest ramps within 25 km with distance, direction ("3.3 km SW"), fee when
  known and **Directions**, plus a note when a low tide falls within an hour of the trip ("Low tide 11:05 AM, during
  your trip. Some ramps can't be used near low tide: check the ramp's limits."). 1,004 ramps from OpenStreetMap
  (`tools/build_boat_ramps.py`, ODbL), credited on the map and the card; access, condition and tide limits aren't
  checked. Android and iPhone.
- Release checklists (`docs/app-store-release.md`, `docs/google-play-release.md`) list what 1.0.34–1.0.43 change in
  the App Privacy and Data safety answers, the new widget extension and the API deploy.

## 1.0.42 — 2026-10-20 (build code 43)

- **iPhone Tides widget checked in the simulator.** It shows live tides (for example "Auckland tides · Next high 2:37 AM
  · 2.6 m · Then low 8:40 AM · 1.1 m"), its Station setting lists every LINZ station, and tapping it opens the Tide tab.
  The placeholder seen while testing 1.0.41 came from unsigned test builds: the system's intents service refuses an
  unsigned widget, so the station setting never arrived. Signed builds (as Xcode and the App Store make) work.
- The widget's second line reads "Then low …" instead of "Then Low …".
- Opening the app refreshes the widget, so it picks up the latest tide table.

## 1.0.41 — 2026-10-20 (build code 42)

- **Tides widget.** Android: a home-screen widget with the next two high or low tides, the moon, spring or neap tides
  and the current wind for the station on the Tide tab (it follows the station you choose or are nearest to). It
  refreshes every 3 hours and when the station changes, using the saved LINZ table offline. iPhone: a WidgetKit
  extension (`TideWidgetExtension`, bundle `nz.fishingnz.catchcheck.TideWidget`) in small, medium and Lock Screen sizes;
  the station is chosen in the widget's own settings (Edit Widget → Station). Tapping either opens the Tide tab.
  **Not yet verified:** on the iOS 26.5 simulator the iPhone widget stays on its placeholder because the system's
  intents service disconnects before passing the widget its settings; check it on a real iPhone.
- iPhone version numbers now live in the project's build settings so the app and its extension always match
  (`tools/version.py` is unchanged). The first archive with the extension needs Xcode to register its App ID
  (automatic signing).
- iPhone privacy manifest: declares file-timestamp access (reason C617.1, used by the offline cache since 1.0.37) in the
  app and the widget, and, for account sync, precise location and other user content as linked to the user.

## 1.0.40 — 2026-10-20 (build code 41)

- **Sync trips and catch log with your account (opt-in).** A new **Sync trips and catch log** switch on the Account
  page keeps saved spots, the active trip (with its back-by time) and the catch log with the account, so they appear on
  your other signed-in Android and iPhone devices. It is off until you turn it on. Catch photos never leave the phone.
  The newest change wins for each catch and for the trips list; deleting a catch removes it everywhere. Syncing happens
  when the app opens, after sign-in and a few seconds after a change; **Sync now** and the last sync time are on the
  same card. Turning it off asks whether to keep or delete the copy kept with the account. Signing out turns sync off,
  so another account on the same phone never receives your log. Deleting the account deletes the synced copy.
- **API:** new `/v1/me/sync` (GET, POST to merge, DELETE) and migration `0013_user_sync.sql` (`user_sync_items`).
  Merges run as one SQL statement, so a 600-catch log fits D1's per-request limits. Up to 2,000 catches; deleted
  entries are kept 180 days for other devices, then removed by the daily cleanup.
- **Privacy policy** (updated 20 October 2026) describes the trips and catch log data, sync, Tell someone and trip
  reminders; account deletion text in both apps and on the web now lists synced data.
- **Before release:** deploy the API (Actions → Deploy) to apply the migration; until then the apps say sync isn't
  available yet. Review App Store App Privacy and Google Play Data safety: with sync on, the account stores precise
  location (catch positions) and user content (catch log notes) linked to the user.

## 1.0.39 — 2026-10-20 (build code 40)

- **Tell someone.** The active trip has a **Tell someone** button that sends your trip plan to a friend or family
  member who isn't going, as AdventureSmart and Coastguard advise: where (with a map link), when, the time you'll be
  back (an hour after the window by default), who's going, details such as the car or boat, a link to the window's
  forecast, and what to do if they haven't heard from you: try calling, then call 111 and ask for the Police. At the
  back-by time a notification asks whether you're back and reminds you to tell them. Ending the trip cancels it. The
  forecast link is the same short share link as Share this window. Android and iPhone.
- iPhone: removed an unused setting that 1.0.38 added to the map screen by mistake.

## 1.0.38 — 2026-10-19 (build code 39)

- **Pre-trip forecast check.** Starting a trip books a check at 7 PM the evening before (or 2 hours before a trip later
  the same day). The app evaluates the trip's exact hours again with the latest forecast and your current plan
  options, and a notification says whether the outlook changed: "Now 😕 Demanding, was 😌 Comfortable. Gusts to
  45 km/h." Tapping it opens Trips. The active trip card shows when the check happens. Ending the trip cancels it.
  - Android: a WorkManager job runs the check once there is a connection; Android 13 and later ask for notification
    permission when you start a trip (the trip starts either way).
  - iPhone: the notification is booked with iOS and its text is rewritten with the re-checked forecast whenever the
    app opens or iOS gives it background time (Background App Refresh) before then; otherwise it reminds you to check.
- The window details say that starting a trip saves its forecast offline and checks it again before you go.

## 1.0.37 — 2026-10-19 (build code 38)

- **Saved spots and the active trip are kept.** Before, both were lost when the app closed. They are now stored on the
  phone as the same small window snapshot a share link carries, and come back marked "Saved · forecast may have
  changed". Deleting the account clears them.
- **Offline at the water.** Starting a trip or saving a spot fetches, while there is a signal, that place's forecast,
  a full year of LINZ tides for its station and the MPI rules for its area. Without a connection the conditions page
  shows the saved forecast ("No connection · showing the forecast saved Sun 18 Oct, 12:00 PM"), tide pages use the
  saved LINZ table (also reused for a month instead of downloading again) and the rules page shows the saved copy
  with when it was saved. The active trip has a **Check conditions** button, so the forecast opens without the map.
  Android and iPhone.

## 1.0.36 — 2026-10-19 (build code 37)

- **Catch log.** More → **Catch log** keeps your catches on this phone: species, length, kept or released, how
  many, place, time, notes and an optional photo. Saving a catch records the conditions at that time and place: the
  part of the tide from the nearest LINZ station (for example "Incoming · 2 h after low"), wind, offshore waves and
  water temperature from Open-Meteo, and the moon and spring/neap tides. With three or more catches, **Your patterns**
  sums up your own log (most-caught species, tide, time of day), without predicting anything. **Export as CSV** shares
  the log; **Delete all** clears it.
- **Size check.** As you log a fish, the app looks up the species in the saved MPI summary for the chosen area and
  compares the length with each matching minimum size (for example "28 cm is under the 30 cm minimum for Snapper
  (Auckland East - SNA1). Release it." and "meets the 27 cm minimum" for Auckland West), converts millimetre rules
  and sends tail-width rules to MPI. It shows the daily limit and how many of that species you have kept that day.
- **Log this catch** after identifying a fish fills in the species, photo and MPI area. The active trip has a
  **Log a catch** button that uses the trip's spot.
- Terms & privacy say the log stays on the phone and that saving a catch sends its place and time to Open-Meteo.
  Android and iPhone; both read the same JSON format (shared test fixture), ready for account sync.

## 1.0.35 — 2026-10-19 (build code 36)

- **Marine protected areas on the map.** DOC marine reserves and the Hauraki Gulf protection areas are drawn on the
  map: red where fishing is banned (marine reserves and High Protection Areas) and amber for Seafloor Protection Areas,
  where line fishing is allowed but trawling and dredging are not. **Map layers → Marine protected areas** turns them
  off. A dropped pin, a fishing area, its conditions page and a fishing window's details warn when the place is inside
  one, within 2 km of a no-fishing area or within 500 m of a Seafloor Protection Area (for example St Clair Beach is
  200 m from Ōrau Marine Reserve), with a link to DOC. The 69 boundaries are bundled in the apps, simplified to about
  30 m; `tools/build_marine_protection.py` refreshes them. Temporary closures and rāhui are not included. Android and
  iPhone.

## 1.0.34 — 2026-10-19 (build code 35)

- **Moon phase and spring/neap tides.** The Tide tab has a Moon card for the chosen day: the phase as seen from
  New Zealand (lit on the left while it waxes) and how much is lit, whether it is a spring tide (bigger range), a neap
  tide (smaller range) or between, and the dates of the next full and new moon. A place's conditions page on the map
  shows the same in one line under the day's tides. Worked out on the phone (Meeus's lunar formulas, within about half
  an hour of published phase times), so it needs no new data source. It describes the tide range, not catches.
  Android and iPhone.

## 1.0.33 — 2026-10-16 (build code 34)

Better fishing-window rules, on Android and iPhone.

- **Rocks and beaches now count the waves.** On rocks, offshore waves up to 1 m are Comfortable,
  1.5 m Okay, 2 m Demanding and more Uncomfortable (beaches up to 2.5 m before Uncomfortable). A
  long-period swell of 1 m or more counts one step worse because it surges. Before, a 2.5 m swell
  at rocks could still say "Comfortable". Wharves, harbours and "Not sure" are unchanged.
- **Tide choices.** "What matters most?" offers **Tide** with Incoming, Around high (2 hours before
  to 1 hour after high; replaces "late incoming"), Outgoing or Around low, all timed from the
  official LINZ highs and lows. Saved "late incoming" plans become Around high.
- **Sunrise or sunset.** A new choice that looks for the hour either side of sunrise or sunset.
  These windows are partly dark by design, so they are not ranked down for it, and the daylight
  row says "Around sunrise" or "Around sunset".
- **How long will you fish?** 1, 2, 3 or 4 hours (was always 2). Every hour of the session counts.
- **Nearer first.** When two spots are equally good, the nearer one is listed first, before an
  earlier start further away.
- **Cool mornings.** Feels like 6–12°C is now Okay and 2–6°C Demanding (before: 8 and 5°C), since
  warm clothes cover them; most winter mornings were falling outside the default comfort limit.
- **Boats get "How rough is OK?"** (Calm only, A little chop, I don't mind rough), the same as land.
- **Results by day.** A plan over several days shows each day under its own heading, in date
  order, and marks the **Best pick** overall.

## 1.0.32 — 2026-10-16 (build code 33)

- **A simpler fishing plan page.** It now asks four things: **Where?** (a place and a distance),
  **Fishing from** (land or boat), **When?** and **What time?**. Everything else moves under
  **More options**, already set to recommended values, with **Reset to recommended**. Android and
  iPhone; iPhone also gets a **Find fishing windows** button on the plan page.
- **Where?** is one place picker for your location, a town, a fishing spot or a tide station.
  Picking a spot or station searches **just this spot**; a distance searches around it instead.
  Distances are 10, 25, 50 (new default), 100 and 200 km.
- **When?** offers Today, Tomorrow, This weekend, Next 3 days (new default) and Next 7 days, plus
  Pick dates, and shows the dates (for example "Fri 16 – Sun 18 Oct"). "In 3 days", which meant
  only the single day three days away, is gone; saved plans move to Next 3 days.
- **What time?** offers **Daytime** (the new default: each day's real sunrise to sunset, including
  your walk), Morning (5 AM–12 PM), Evening (3 PM–10 PM), Any time and Pick hours. It replaces the
  fixed 7 AM–9 PM and the separate "Whole visit in daylight" switch.
- **More options:** **What matters most?** (Comfort, Less wind, Less rain or Late incoming tide;
  boats: Calm water or Late incoming tide), **How rough is OK?** (Calm only, A bit of wind or rain,
  I don't mind rough), **Where do you fish?** (Not sure, Wharf or harbour, Beach, Rocks) and **Walk to
  your spot**, one time for each way that defaults to a few minutes. Harbour bank merged into Wharf
  or harbour; separate walk-in and return times became one. Saved choices carry over.
- Window conditions say "short walk" or "30 min walk each way" for the walk.

## 1.0.31 — 2026-10-16 (build code 32)

- **Show on map.** Every fishing window card has a "Show on map" link next to "All conditions",
  and a window's details page has a "Show on map" button. It opens the Map tab on that fishing
  area with its card open, so Check conditions and directions are one tap away. Windows without a
  position (some older shared links) don't show it. Android and iPhone.
- **Share the conditions for a place.** The map's Check conditions page has a share button next to
  Refresh. It shares the day you're looking at in plain words: waves, wind, rain, feels like,
  daylight and the day's tides, with a Google Maps link to the spot. Android and iPhone.
- **Conditions in plain words.** "22 km/h · gust 28 · S" now reads "Breezy: 22 km/h, gusts to
  28 km/h, from the south" (the S was the wind direction, not seconds). Waves read "Up to 1.2 m,
  6–7 seconds apart", rain "0.4 mm in total, up to 40% chance in any hour", tides "Next high tide
  7:12 PM, 2.4 m" with "Tide station: …", daylight "All in daylight", and the shore plan "20 min
  walk in · 15 min back". The key numbers explain themselves too (wind "Breezy · gusts 28 · from S",
  waves "6–7 s apart", rain "chance · 0.4 mm total"). Same wording on the map's conditions page and
  the shared-window web page. Shared links keep their format, so old links and older app versions
  still work. Deploy the API for the web page wording.

## 1.0.30 — 2026-10-11 (build code 31)

- **Sign in with Apple on iPhone uses Apple's own sheet** (Face ID or passcode, no web page) and
  Apple's standard button, shown above Google. New API endpoints `POST /v1/auth/apple/start` and
  `/v1/auth/apple/native` check the signed Apple token against a single-use nonce and the app's
  bundle ID. The button appears once the API has the Apple key; setup is in
  `docs/account-sign-in.md`. Android keeps Apple's browser sign-in, which also needs a Services ID.
- **Deleting an account revokes its Apple sign-in** (App Store guideline 5.1.1(v)). The API keeps
  Apple's refresh token for this (migration `0012_apple_token_revocation.sql`) and revokes it on
  deletion, or straight away when a sign-in ends without an account. The privacy policy says so.
- Deploy the API to apply the migration and publish the policy change.

## 1.0.29 — 2026-10-11 (build code 30)

- **A multi-day plan now lists a window for each day.** Before, a search kept only one window per
  spot for the whole date range, so "Next 7 days" near Hamilton showed just two cards (Manu Bay
  Coast and Raglan, both Monday 10 AM). Each spot now offers its best window on every selected
  day, and the list keeps the best three spots on each day, best first. The same search now shows
  ten windows from Monday to Saturday. Android and iPhone.
- When two windows are equally good, the nearer spot is listed first on iPhone too, as on Android.

## 1.0.28 — 2026-10-11 (build code 29)

Fixes found while recording Apple's physical-iPhone review video of 1.0.27.

- **iPhone Weather no longer gets stuck on "Finding a fresh location…".** A real iPhone often
  answers a location request with a recent cached fix whose timestamp is older than the request,
  and the Weather tab ignored it. The app now counts a fix from when it arrives, and Weather uses
  a fix from the last minute straight away, as Android does. The simulator always gives fresh
  timestamps, so earlier testing missed this. A place's page now shows "Loading your forecast…"
  instead of a blank moment before its forecast appears.
- **Fishing rules no longer show "Saved rules are unavailable" above rules that loaded.** When a
  rules download was interrupted and restarted, the interrupted one reported an error after the
  new one had succeeded. Only the newest load can now update the screen. Android and iPhone.
- 1.0.27 (28) was uploaded to App Store Connect and replaced 1.0.20 (21) on the version under
  review. 1.0.28 (29) replaces it before the review reply is sent.

## 1.0.27 — 2026-10-11 (build code 28)

- **The shared-window web page uses the app's layout.**
  - The date and time are blue with a calendar icon, in the app's short form ("Wed 14 Oct",
    "10:00 AM–12:00 PM"), next to a coloured outlook badge.
  - Three key-number tiles follow (wind, tide and rain on land; waves, wind and tide on a boat). A
    tile turns amber when that condition is the problem.
  - An amber box lists what needs attention, followed by the forecast note.
  - The full conditions, map links and notes stay below.
  - On phones the badge moves under the time, so the page never scrolls sideways.
  - The rules match the apps (`window-highlights.ts`). Deploy the API to publish it.

## 1.0.26 — 2026-10-11 (build code 27)

- **Date and time stand out** on fishing window cards and window pages: they use the accent blue
  with a calendar icon. Android and iPhone.
- **No first-launch analytics pop-up.** Anonymous usage statistics are on by default and can be
  turned off in More → Settings → Terms & privacy. An earlier "Turn off" choice is kept. The privacy
  policy now says this (deploy the API to publish it).
- **Feedback page redesigned** on Android and iPhone:
  - The topic is three full-width choices: report a problem, suggest an idea, or something else.
  - The message box is larger, with a hint for the chosen topic and a character count.
  - The rating is now optional stars (tap a star again to clear it); it was required and defaulted
    to 5.
  - A full-width send button, with a clear "Thanks, your feedback was sent" note afterwards.

## 1.0.25 — 2026-10-11 (build code 26)

- **Fishing window cards highlight what matters** on Android and iPhone:
  - The day and two-hour window come first, with a coloured outlook badge: green for Comfortable or
    Okay, amber for Demanding, red for Uncomfortable, grey when data is missing.
  - Three key numbers sit in tiles: wind, tide and rain for land fishing, or waves, wind and tide for
    boat fishing. A tile turns amber when that condition is the problem.
  - An amber box lists only what needs attention, such as gusts, choppy or large waves, rain, cold or
    heat, part of the session after dark, or a window outside your comfort setting.
  - In the results list the full conditions fold away under **All conditions**. A window's own page
    shows the same highlights at the top, with the full conditions below.
  - Shared windows use the same layout, and windows without condition rows keep the previous one.
- New Android unit tests and iPhone checks cover the tiles, warnings, colours and times.

## 1.0.24 — 2026-10-11 (build code 25)

- The account screen no longer says "Account" twice. Signed in, its header shows your name (or your
  email if you have no name); signed out, it shows only the sign-in line. Android and iPhone.

## 1.0.23 — 2026-10-11 (build code 24)

Plainer wording on Android, iPhone and the shared-window web page. Required notices (privacy,
photo consent, analytics, MPI/LINZ independence and attributions) are unchanged.

- **Account and More:** "Welcome aboard" is now "Account". Removed the "Good to see you" heading,
  "Signed in securely", "Keep your account safe", the plain-text password line and the filler
  subtitles. "Choose how you get back on board" is now "Google or Apple".
- **Planning:** shorter help for the late incoming tide, boat and land preferences and custom hours.
  Removed the iPhone "Tap to change your options" line and its repeated footnote on Home.
- **Window cards:** "Outside your comfort preference" appears once. Reasons read "Most comfortable
  option", "Matches the late incoming tide" and "Not enough data to rate comfort". "Details &
  sources" now uses plain sentences ("Some wave data is missing", "Check footing, surge and a way off
  the rocks") and a short source line ("Weather and waves: Open-Meteo, updated 8:03 AM. Tide: LINZ …")
  without grid coordinates.
- **Forecast label:** the next two days are now "⏱️ Short-range forecast" instead of
  "🤔 Limited confidence".
- **Conditions, tide and rules:** removed the fetch-time and grid lines and the duplicate swipe
  hints, shortened the tide source note, and replaced the long boundary notes with "Near an area
  boundary? Check the MPI map."
- **Shared-window page:** shorter area-marker and "Check before you go" notes. Deploy the API to
  publish it.

## 1.0.22 — 2026-10-11 (build code 23)

Android and iPhone now offer the same features.

- **iPhone gains:**
  - **Search from a town.** The search location list has a Towns section with the same 26 towns as
    Android, searched within your radius. It is remembered across launches.
  - **Report this AI result** after a fish identification. It is sent as feedback with the suggested
    species and your message, never the photo.
  - **Map:** a **List** of every fishing area, nearby pins merged into a numbered marker, a spot
    count, and **Find a fishing window nearby** on a selected place (replacing "Spot details").
  - Results say when forecasts failed for nearby spots, and the camera shows Android's fish outline
    with "Hold the fish vertically — head up".
  - Show/hide buttons on password fields, plus screen-view analytics for Trips, Rules, Account,
    Settings, Feedback, Terms & privacy and Appearance, and a `spot_opened` event.
  - Signing out of all devices also restores the photo-upload prompt.
- **Android gains:**
  - **Don't ask me again** on the photo-upload consent, with **Ask me before sending photos again**
    in Terms & privacy. Signing out or deleting the account restores the prompt.
  - **Try again** when tide predictions fail to load, with a plain message for connection failures.
  - Results name the nearby areas that had no window that fits.
- The privacy policy covers the photo-consent option in both apps and AI-result reports. Deploy the
  API (Actions → Deploy) to publish it.

## 1.0.21 — 2026-10-10 (build code 22)

- Correct the public privacy policy to cover iPhone maps, photo consent and Keychain storage.
- Record the Guideline 2.1 information request and prepare a physical-iPhone QA and recording checklist.

## 1.0.20 — 2026-10-09 (build code 21)

- Configure iOS signing for paid team `8T7835869S`, target iPhone for the first release, and add the assigned App Store link to app sharing and the API download page.
- Upload version 1.0.20 (build 21) to App Store Connect with Associated Domains and Keychain entitlements preserved. Add three iPhone screenshots and record the remaining review-submission steps.

## 1.0.19 — 2026-10-09 (build code 20)

- **Short share links.** Sharing a fishing window now sends a link like
  `https://fishing.fishnz.space/w/k3F9xQ2m` instead of one about 800 characters long.
  - Tapping **Share this window** asks the service for a short link ("Creating link…" for a moment).
    If the service can't be reached, the app shares the long link as before, so sharing still works
    offline. Long links made in 1.0.18 keep working.
  - Opening a short link in the app fetches the window; if it has expired or the phone is offline, a
    short message says so. The web page shows "no longer available" for an unknown or expired link.
  - The service keeps a shared window for **60 days**, with no account, device or address. New
    endpoints are `POST /v1/share` (30 a hour per network address) and `GET /v1/share/<id>`, and a
    daily cleanup deletes expired rows. The privacy policy has a new "Sharing a fishing window"
    section. New database migration `0011_shared_windows.sql`.
- New checks: 10 more Worker tests (a real local D1), 7 more Android unit tests and 30 more iPhone
  checks.
- **Deploy the API (Actions → Deploy) before the apps depend on this**: short links need the new
  endpoints and migration. Until then the apps fall back to long links.

## 1.0.18 — 2026-10-09 (build code 19)

- **Share a fishing window** on Android and iPhone. A new **Share this window** button on a window's
  detail screen opens the share sheet with the place, time and outlook and a link, so it can go to
  WeChat, WhatsApp, Instagram, Facebook, Messages and so on.
  - The link is `https://fishing.fishnz.space/w/<token>`. The token is the window itself (place, time,
    outlook and conditions), so nothing is stored on the server and no account is needed.
  - Friends with the app open the window inside it, with a "Shared with you · forecast may have
    changed" note. The link is an App Link on Android and a Universal Link on iPhone (both need the
    setup below to open the app directly), with the app's own `nz.fishingnz.catchcheck://w/…` address
    as an iPhone fallback. A damaged link is ignored.
  - Everyone else gets a web page for phone and desktop (light and dark): the window, conditions,
    map links, an "Open in app" button, **Copy link**, and download buttons. Opened inside WeChat,
    Instagram or Facebook's browser it explains how to open the real browser. The page is served by
    the API Worker, allows only its own script, and is marked `noindex`.
  - The **Download for iPhone / Android** buttons are `#` for now ("link coming soon"). Set
    `IOS_DOWNLOAD_URL` and `ANDROID_DOWNLOAD_URL` in `server/fishial-proxy/wrangler.toml` once the apps
    are published.
  - To make links open the app directly, set `APPLE_TEAM_ID` (paid Apple team) and add Play's app
    signing certificate to `ANDROID_CERT_SHA256`; until then links open the web page. Steps in
    [docs/share-fishing-window.md](docs/share-fishing-window.md).
  - iOS: the Release configuration gets `CatchCheckNZRelease.entitlements` (Associated Domains). Debug is
    unchanged, because a free Personal Team cannot sign that capability.
- Each fishing window now carries its area's map position (a new coordinate on the window model in
  both apps), so a shared window can link to a map.
- New checks: 12 Worker tests, 8 Android unit tests and 45 iPhone regression checks
  (`tools/test_shared_window_swift.sh`). A fixed sample link is read by all three, so the format
  cannot drift between them.
- The API Worker needs a deploy for the page and the `.well-known` files. No database change.

## 1.0.17 — 2026-10-09 (build code 18)

- Android: bring the three iPhone features from 1.0.16 to Android.
  - The tide card on a place's conditions page now draws the day's **tide curve** with a time and
    height readout and slider, the same chart as the Tide tab (they share one composable), above the
    day's published highs and lows. It replaces the plain list of events.
  - The map has **+ and − zoom buttons** above the location button, so one thumb can zoom without
    pinching. Quick presses add up, and a button dims at the minimum or maximum zoom. The buttons
    move up with the location button when a place card is open.
  - The More page has **Share Fishdays - NZ**. It opens the Android share sheet with a short
    invitation and the app's Google Play link, which opens for the public once the app is published to
    production.
- iOS: keep the "Heights above Chart Datum" label beside the published highs and lows on the place
  page's tide card. 1.0.16 dropped it, but `docs/place-conditions.md` promises it stays visible.
- No change to the service.

## 1.0.16 — 2026-10-09 (build code 17)

- iOS: the tide card on a place's conditions page now draws the day's **tide curve** with a time
  readout and slider, the same chart as the Tide tab (the two share one view), above the day's
  published high and low tides. It replaces the plain list of events.
- iOS: the map has **+ and − zoom buttons** above the location button, so one thumb can zoom
  without pinching. Quick presses add up. The map buttons now follow light and dark appearance.
- iOS: add **Share Fishdays - NZ** to the More page. It opens the system share sheet. Until the
  app has an App Store page it sends a short text that says to search for the app. Set
  `AppShare.appStoreURL` to the app's App Store link once the app record exists
  (see `docs/app-store-release.md`).
- No change to the Android app or the service.

## 1.0.15 — 2026-10-09 (build code 16)

- iOS: ask before a fish photo is sent to OpenAI. A sheet names Cloudflare and OpenAI first.
  It has a **Don't ask me again** box that is off by default, is kept only if the person taps
  **Agree and upload**, is cleared on sign-out and account deletion, and can be switched
  back on in More → Settings → Terms & privacy. Apple requires permission before personal
  data goes to third-party AI (guideline 5.1.2(i)). Terms & privacy now names OpenAI, Cloudflare and
  Open-Meteo and shows the publisher's contact.
- iOS: add the Apple privacy manifest (`PrivacyInfo.xcprivacy`: no tracking, the data the app
  collects, and the `UserDefaults` reason) and declare that the app uses only exempt encryption.
- iOS: offer Google sign-in only together with Sign in with Apple (guideline 4.8). Until Apple
  sign-in is configured on the service, the iPhone app shows email and password only, with no
  disabled buttons or "available soon" text.
- Add `docs/app-store-release.md`: App Store readiness, the steps only the account holder can
  do, listing copy, App Privacy answers and App Review notes.
- No change to the Android app or the service.

## 1.0.14 — 2026-10-08 (build code 15)

- Tidy up the repository history. The Android APK workflow now keeps only the newest build in
  Releases (older `android-build-*` releases and tags are removed) and keeps the latest 5 runs of
  each workflow, deleting older finished runs. A cleanup problem never fails the build. The
  `v1.0.0` tag is never touched.
- Remove the one-off **Delete merged branch** workflow; the stale branch is gone.

## 1.0.13 — 2026-10-08 (build code 14)

- Add a manual **Delete merged branch** workflow (Actions → Delete merged branch). It deletes
  a branch only when every commit on it is already in `main`, and refuses `main` and the default
  branch. It exists because the deleting of branches is blocked from the coding sessions that
  work on this repo; it runs on GitHub instead.

## 1.0.12 — 2026-10-08 (build code 13)

- Fix a flaky API test: the sign-in timing check compared median times, which a busy CI
  runner could skew. It now compares the fastest runs, and was checked to still fail when
  unknown emails skip the password hash. No change to the app or the service.

## 1.0.11 — 2026-10-08 (build code 12)

- iOS: add **Delete account** to the Account screen, with a confirmation that matches
  Android. It removes the account and its analytics from the service, clears the phone's
  saved session, photo and trip shortlist, and turns usage statistics off. Apple requires
  this for apps that create accounts.
- iOS: our own anonymous usage statistics are now **on by default after a one-time notice**
  ("Keep sharing" / "Turn off"); nothing is collected before it is answered. The Terms &
  privacy switch is renamed and the screen now links to the full privacy policy.
- iOS: add **Change password** (or **Add a password** for Google/Apple accounts) and
  **Sign out of all devices** to the Account screen.
- **Review the Apple privacy labels in App Store Connect before releasing this build**
  (Identifiers: device ID, for analytics).

## 1.0.10 — 2026-10-08 (build code 11)

- Android: our own anonymous usage statistics are now **on by default after a one-time notice**
  ("Keep sharing" / "Turn off"). Nothing is collected before the notice is answered, and a
  person who had turned analytics off stays off. Google Analytics (Firebase) is now a
  separate switch that stays off unless turned on. Settings → Terms & privacy has both switches.
- Android: add **Change password** (or **Add a password** for Google/Apple accounts) and
  **Sign out of all devices** to the Account screen.
- Update the Play Data safety notes: usage statistics and the install id are collected by
  default. **Re-answer the Data safety form in Play Console before releasing this build.**

## 1.0.9 — 2026-10-08 (build code 10)

- API: account objects (`/v1/me`, sign-in, social sign-in and the admin user list) now include
  `has_password`, so the apps can offer "Change password" or "Add a password".
- API: accept `password_changed`, `signed_out_everywhere` and `account_deleted` analytics events.
- Privacy policy: anonymous usage statistics are on by default after a one-time notice and
  can be turned off in Settings; Google Analytics stays opt-in on Android; account deletion
  is available in the Android and iPhone apps. **Deploy this before the app updates that
  introduce the notice.**

## 1.0.8 — 2026-10-08 (build code 9)

- Add a manual **Deploy** workflow (Actions → Deploy). It checks the Cloudflare secrets, runs
  the API tests, applies pending D1 migrations, deploys the Worker, confirms the live
  version, and can deploy the admin CMS. It needs the repository secrets
  `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` and never runs on its own.
- Document the GitHub and local deploy routes in the API README.

## 1.0.7 — 2026-10-08 (build code 8)

- iOS: add the same optional behaviour tracking as Android, behind a new **Optional usage
  analytics** switch in More → Settings → Terms & privacy (off by default), with the same
  allowlisted events, random install id, device details and API-usage header. Turning it
  off discards queued events and asks the server to erase the device's data.
- iOS: stop sending the phone's coordinates with fish photos. The service never used
  them, and the privacy policy says they are not sent.
- iOS: the Forgot password button records an analytics event; the app version and build
  number now come from the project settings that `tools/version.py` updates
  (`Info.plist` previously fixed them at 0.1 and 1).

## 1.0.6 — 2026-10-08 (build code 7)

- Android: add behaviour tracking behind the existing optional analytics switch, which
  stays off by default. When on, the app makes a random install id and sends allowlisted
  events (app open, screen views, searches, spots opened, fish identification
  started/succeeded/failed, rules area and tide station choices, sign-in steps,
  feedback) with device model, Android version, app version, language and time
  zone, whether or not the person is signed in. API requests carry the id so usage can
  be counted. No location, photos, email or typed text is sent.
- Android: turning analytics off, or deleting the account, discards queued events and asks
  the server to erase the device's data.
- Update the in-app analytics explanation and the Play Data safety notes.

## 1.0.5 — 2026-10-08 (build code 6)

- Admin CMS: add a **Usage analysis** page (`/admin/analytics`) with an overview
  (active and anonymous devices, accounts, events, API calls), ranked accounts and
  devices with search, sort and paging, and a detail view for any account or device
  showing its API use by route and day, what it did, and a timeline that includes
  activity from before the account signed in.
- Forward the read-only analysis routes through the CMS proxy.

## 1.0.4 — 2026-10-08 (build code 5)

- Worker: add behaviour analytics that work without an account. Apps register a
  random device id with device details and send allowlisted events through
  `POST /v1/analytics/batch`; `DELETE /v1/analytics/device` erases a device.
- Worker: count API calls per day by route for each signed-in account and each
  device that sends `x-device-id`.
- Worker: add admin analysis endpoints under `/v1/admin/analytics/` (overview, ranked
  accounts and devices, and per-account and per-device detail with timelines).
- Add D1 migration `0010_device_analytics_and_api_usage.sql`. **Apply it with
  `wrangler d1 migrations apply RULES_DB --remote` before deploying the Worker.**
- Delete analytics after 90 days, and when an account is deleted. Update the
  privacy policy. Move shared HTTP helpers into `http.ts`.
- The apps do not send these events yet; Android and iOS instrumentation follow.

## 1.0.3 — 2026-10-08 (build code 4)

- Record the Git workflow in `AGENTS.md`: commit directly to `main` and leave
  Claude out of commit messages. No application changes.

## 1.0.2 — 2026-10-08 (build code 3)

- Fix the new Checks workflow: install `tools/requirements.txt` before running the
  Python tool tests, which need BeautifulSoup.

## 1.0.1 — 2026-10-08 (build code 2)

- Add password reset: **Forgot password?** on both sign-in screens opens a web
  flow with a 1-hour, single-use emailed link that sets a new password, ends all
  sessions and confirms the email. Add signed-in `POST /v1/me/password` and
  `POST /v1/auth/logout-all` (API only; no in-app screen yet).
- Throttle failed sign-ins, sign-ups, verification resends, reset requests and
  feedback. Unknown emails now take as long as wrong passwords at sign-in, and the
  rules-ingest token is compared in constant time.
- Add D1 migration `0009_password_reset_and_rate_limits.sql`. **Apply it with
  `wrangler d1 migrations apply RULES_DB --remote` before deploying the Worker.**
- Show the API version at `/__health`; keep the Worker `package.json` in step with
  `version.properties`; add `server/fishial-proxy/README.md`.
- Remove the unused FastAPI scaffold in `backend/`; the Cloudflare Worker is the
  backend. Update the privacy policy for reset emails and hashed abuse counters.

## 1.0.0 — 2026-10-07 (build code 1)

- Preserve the existing application code at Git tag `v1.0.0`.
- Establish shared version tracking and require a version bump for future
  changes and commits.
- The previously submitted Google Play bundle remains 0.1 (version code 1).
  Future uploads must use a higher build code.
