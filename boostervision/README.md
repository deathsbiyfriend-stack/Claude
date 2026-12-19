# BOOSTERVISION: the Booster Gold Network for YouTube

> *"The only network broadcasting across five centuries."*

BOOSTERVISION turns YouTube into a 25th-century broadcast network commissioned by Booster Gold. It has a midnight-navy and metallic-gold design system, the supplied illustrations used as layered and animated characters, a temporal-corridor background, a control room, a command palette, a local lineup (queue), timestamped notes, cinema and focus modes, a floating player and viewing statistics.

![Broadcast deck](docs/screens/02-broadcast-deck.jpg)

| | |
|---|---|
| ![Intro](docs/screens/01-transmission-intro.jpg) | ![Search](docs/screens/03-archive-desk-search.jpg) |
| ![Watch](docs/screens/04-screening-room-chronomark.jpg) | ![Control Room](docs/screens/05-control-room.jpg) |

*These screenshots come from a logged-out, headless browser on live YouTube. In this sandbox YouTube shows "confirm you're not a bot" in place of video playback. That message doesn't appear in a normal signed-in browser.*

---

## 1 · Installation (about 2 minutes)

| File | What it is | Install with |
|---|---|---|
| `dist/boostervision.user.js` | The full experience: theme, artwork (embedded), motion and tools | **Tampermonkey** (Chrome, Edge, Firefox, Safari) |
| `dist/boostervision.user.css` | The visual theme on its own, with no JavaScript | **Stylus** |

Each file can be installed on its own:

* **Userscript only (recommended).** It contains its own copy of the theme and injects it.
* **Stylus only.** You get the full visual redesign (colours, metal, typography, every page). You don't get the character art, animation or tools.
* **Both.** The userscript detects the Stylus theme (through a `--bv-stylus` sentinel) and removes its own duplicate copy, so the CSS is never applied twice. Use this if you prefer to tweak the theme's `@var` options in Stylus.

### Tampermonkey
1. Install Tampermonkey. In Chrome/Edge, turn on **Developer mode** on the extensions page, or **Allow user scripts** in Tampermonkey's details, because MV3 requires it.
2. Tampermonkey › *Create a new script…*, delete the template, paste the whole of `dist/boostervision.user.js`, then **File › Save**.
   *Alternative:* drag the file onto the browser window, or use *Utilities › Import from file*.
3. Reload YouTube.

### Stylus
1. Install Stylus.
2. *Manage › Write new style*, then paste `dist/boostervision.user.css`. Stylus recognises the `==UserStyle==` header and offers **Install style**.
3. Optional: *Options (⚙)* exposes the colours, grain, halftone and corner-cut variables.

**Account note.** Nothing asks for or stores credentials, tokens or cookies. Your email address is not used anywhere in the code. All data stays in `localStorage` for youtube.com in your browser.

---

## 2 · Artwork & asset hosting

The supplied illustrations were processed into transparent, tightly cropped WebP layers. Background removal was done for real; you can see the results in `assets/extracted/` and `docs/screens/00-extracted-assets.jpg`.

| Asset | Source | Use |
|---|---|---|
| `hero-thumbsup` (+ `-head`, `-gold`) | thumbs-up portrait | Home host; achievement portraits |
| `hero-alarm` (+ `-gold`) | dramatic "uh-oh" pose | Anomaly states (offline, unavailable video, no results); History cameo |
| `pose-arms`, `pose-stand`, `pose-back` (+ `-gold`) | three poses from the model sheet | Selectable home host; page cameos |
| `chibi` | chibi illustration | Desk companion |
| `insignia.svg` | vectorised from the banner | Logo, boot sequence, background particles, holograms |
| `credit-modelsheet`, `credit-chibi` | the artists' marks from the source images | Shown in *Control Room › About* |

