<div align="center">

# NoLineLimit Plus

**Local client-side canvas drawing overlay for TradingView Desktop & Web via CDP.**

Fork of [KuroHere/NoLineLimit](https://github.com/KuroHere/NoLineLimit) (MIT) with TradingView-style drawing, trader tools and optional add-ons.

[![Downloads](https://img.shields.io/github/downloads/tuannho0802/NoLineLimit-Plus/total?style=for-the-badge&logo=github&color=089981)](https://github.com/tuannho0802/NoLineLimit-Plus/releases)
[![Latest Release](https://img.shields.io/github/v/release/tuannho0802/NoLineLimit-Plus?style=for-the-badge&logo=github&label=Release&color=2962FF)](https://github.com/tuannho0802/NoLineLimit-Plus/releases/latest)
![License](https://img.shields.io/badge/License-MIT-2962FF?style=for-the-badge)

![Rust](https://img.shields.io/badge/Rust-Stable-CE422B?style=flat-square&logo=rust&logoColor=CE422B)
![JavaScript](https://img.shields.io/badge/JavaScript-Overlay-F7DF1E?style=flat-square&logo=javascript&logoColor=F7DF1E)
![esbuild](https://img.shields.io/badge/esbuild-Bundler-FFCF00?style=flat-square&logo=esbuild&logoColor=FFCF00)
![CDP](https://img.shields.io/badge/CDP-Port%209222-2962FF?style=flat-square&logo=googlechrome&logoColor=60A5FA)
![Drawings](https://img.shields.io/badge/Drawings-%E2%88%9E%20Local%20JSON-089981?style=flat-square)
![Windows](https://img.shields.io/badge/Windows-0078D6?style=flat-square&logo=data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAyNCAyNCIgZmlsbD0iI2ZmZmZmZiI+PHBhdGggZD0iTTAgMy40NDlMOS43NSAyLjF2OS40NTFIMG0xMC45NDktOS42MDJMMjQgMHYxMS40SDEwLjk0OU0wIDEyLjZoOS43NXY5LjQ1MUwwIDIwLjY5OU0xMC45NDkgMTIuNkgyNFYyNGwtMTIuOS0xLjgwMSIvPjwvc3ZnPg==)
![macOS](https://img.shields.io/badge/macOS-000000?style=flat-square&logo=apple&logoColor=white)
![Linux](https://img.shields.io/badge/Linux-FCC624?style=flat-square&logo=linux&logoColor=black)


</div>

---

<div align="center">

<img src="assets/no-more-30-limit.png" alt="No more 30 drawings limit" width="380" />

> *"You've reached the limit of 30 drawings on your chart. Upgrade now."*  
> **Yeah, no thanks.** Keep your lines on your own hard drive instead of someone else's cloud.

</div>

---

## Setup Guide
https://github.com/user-attachments/assets/0ef28c39-309e-409c-8c5a-af0e3975793a

## Features
- **Native Toolbar & Shortcut Sync**: Select tools from TradingView's left drawing bar or favorites bar (and use native shortcuts like `Alt+T`, `Alt+H`, `Alt+F`) to draw directly on the local `<canvas>` overlay.
- **Local Storage & Cloud Template Sync**: Save unlimited drawings per ticker in `tv-drawings.json` and `localStorage`, and sync your saved TradingView drawing templates automatically.
- **Complete TradingView Drawing Suite**:
  - **Lines, Channels & Pitchforks**: Trend lines, rays, extended lines, parallel/flat/disjoint channels, Linear Regression Trend, and Standard/Schiff/Inside Pitchforks.
  - **Fib, Gann & Cycles**: Retracements, extensions, fans, arcs, circles, spirals, wedges, Gann boxes/squares/fans, and time/sine cycles.
  - **Shapes, Harmonic & Elliott Waves**: Geometric shapes, Sector, Path/Brush/Highlighter, XABCD/Cypher/ABCD/Head & Shoulders/Three Drives, and Elliott Wave impulse/correction/combo tools.
  - **Trading, Volume & Measurers**: Long/Short R:R, Position Forecast, Anchored VWAP (with standard deviation bands), Fixed Range & Anchored Volume Profile, Bars Pattern, Ghost Feed, and price/date range measurers.
  - **TradingView-style Settings per drawing**: Style, Text, Coordinates and Visibility (show or hide per timeframe) tabs. Every colour, background and size in the Style tab is what gets drawn, for example:
    - Parallel, flat and disjoint channels move only when you grab one of their two lines, so the chart stays draggable between them; tick **Drag from inside the channel** to grab the background and middle line too.
    - Arrow mark up / down have their own **Arrow** colour, **Length** and **Width**.
    - Price / date ranges keep TradingView's **Automatic colour** (blue, red when pointing down) until you pick your own line and background colours.
    - Bars Pattern and Ghost Feed have **Up bars / Down bars** colours; Comment and Price label have an optional **Border**; unticking **Background** hides the fill on every tool.
    - Drawings saved by older versions keep the look they had.
- **Precision & Desktop Integration**: Weak and Strong Magnet snapping, `Shift` angle and 1-candle horizontal snapping, real-time inline text editing, background tray mode with OS autostart, and an in-app GitHub Releases updater.
- **Local PineScript & Indicator Engine**: Run unlimited local indicators powered by `PineTS`, including built-in (**Trend**, **Volatility**, **Volume**) and community scripts (**Smart Money Concepts / SMC**, **Price Action**, **Community Trend**).
- **QR Share & 2-Way Sync**: Share and synchronize drawings across devices using QR codes backed by Cloudflare Workers + D1/KV.
- **Chart Screenshot Capture**: Export clean chart screenshots with header, watermark, and DOM overlays accurately aligned.
- **Live Chart Sync**: Tracks TradingView's price scale and time axis smoothly across zoom, pan, resize, and timeframe changes (including HTF OHLC anchoring).

## Beta Add-ons (experimental)
Switch them on in the launcher: **Add-ons tab → Beta (experimental)**. All are off by default, and each one opens its settings from the blue **Add-ons** button in the overlay's status bar.
- **Pre-trade checklist**: after you place a Long/Short, a checklist opens for that trade and a `☑ done/total` badge shows on the chart (green complete, amber incomplete, red when a required item is unticked). Trades are tagged `checklist-ok` / `checklist-miss`, so *Trade journal statistics* can compare win rate and average R with and without the checklist. Idea from the TradeDesk journal extension.
- **Timeframe colours**: new drawings take a colour by the chart timeframe (≤5m grey, ≤15m blue, ≤1h green, ≤4h orange, ≤1D red, above purple). Rules, fill and skipped tools are editable. Idea from TradingviewPlus "Auto Timeframe Colors".
- **Quick style keys & copy price**: with drawings selected, `Alt+Shift+L` cycles solid/dashed/dotted and `Alt+Shift+↑/↓` changes the width; `Alt+Shift+C` copies the price under the cursor (rounded to the symbol's tick). Keys can be changed and appear in the Shortcut cheat sheet with its conflict check. Ideas from TradingviewPlus and TV Enhance.

## Download & Run
### Option 1: Prebuilt Binary (Recommended)
1. Download the binary for your OS from [GitHub Releases](https://github.com/tuannho0802/NoLineLimit-Plus/releases/latest):
   - **Windows**: `NoLineLimit.exe`
   - **macOS**: `NoLineLimit-macos-universal` (Apple Silicon + Intel), or `NoLineLimit-macos-arm64` / `NoLineLimit-macos-x86_64`
   - **Linux**: `NoLineLimit-linux-x86_64`
2. Run `NoLineLimit` (on Windows, if TradingView Desktop was already open without remote debugging, click **Restart App** once inside the launcher).

### Option 2: Build from Source
1. Install Rust via [rustup.rs](https://rustup.rs) (or `winget install Rustlang.Rustup` on Windows).
2. Build and run (uses the prebuilt `overlay/dist/overlay.bundle.js`):
   ```powershell
   cargo run --release
   ```
3. Optional — if you modify files in `overlay/src/`, install Node.js and rebuild the overlay bundle first:
   ```powershell
   npm --prefix overlay ci
   npm --prefix overlay run build
   ```
4. Optional — launch Chrome/Edge manually with CDP enabled for TradingView Web:
   ```powershell
   & "C:\Program Files\Google\Chrome\Application\chrome.exe" --remote-debugging-port=9222 --user-data-dir="$env:LOCALAPPDATA\NoLineLimit_Chrome" "https://www.tradingview.com/chart/"
   ```

### Updates
- The released binary checks this repo's GitHub Releases a few seconds after start and then every few hours, downloads a newer release in the background and installs it while NoLineLimit runs in the tray (or the next time it starts). Turn this off with **Update automatically from GitHub Releases** in Settings.
- The launcher's version notes come from each release's notes on GitHub: what is new since your version, and the notes of the version you run.
- Each build records the commit it was built from, so the updater can also tell when the release of the same version was rebuilt from a newer commit on `main`.
- Running from source (`cargo run`, `run.bat`, or a binary still inside `target/`) never installs updates, so local changes are not replaced. To test the updater with a local build, copy the built file out of `target/` and run the copy; set `NLL_DEV=1` to treat any binary as a dev run.

---

*Disclaimer: Unofficial local client-side canvas overlay tool, not affiliated with TradingView. Install / update counting is turned off in this fork: no pings are sent (set `WORKER_BASE_URL` in `src/updater.rs` to your own Cloudflare Worker to turn it on).*

## TradingView Web in your own browser
"Open Web" can use either a separate NoLineLimit browser window (log in once, remembered) or
**your own Chrome / Edge profile** (Chrome 144+): choose it on the Home tab, open
`chrome://inspect/#remote-debugging` once to turn on remote debugging, then click Connect and
choose **Allow** in the browser. Since Chrome 136 the old `--remote-debugging-port` flag is ignored
on the default profile, so this switch is the only way to reach your real profile.

On Windows, "Open Web" starts your default browser with NoLineLimit's own profile and remote
debugging when it is Chromium-based: Chrome, Edge, Brave, Vivaldi, Opera, Cốc Cốc, Chromium, Arc or
Thorium. Any other default browser just opens the page.

## Releasing (maintainers)
1. Set the version everywhere: `node scripts/version.mjs set X.Y.Z` (package.json, Cargo.toml, Cargo.lock).
2. Rebuild the overlay: `npm --prefix overlay run build`.
3. Commit with `[release]` in the message and push to `main`. Windows and Linux are published first; macOS files are added a few minutes later by the "Release macOS files" workflow.
4. Check versions any time with `node scripts/version.mjs`.
