# THOR: THE NINE REALMS
### An Asgardian Multimedia Experience for YouTube

YouTube, reimagined as **Heimdall's archive of Midgard**. It has an editorial
serif-and-gold design system, a storm-lit sky behind every page, Bifrost
transitions between realms, a hammer that carries your commands, a small
Odinson who keeps you company, and a set of personal tools: notes, collections,
a queue and a sleep timer. Everything is kept in your own browser.

![Home](docs/screens/01-home.webp)

| | |
|---|---|
| ![All-Father's Council](docs/screens/02-council.webp) | ![Heimdall's Sight](docs/screens/03-sight.webp) |
| ![Mjolnir launcher](docs/screens/06-mjolnir.webp) | ![Watch page](docs/screens/08-watch.webp) |
| ![Yggdrasil map (Stormbreaker transition mid-swing)](docs/screens/05-yggdrasil-stormbreaker-transition.webp) | ![Channel](docs/screens/09-channel.webp) |

---

## 1 · Install

It ships as two pieces. Each works alone, and together they give the full
experience.

| Piece | File | What it gives you |
|---|---|---|
| **Theme** (Stylus) | `dist/nine-realms.user.css` | The whole visual redesign: colours, type, every YouTube surface. Pure CSS. |
| **Experience** (Tampermonkey) | `dist/nine-realms.user.js` | Art, the Living Storm, boot sequence, Bifrost, Mjolnir, the companion, the eight realms, all tools and secrets. **It also contains the theme**, so Stylus is optional. |

**Recommended: the userscript only.**
1. Install [Tampermonkey](https://www.tampermonkey.net/) (Chrome, Edge, Firefox,
   Safari).
2. Open `dist/nine-realms.user.js` in Tampermonkey (Dashboard › `+` › paste, or
   drag the file in) and save.
3. Chrome and Edge 138+: enable *Allow User Scripts* for Tampermonkey in the
   browser's extension details.
4. Reload YouTube. A short (skippable) opening plays once per session, then a
   four-step introduction.

