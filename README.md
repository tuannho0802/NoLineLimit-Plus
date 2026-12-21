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
- **Precision & Desktop Integration**: Weak and Strong Magnet snapping, `Shift` angle and 1-candle horizontal snapping, real-time inline text editing, background tray mode with OS autostart, and an in-app GitHub Releases updater.
- **Live Chart Sync**: Tracks TradingView's price scale and time axis smoothly across zoom, pan, resize, and timeframe changes.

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

---

*Disclaimer: Unofficial local client-side canvas overlay tool, not affiliated with TradingView. Sends a single anonymous random install ID ping on first launch to count unique installs (no personal data collected).*

## TradingView Web in your own browser
"Open Web" can use either a separate NoLineLimit browser window (log in once, remembered) or
**your own Chrome / Edge profile** (Chrome 144+): choose it on the Home tab, open
`chrome://inspect/#remote-debugging` once to turn on remote debugging, then click Connect and
choose **Allow** in the browser. Since Chrome 136 the old `--remote-debugging-port` flag is ignored
on the default profile, so this switch is the only way to reach your real profile.

## Releasing (maintainers)
1. Set the version everywhere: `node scripts/version.mjs set X.Y.Z` (package.json, Cargo.toml, Cargo.lock).
2. Rebuild the overlay: `npm --prefix overlay run build`.
3. Commit with `[release]` in the message and push to `main`. Windows and Linux are published first; macOS files are added a few minutes later by the "Release macOS files" workflow.
4. Check versions any time with `node scripts/version.mjs`.