**Layers for animation.** There are no stretched whole images. Each figure is rendered as stacked layers:
* **Base art**
* **Head layer.** A feathered cut-out at the neck that tilts on its own pivot.
* **Gold mask.** Extracted from the gold and yellow pixels of the armor and visor, so the light sweep moves **only across the metal**.
* **Cobalt rim light.** Masked by the figure's own alpha.
* **Gauntlet energy bloom and sparkles.** Placed at anchor points measured on each pose.

**Hosting.** You don't need to host anything. The userscript embeds every asset as base64 WebP (about 600 KB of the 973 KB file) and turns them into `blob:` URLs when the page loads. To keep the script small, you can host `dist/assets/` yourself (for example on GitHub Pages or any static host) and enter that URL in *Control Room › About › Asset host*. If an asset fails to load, its element hides cleanly instead of showing a broken image.

### Reproducible pipeline
```bash
pip install pillow numpy scipy
python3 tools/extract_assets.py   # source JPEGs → assets/extracted/*.webp|png, insignia.svg, manifest.json
python3 tools/build.py            # → dist/boostervision.user.js (+ .user.css, dist/assets/)
```
The method is deterministic and uses no machine learning. In order:
1. Flood-fill from the border to find near-white "paper" that touches the edge. White inside the ink lines (highlights, teeth, sparkles) is untouched.
2. Un-blend the edge band against white (colour-to-alpha), which removes white halos.
3. Feather by 0.6 px.
4. Split the model sheet into its poses using connected components.
5. Use HSL classification for the gold masks.
6. Vectorise the insignia by measuring the chevron's corners and the star's centre, radius and rotation from the pixel mask.

---

## 3 · Features

### Identity
* **BOOSTERVISION brand.** A vector insignia with a gold sheen and the wordmark "NETWORK · EST. 2462". An **ON AIR** chip shows your local time with the year set 436 years ahead.
* **Design system.** Midnight navy, Booster blue, cobalt, metallic gold, signature yellow, champagne, ivory and obsidian. Gold is drawn with multi-stop gradients, so it reads as metal rather than flat yellow. Corners are cut at angles taken from the insignia instead of rounded. Type is Syncopate (display), Chakra Petch (UI) and Roboto (reading). Film grain and halftone are applied only to the edges.
* **Every surface.** Masthead, search console, sidebar, chips, thumbnails (metal hairline and hover sheen), time badges, watched bars, watch page (gilded player frame, "case-file" description), comments ("fan-mail desk"), channel pages, search, Shorts, playlists, menus, dialogs, tooltips, notifications, snackbars, settings, skeleton loaders, spinners, progress bars, scrollbars and empty states. The script also switches YouTube to its own dark colour set, so components the theme doesn't name are still readable.

### The host & motion
* **Home: Broadcast Deck.** A greeting that depends on the time of day, live stats (time watched today, lineup size, chronomarks), quick actions, a holographic insignia, light rays, a receding grid, cursor parallax, and a sponsor ticker of fictional ads (*GOLDSTAR™ Visor Polish*, *Paradox-Proof Mutual*…). The host can breathe, tilt his head, catch light on his armor and flare his gauntlet. You can choose the pose, rotate poses per visit, make the deck compact, or turn it off.
* **Page cameos.** These appear only when there's a genuinely empty side gutter (they measure the layout, so they never cover content). Search shows *Archive Desk*, Subscriptions *Your Sponsors*, channels *Talent Profile* and History the *Temporal Log*.
* **Achievements.** The thumbs-up portrait appears when you like a video, subscribe, set a chronomark, watch your first video of the day, or reach each hour of watch time. The alarm pose appears when you go offline, a video is unavailable, or a search finds nothing.
* **Chibi companion.** You can drag it and it remembers where you put it. It hops when hovered and gives quips about searches, likes, completions and settings. It falls asleep after 4 minutes idle. Double-click it to open the Control Room.
* **GLINT.** The Control Room's assistant drone. *Note: GLINT is an **original** design made for this project, not a recreation of Skeets.* It has a hex shell and a single cyan lens, and it hosts the panel, the palette and the masthead button.
* **Transmission intro.** Insignia fragments assemble with a light sweep. It's non-blocking (`pointer-events: none`), runs at most once per browser session, lasts no more than 1.5 s, and any key, click or scroll skips it.
* **Temporal corridor.** A canvas background with drifting insignia chevrons, star dust, light streaks and a perspective grid. It's capped at 30 fps with a capped device-pixel ratio, pauses in hidden tabs and (optionally) during playback, and draws a single still frame when motion is reduced.
* **Time-jump transitions.** A beam sweep labelled with the destination (for example *TIME-JUMP › ARCHIVE DESK*) on each navigation inside YouTube.