**Optional: Stylus as well.** Install `dist/nine-realms.user.css` with
[Stylus](https://github.com/openstyles/stylus) if you want the theme to keep
working while the userscript is disabled, or want Stylus's colour pickers for
gold, stormlight, grain and radius. When both are installed, the userscript
detects the Stylus sheet and removes its own bundled copy, so the theme is
never applied twice. Note that **realm (environment) switching needs the
userscript**, because CSS alone cannot read your choice.

No account, credentials, cookies or tokens are ever requested or read. The
script uses `@grant none`, runs only on `www.youtube.com`, never inside frames,
and stores everything in `localStorage` under keys that begin with `ninerealms.`

---

## 2 · What it does

### The realms (navigation)
Every section is announced by its realm, with the ordinary name always beside
it.

| YouTube | Realm |
|---|---|
| Home | **Asgard**, the Golden Realm |
| Subscriptions | **Midgard**, realm of mortals |
| Watch Later | **Valhalla**, hall of awaiting legends |
| History | **Mimir's Well** |
| Playlists & Library | **The Royal Archives** |
| Search | **Heimdall's Sight** |
| Shorts | **The Crossroads** |
| Watch page | **Hlidskjalf**, the High Seat |
| Settings | **The All-Father's Council** |

Moving between them runs a brief **Bifrost** shimmer along the top of the page
(it never blocks anything). **Yggdrasil** (`Alt+Y`) is an accessible map of the
World Tree with nine realm nodes, Valhalla and the Council. Arrow keys move
spatially and Enter travels.

### The Living Storm
A WebGL sky of slow cloud, distant worlds and drifting Uru motes behind every
page.
- **Three intensities:** Calm, Atmospheric (the default) and Cinematic.
- **Gentle lightning:** it lives *inside* the clouds, rising over at least
  150 ms, fading over at least a second, and never closer than 6 s apart. It
  never strobes, and you can switch it off.
- **Aware of what you're doing:** it goes quiet while a video plays and pauses
  completely when the tab is hidden.
- **Performance tiers:** Radiant, Balanced and Frugal (render scale and frame
  cap). It falls back to a Canvas-2D sky when WebGL is unavailable, and is off
  entirely under *reduce motion* or in the Mortal Physician realm.

### Eight realms of presentation (Council › Realm)
1. **Golden Realm:** Asgard at the hour of gold (the default).
2. **God of Thunder:** the storm comes forward.
3. **Journey Into Mystery:** night-printed, primary colours, the comic Thor.
4. **The Unworthy:** cold steel, no gold, an axe instead.
5. **The Mortal Physician:** minimal and fast, with no storm and no art (the
   low-power mode).
6. **Casket of Ancient Winters:** rime and pale light.
7. **The Last King:** *sealed; earn it.*
8. **The Last God:** *sealed; name it.*

### The characters
- **The hero (Home):** one of your three cinematic Thors, layered so the cape
  sways and the metal catches light. It greets you by time of day and tells you
  which god your weekday is named for.
- **Mjolnir (bottom-left):** your command launcher. Click it, or focus it and
  press ↑, and six commands rise from the hammer. Rarely, as you reach for it,
  it slides aside; if you catch it anyway, you're worthy. This can be switched
  off.
- **Stormbreaker:** the axe sweeps across the screen as the transition into
  cinema mode, realm changes and the map.
- **The companion (bottom-right):** chibi Thor, with moods for rest, point,
  sad, Loki, nap, celebrate, bewildered and longing. He reacts sparingly to
  what you do and naps if you watch for a long time. You can drag him, resize
  him, move him to the other side, silence him or dismiss him.
- **The Council header:** comic-style Thor over the inpainted panel backdrop.

### Tools
| | |
|---|---|
| **Heimdall's Sight** `Alt+K` | A command palette that searches YouTube, your notes, your history and your collections, and runs every command. |
| **The Book of the Odinson** `Alt+J` | A journal of timestamped notes (*inscriptions*) and bookmarks, plus Mimir's Well (recently opened), the Royal Archives and the Queue. It has search and category filters, and exports and imports JSON. |
| **Hlidskjalf console** (watch page) | Speed presets, note composer, bookmark, archive, cinema and Odinsleep. Notes appear as marks on the progress bar. |
| **Royal Archives** `Alt+Q` | Local collections with tags, plus a play queue (`Alt+Shift+N` plays the next). |
| **Odinsleep** `Alt+Z` | A sleep timer: after this video, in N minutes, or at a set time. It fades the volume over 8 s, then pauses and veils the page. |
| **Ginnungagap** `Alt+C` | Cinema mode: everything around the video falls into the void. |
| **Casket of Ancient Winters** `Alt+X` | A preset that strips out all motion and noise. |
| **Warriors Three** (Home and Subscriptions) | Feed lenses with transparent keyword rules: **Fandral** (adventure and entertainment), **Hogun** (quiet, focused, instructive) and **Volstagg** (30 minutes or more). The bar always shows how many items are hidden. |
| **Channel mute** | From a thumbnail's hover chip, or the Council › Midgard list. |
| **Worthiness** | 21 achievements, nine of them secret. |
| **Navigation protection** | Leaving or navigating away asks first while an unsaved note is open. |

### Keyboard (all rebindable in Council › Access & keys)
| Keys | Action | Keys | Action |
|---|---|---|---|
| `Alt+K` | Heimdall's Sight | `Alt+C` | Cinema (Ginnungagap) |
| `Alt+O` | Council (settings) | `Alt+X` | Casket of Ancient Winters |
| `Alt+J` | Book of the Odinson | `Alt+Z` | Odinsleep timer |
| `Alt+Y` | Yggdrasil map | `Alt+H` | Show/hide character art |
| `Alt+N` | Note at current time | `Alt+.` / `Alt+,` | Faster / slower |
| `Alt+B` | Bookmark current time | `Alt+Q` | Archive / queue this video |
| `Alt+Shift+N` | Play next in queue | `Alt+Shift+0` | **Ordinary YouTube** on/off |

On macOS, `Alt` is `Option`. Shortcuts never fire while you're typing.

### Secrets
There are plenty. See **[docs/LORE.md](docs/LORE.md)** for the lore behind
each one and how to find it, but it's more fun to stumble on them first.

---

## 3 · Configuration
Everything is in **the All-Father's Council** (`Alt+O`, the Mjolnir menu, or
“Council” in Heimdall's Sight), and every change applies immediately. Its tabs are Realm,
Characters, Midgard (feed), Hlidskjalf (viewing), Access & keys, Worthiness,
Secrets, Recovery and Credits.

**Accessibility:**
- The motion setting can be *auto* (follows the OS reduce-motion preference),
  *full*, *reduced* or *off*.
- *Plain type* swaps the display serifs for a system face.
- There is a high-contrast mode.
- All dialogs trap focus and close with Esc.
- Every control is keyboard-reachable, with visible focus rings.
- Decorative art is `aria-hidden`, and ravens are announced politely.

**Asset hosting (optional, advanced):** the artwork is embedded in the
userscript (about 0.8 MB of WebP), so it works with nothing else installed. You
can point *Council › Characters › Asset base URL* at your own https copy of
`dist/assets/` instead. *This path is implemented but was not tested against a
real host; YouTube's content-security policy could block some hosts. If the art
disappears, clear the field.*

---

## 4 · Recovery: getting ordinary YouTube back
From gentlest to strongest:
1. **`Alt+Shift+0`:** Ordinary YouTube. Everything is removed until you press
   it again. Your data is kept.
2. **`?tn-safe`:** add it to any YouTube address (or `#tn-safe`), and the
   userscript does nothing at all on that load.
3. **Council › Recovery › Reset settings:** your notes and collections are kept.
4. **The Destroyer** (Council › Recovery, or type *destroyer* into Heimdall's
   Sight): type `DESTROYER` to confirm. This erases every Nine Realms key from
   this browser and reloads. YouTube's own data is never touched.
5. **Disable the script** in Tampermonkey and the style in Stylus. This always
   restores YouTube completely.

Export first (Council › Recovery › Export) if you want to keep your records.

---

## 5 · Troubleshooting
| Symptom | Fix |
|---|---|
| Nothing changes | Check that Tampermonkey shows the script as enabled for youtube.com. On Chrome and Edge 138+, enable *Allow User Scripts*. Hard-reload. |
| Theme applies but no storm or art | The userscript isn't running (theme from Stylus only). See above. |
| Theme looks doubled or too dark | Shouldn't happen (the sentinel dedupes it). Update both pieces to the same version. |
| A YouTube area looks unstyled | YouTube ships UI experiments constantly. Note the area and send a screenshot; meanwhile `Alt+Shift+0` restores it. |
| Page feels heavy | Council › Realm › Performance › *Frugal*, or the Mortal Physician realm, or switch the storm off. |
| Laptop fan spins | Storm intensity *Calm* plus *Frugal* caps it at 20 fps and a quarter resolution, and it stops entirely during playback. |
| Lost a shortcut to a browser or extension conflict | Rebind it in Council › Access & keys. |
| Companion is in the way | Drag him, change the side or size, or dismiss him (Council › Characters). |
| Anything else | Council › Recovery › Diagnostics lists the version, realm, renderer and modules. Then `?tn-safe` to confirm it's this script. |

## 6 · Performance notes
- The storm renders at 28–62% resolution with a 20, 30 or 60 fps cap. It idles
  during video playback and stops when the tab is hidden.
- On teardown, every loop, timer and observer is cancelled and the WebGL
  context is released (`WEBGL_lose_context`).
- The DOM observer watches only `ytd-app`, ignores the player and its own
  nodes, and is debounced. Mounting is idempotent across YouTube's SPA
  navigation, and a guard prevents duplicate instances.
- The theme is injected at `document-start` with `html[dark]` forced, so there
  is no flash of white YouTube. The opening sequence never delays the page: it
  sits above the page, skips on any key or click, and has a hard 2.6 s ceiling.
- The YouTube video's pixels are never filtered, tinted or covered.

---

## 7 · Test report (honest)

**Live YouTube (desktop Chromium 1440×900, signed out, headless):**
- These loaded with **no page errors**: home, search, watch, channel, and SPA
  navigation from channel back to home.
- After SPA navigation there is exactly one hero, one storm canvas and two
  style sheets, so there is no duplication.
- These were exercised and screenshotted: the boot sequence (Odinsleep
  variant), hero, Warriors Three bar, Council (all nine tabs listed; Realm and
  Recovery viewed), Heimdall's Sight, Book, Yggdrasil (with Stormbreaker
  transition), Mjolnir menu, companion, ravens and the watch console.
