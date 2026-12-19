# TransPhoto Kharkiv — Liquid Glass Redesign

[![Live Demo](https://img.shields.io/badge/Live%20Demo-transphoto.org%2Fcity%2F101-3b7dc1?style=for-the-badge)](https://transphoto.org/city/101/)
[![Languages](https://img.shields.io/badge/i18n-25%20Languages-059669?style=for-the-badge)](#internationalization)
[![Zero Dependencies](https://img.shields.io/badge/Runtime-Vanilla%20JS%20%2B%20CSS3-141414?style=for-the-badge)](#architecture)
[![License: MIT](https://img.shields.io/badge/License-MIT-6b7280?style=for-the-badge)](LICENSE)

A complete, opt-in **Liquid Glass UI overhaul** for the [Kharkiv city page on TransPhoto.org](https://transphoto.org/city/101/) — engineered entirely within the strict constraints of a legacy PHP community website with **zero backend access**, a hard **65,535-byte MySQL `TEXT` payload ceiling**, and a **3-byte MySQL `utf8` charset**.

---

## Preview

### Desktop — Light Mode & Dark Mode

| Light Mode | Dark Mode |
| :---: | :---: |
| ![Desktop Light Mode](docs/screenshots/desktop-light.png) | ![Desktop Dark Mode](docs/screenshots/desktop-dark.png) |

### Mobile Responsive Layout (`390×844`)

<p align="center">
  <img src="docs/screenshots/mobile-light.png" alt="Mobile Light Mode" width="320" />
</p>

---

## The Engineering Challenge

TransPhoto (`transphoto.org`) is a large public-transit photography database built on a traditional server-rendered table layout. City editors have access to a single editable HTML field (`#info_ru`) and custom static pages (`/page/<id>/`), both subject to strict platform limits:

- **No backend / build host:** Everything (HTML, CSS, JavaScript, SVG art) must live inside TransPhoto's database fields.
- **65,535-byte MySQL `TEXT` ceiling:** Payloads larger than 65,535 UTF-8 bytes (after `POST` CRLF expansion) are silently truncated by the database.
- **3-byte `utf8` encoding (no `utf8mb4`):** Any 4-byte Unicode character (`> U+FFFF`, such as standard emoji) is corrupted into `?` on save.
- **Multi-role & multi-language DOM:** The page renders differently for visitors vs. city editors (extra moderation buttons) and across **25 interface languages**, plus native Light/Dark themes and seasonal site overlays (e.g., New Year garland).
- **Low-end GPU performance:** Heavy `backdrop-filter` animations and layout-thrashing accordions must be avoided to keep scrolling smooth at 60 FPS even on legacy GPUs (tested on an NVIDIA GTX 550 Ti).

---

## Architecture

To break past the single-field size ceiling while keeping Classic mode completely untouched, the redesign uses a **two-stage modular loader architecture**:

```mermaid
flowchart LR
    A["/city/101/ (#info_ru)\n3.5 KB Loader + Leaflet Map"] -->|"Classic mode\n(default)"| B["0 Extra Requests\nNative UI + Opt-in Pill"]
    A -->|"Modern mode\n(localStorage flag)"| C{"Role & Cache\nCheck"}
    C -->|"Visitor (cached)"| D["Instant Render\nlocalStorage SWR Cache"]
    D -->|"Background refresh\nif >10 min old"| E["/page/687/\nSelf-Contained Bundle"]
    C -->|"City Editor / Cold"| E
    E --> F["Expand CSS Macros\n& Transform DOM"]
```

- **Zero overhead for Classic users:** When the redesign is off, `#info_ru` only mounts a localized `"Alternative design"` toggle pill above the page metadata — zero network calls.
- **Stale-While-Revalidate (SWR) caching:** Regular visitors get an instant render from `localStorage` (`at_lg_cache_687`) with silent background refreshes; city editors fetch fresh updates automatically.
- **Non-destructive DOM transformation:** Preserves native TransPhoto forms, search endpoints, favorite-city controls, editor moderation tools, and the embedded Leaflet map verbatim.

---

## Key Features

- **Liquid Glass Visual System:** Layered translucent surfaces, inner specular edge highlights, zero harsh outlines, blurred full-resolution hero backdrop derived from the page's random photo, and pure neutral gray Light (`#f2f2f2`) / Dark (`#121212`) palettes honoring TransPhoto's signature accent blue (`#2f649a` / `#3b7dc1`).
- **Spring-Animated Navigation & Unified Home Feed:**
  - Segmented tab bar with a hardware-accelerated sliding pill indicator (`translate3d` + `cubic-bezier`) and 6 organized tabs (`Home`, `Depots`, `Quick Search`, `Chronology`, `Photo Galleries`, `Other`).
  - Single-row 6-card `16:9` photo strip with asynchronous `/photo/<pid>/` metadata enrichment cached in `sessionStorage`.
  - Zero-reflow depot accordions featuring custom-vectorized **Kharkiv transit emblems** (`ТРАМВАЙ`, `ТРОЛЕЙБУС`, `МЕТРОПОЛІТЕН` — stored in [`assets/logos/`](assets/logos/)) styled as debossed marks.
- **Internationalization (25 Languages):** Detects `<html lang>` dynamically, ships localized UI chrome for all 25 TransPhoto languages, and extracts section titles, editor/comment labels, and photo metadata directly from the localized DOM.
- **Full Mobile Support (`≤768px`):** Animated collapsible burger drawer for TransPhoto's top menu bar, sticky floating tab bar driven by passive `scroll` + `requestAnimationFrame`, cardified depot and chronology tables, and zero horizontal overflow.
- **Seasonal Winter / New Year Suite:**
  - Seamless compatibility with TransPhoto's seasonal `.tp-header-frame` garland wrapper.
  - Adapted 3-layer CSS parallax snowfall (reusing TransPhoto's official sprite textures with zero JS animation loops) across the header and hero in both themes, extending down through the page body in Dark mode.
  - Crisp organic vector SVG snow caps on hero controls and photo cards, controlled by a **3-state rounded-square snowflake toggle** (`Caps + Snowfall` → `Caps Only` → `Off`, persisted in `localStorage`).
  - Unobtrusive per-visit dismissal button (`✕ Hide`) on the top ad banner that collapses the `170px` gap cleanly.

---

## Build & Validation Pipeline

The standalone Node.js build script ([`scripts/build.js`](scripts/build.js)) compiles the readable source into deployment-ready HTML artifacts with zero external build dependencies:

1. **Lossless CSS Compression:** Shortens custom properties (`--at-*` → 2-char tokens) and compresses repeated CSS rules via a `$a..$Z` macro dictionary with automatic **round-trip equality verification** and balanced-brace checks.
2. **Safe JS Minification:** Strips comments and whitespace outside string/regex literals while keeping `node --check` syntax validation green.
3. **Database Safety Guards:** Enforces `0` UTF-16 surrogates (3-byte MySQL `utf8` safety), verifies exact `CRLF` byte budgets below `65,535`, and prints an **FNV-1a 32-bit checksum** for bit-for-bit deployment verification.

### Usage

```bash
# Requires Node.js 18+ (no npm packages required)
npm run build
```

Build output:
- `dist/info_ru.html` — Map script + 3.5 KB SWR loader (`~13.6 KB` CRLF) for `/city/101/`
- `dist/static_design_page.html` — Compact Liquid Glass bundle (`~61.2 KB` CRLF, `~4.3 KB` headroom under the 65 KB limit) for `/page/687/`

---

## Project Structure

```text
├── src/
│   └── info_ru.src.html           # Readable source (map + Liquid Glass styles & logic)
├── scripts/
│   └── build.js                   # Zero-dependency bundler, CSS macro compressor & validator
├── dist/
│   ├── info_ru.html               # Compiled city-page loader
│   └── static_design_page.html    # Compiled static-page module bundle
├── assets/
│   └── logos/                     # Custom vectorized Kharkiv transit emblems (SVG)
├── docs/
│   └── screenshots/               # Light, Dark, and Mobile screenshots
├── package.json
└── LICENSE
```

---

## Related Project

- [**Kharkiv Transport GeoGuessr & TimeGuessr**](https://github.com/bltmf/kharkiv-transport-geoguessr) — a zero-backend live multiplayer geolocation & historical photo guessing game built on the same TransPhoto static-page platform ([play live on TransPhoto `/page/688/`](https://transphoto.org/page/688/)).

---

## License

[MIT](LICENSE) © 2026 bltmf