### Tools (all stored locally)
* **Control Room** (`Alt+B`, the GLINT button, or double-click the chibi). Tabs:
  * *Look:* livery presets, custom accent with a generated metal gradient, per-placement art switches, host pose gallery, motion level, environment intensity, grain and halftone
  * *Feed:* column count, hover lift, hide Shorts, shelves, Mixes, live streams, promoted tiles, chips and sidebar extras, hide watched videos past a percentage, title and channel blocklists (plain text or `/regex/`)
  * *Viewing:* remembered speed, preferred quality, auto-theater, cinema dim level and ambient aura, focus mode, end cards, comments, related videos, floating player size and corner, console, seek-bar marks, lineup autoplay
  * *Archive:* your lineup and chronomarks
  * *Ratings:* statistics
  * *Keys:* shortcut rebinding
  * *About:* export or import a JSON backup, reset, asset host, credits
* **Command palette** (`Alt+K`). Fuzzy search over navigation, modes, liveries, motion levels, speeds, lineup items and chronomarks. Anything else you type becomes "Search YouTube for…".
* **Lineup (personal queue).** Hover any thumbnail and click **+ Lineup**. You can reorder items in the Archive. When a video ends, a 4-second "Up next" toast with **Play now / Cancel** buttons rolls the next item.
* **Chronomarks.** Press `Alt+M` on a video to type a note, then Enter. Marks appear as chips under the player and as gold ticks on the seek bar, and are searchable in the Archive.
* **Broadcast console** under the player: Mark, Lineup, speed, Cinema, Focus, Float.
* **Cinema mode.** Dims everything except the picture (hover anything to bring it back). An ambient aura is sampled from the video frame every 1.5 s.
* **Focus mode.** Removes recommendations, related videos, comments and end screens, and centres the player.
* **Floating player.** When you scroll past the player while it's playing, it docks to a corner of your choice. The × button docks it back for that video.
* **Ratings (statistics).** Today, this session, all time, videos watched, daily streak, a 7-day chart and top channels. Only real playback time is counted, and ads are excluded.

### Keyboard (rebindable)
| Action | Default |
|---|---|
| Control Room | `Alt+B` |
| Command palette | `Alt+K` |
| Chronomark (with note) | `Alt+M` |
| Add current or hovered video to lineup | `Alt+Q` |
| Play next in lineup | `Alt+N` |
| Cinema / Focus / Float | `Alt+C` / `Alt+F` / `Alt+P` |
| Show or hide character art | `Alt+H` |
| Speed ±0.25× | `Alt+.` / `Alt+,` |

All shortcuts require a modifier, so YouTube's own single-key controls (K, J, L, F, M…) keep working. On macOS, `Alt` is `⌥`.

---