- Bugs found and fixed during testing:
  - Mjolnir's menu items stacked on one spot, because CSS custom properties
    weren't being set. Fixed.
  - A YouTube feed-nudge card stayed grey. Fixed.
  - Two notifications shared a title. Fixed.
  - The userscript ran inside iframes under the test harness. Now guarded.
- **Not verified live:**
  - *Video playback on live YouTube.* In 1.0.0 I put the blank player down to
    YouTube's bot check. **That was wrong**: it was a theme bug (see the
    changelog). The fix is verified against a faithful copy of YouTube's player
    layout, but live re-testing was blocked by YouTube's captcha.
  - *Signed-in surfaces:* subscriptions, notifications, comments posting,
    Studio links.
  - *Shorts, playlists, Watch Later and History pages.*
  - *Firefox and Safari.*
  - Further live runs were stopped by YouTube's rate-limit captcha.

**Offline functional suite** (`tools/test/`, a YouTube-shaped mock page with a
real WebM in the player; 41 checks, all passing):
- **Boot:** shows once per session and is gone within 3.5 s.
- **Rendering:** hero, brand, forced dark, WebGL storm (verified via
  diagnostics) and the Canvas-2D fallback with WebGL disabled.
- **Feed:** Warriors Three filtering and restore.
- **Eggs:** 83, 337, Throg (summon and catch), goats, Loki, Blake (on and off),
  and King Thor via Sight.
- **Realms:** switching to Thunder, Blake and Golden.
- **Watch tools:** watch-page detection, playback, speed shortcut, note
  composer and its navigation guard, note and bookmark saved to storage,
  progress marks, Odinsleep timer, cinema on and off.
- **SPA:** mounting and unmounting with no duplicates.
- **Recovery:** ordinary mode on and off, `?tn-safe`, the Destroyer wipe, and
  JSON export (contains no email or account data).
- **Reduced motion:** storm off, no boot.
- Two bugs this suite found have been fixed:
  - Keys typed straight after `Alt+K` could be lost before the palette took
    focus.
  - Throg couldn't be summoned on demand.
- The 41 checks are counted after the last change: 32 in `mock.js` and 9 in
  `eggs.js`.

**Static checks:** `node --check` and ESLint `no-undef` (0 errors; a few unused-parameter warnings).

**Known limitations:**
- YouTube changes its markup often, and new UI experiments may appear unstyled
  until the selectors are updated.
- The comic Thor cut-out has a small hand-tuned gap where a caption box
  overlapped the original panel.
- The hero art positions (and the metal/cape layer offsets) are tuned for
  ≥1280 px widths. Below 1000 px the figure moves behind the greeting, faded.
  Narrow and mobile layouts were not visually tested.
- SFX (goat hooves) is synthesized and off by default; there is no other
  audio.
- Collections and the queue are local to this browser. They are *not* YouTube
  playlists, and they don't sync between devices (use Export/Import).
- Environment selection is not possible from Stylus alone.

---

## Changelog
- **1.0.1**
  - **Fixed: videos only visible in fullscreen.** The theme re-positioned
    YouTube's `#player-container`, which collapsed the player beneath an empty
    frame. The same bug and fix apply to BOOSTERVISION.
  - **Fixed: the companion, Mjolnir, ravens and the Odinsleep pill stayed on
    screen in fullscreen** and covered the player controls (e.g. quality). All of
    them are now removed during fullscreen.
  - Added `@updateURL` so Tampermonkey and Stylus can update automatically.

## 8 · Repository layout
```
nine-realms/
├─ dist/                     ← install these
│  ├─ nine-realms.user.js    userscript (theme + components + assets embedded)
│  ├─ nine-realms.user.css   Stylus theme
│  └─ assets/                extracted art (WebP), emblem.svg, manifest.json
├─ src/
│  ├─ nine-realms.user.css   theme source (tokens, 8 realms, every YouTube surface)
│  ├─ components.css         the script's own UI
│  └─ js/00-core … 14-main   userscript modules, concatenated in order
│       (core, config, assets, shell/router/boot, storm shader, UI kit, art,
│        weapons, companion, data, watch, feed, eggs, panels, main)
├─ assets/source/            your 12 original images (unaltered)
├─ assets/extracted/         layered cut-outs from tools/extract_assets.py
├─ tools/
│  ├─ extract_assets.py      background removal, layers, masks, emblem trace
│  ├─ build.py               bundles dist/
│  └─ test/                  offline functional tests
└─ docs/  LORE.md · screens/
```
To rebuild: `python3 tools/extract_assets.py` (needs `rembg`, `opencv-python`,
`pillow` and `numpy`; first run downloads the ISNet model), then
`python3 tools/build.py`.

---

## 9 · Credits & rights
**The artwork is yours, not mine.** Every image of Thor, Mjolnir and
Stormbreaker comes from the twelve images you supplied. They were cut out,
layered and masked (background removal, cape and metal layers, crack layers),
never redrawn or replaced. The original credit lines are preserved and shown in
Council › Credits:
- **Comic Thor:** signed *GuiPalomino 2015*.
- **Mjolnir and Stormbreaker sheets:** carry their *© Marvel Cinematic Universe*
  rights lines.
- **Cinematic Thor images:** film-likeness renders as supplied; their makers
  were not named in the files. Thor, Mjolnir, Stormbreaker and all related
  characters are © Marvel.
- **The chibi Thor & Loki drawings and the illustrated Mjolnir:** fan art as
  supplied; the original artists were not named in the files. If you know them,
  add them to the credits pane in `src/js/13-panels.js`.
- **The emblem:** a vector trace of your emblem image.

This is a personal, non-commercial fan customization for your own browser. The
**code** is MIT-licensed. The **artwork** is not, and belongs to its creators.

**Original to this project** (not from the supplied images):
- The Skyforge sigil for #337, a new mark that is *not* the Korbinite
  insignia.
- The raven, goat and frog silhouettes.
- The World Tree glyph and map.
- The Odinsleep eye, the UI icon set, and the lightning and Kirby-krackle
  generators.
- The King Thor and Last God palettes.
- All dialogue and lore text, written in my own words. Fonts are Cinzel,
  Cormorant Garamond and Manrope (SIL OFL, via Google Fonts).