## 4 · Engineering notes
* **SPA-aware.** The script listens for `yt-navigate-start/finish`, `yt-page-data-updated` and `popstate`. Every module has an **idempotent `sync()`** that creates, moves or removes its UI, so navigating repeatedly never duplicates anything.
* **One MutationObserver** on `ytd-app`, filtered (it ignores the player's frequent DOM churn and the script's own nodes) and debounced to an idle callback.
* **Trusted Types safe.** YouTube enforces `require-trusted-types-for 'script'`, so the script never uses `innerHTML`. All DOM is built with small `h()` and `svg()` builders.
* **Media tracking.** A single capture-phase listener on `document` handles media events. There are no per-video listeners to leak.
* **Clean-up.** Observers, rAF loops, timers and listeners are released when a module is turned off or its page is left. The canvas context is shrunk to 0×0 and removed when disabled.
* **Accessibility.** Respects `prefers-reduced-motion` (System, Full, Reduced or Off motion levels). The panel is a modal dialog with a focus trap and restores focus when closed. Tabs work with arrow keys; switches use `role="switch"`. The palette is a combobox with `aria-activedescendant`. Toasts are announced politely. Focus rings are gold and visible.
* **Storage.** Writes to `localStorage` keys `boostervision.*` are debounced and flushed on `pagehide`, and sync live across tabs.

## 5 · Known limitations & troubleshooting
* **YouTube changes its markup often.** The theme relies mainly on YouTube's design tokens (`--yt-spec-*`), which change rarely. Specific selectors use both naming schemes YouTube currently mixes (kebab-case `yt-spec-…` and camelCase `ytSpec…`). If a component reverts to stock styling after a YouTube update, the rest keeps working; the affected selector just needs refreshing.
* **Preferred quality** uses the player's `setPlaybackQualityRange`. YouTube may still adapt the quality to your bandwidth.
* **Lineup navigation** loads the next video with a normal page load rather than YouTube's internal router, which has no public API. The intro does not replay.
* **Floating player** resizes YouTube's own player element. If a future player update fights this, turn it off in *Viewing*.
* **Ambient aura** reads pixels from the video. If the browser forbids that for a stream, it falls back to a gold glow.
* **Statistics** count only while the tab is open and the video is playing.
* **Performance mode.** Open the palette and run *Motion: off*. This disables the canvas and all animation, leaving the static design.
* **Nothing appears.** Check that Tampermonkey is enabled for youtube.com, that "Allow user scripts" or Developer mode is on (Chrome MV3), and reload the page. The console should log `BOOSTERVISION 1.0.0 on air from 2462`.
* **Theme applied twice or looks off with Stylus.** Make sure you're using the same version of both files, or disable one.
* **Reset.** *Control Room › About › Reset settings*, or remove the `boostervision.*` keys from `localStorage`.

## Changelog
- **1.0.1**
  - **Fixed: videos only visible in fullscreen.** The theme re-positioned
    YouTube's `#player-container`, which collapsed the player beneath an empty
    gilded frame.
  - GLINT, notifications and the other overlays are now reliably removed in
    fullscreen.
  - Added `@updateURL` for automatic updates.

## 6 · Credits & rights
* Booster Gold, his insignia and the comic illustrations belong to **DC**. The model-sheet poses and the chibi belong to their **respective artists**; their marks are kept and shown in the Control Room. This is a **personal, non-commercial** customization built from artwork you supplied. Don't redistribute the embedded artwork.
* The code, GLINT and all BOOSTERVISION copy (ads, quips, labels) are original to this project. Code licence: MIT.

```
boostervision/
├─ dist/                     ← install these
│  ├─ boostervision.user.js
│  ├─ boostervision.user.css
│  └─ assets/                (optional self-hosting copy)
├─ src/                      ← edit these, then run tools/build.py
│  ├─ boostervision.user.js  (logic; build injects assets + CSS)
│  ├─ boostervision.user.css (Stylus theme, the source of truth)
│  └─ components.css         (userscript-only component styles)
├─ assets/source/            original uploads
├─ assets/extracted/         transparent layers, masks, insignia.svg, manifest.json
├─ tools/extract_assets.py   reproducible asset pipeline
├─ tools/build.py            bundler
└─ docs/screens/             screenshots
```
