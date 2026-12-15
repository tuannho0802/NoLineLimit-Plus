# NoLineLimit-Plus: one-command setup + build + run (Windows PowerShell 5.1+)
# Usage:   .\run.bat            (build overlay if Node is installed, then run)
#          .\run.bat -SkipOverlay   (use the prebuilt overlay bundle)
param([switch]$SkipOverlay)

$ErrorActionPreference = 'Stop'
Set-Location -Path $PSScriptRoot

function Step($msg) { Write-Host "`n==> $msg" -ForegroundColor Cyan }
function Fail($msg) { Write-Host "`n[X] $msg" -ForegroundColor Red; exit 1 }
function Has($cmd) { [bool](Get-Command $cmd -ErrorAction SilentlyContinue) }
function Refresh-Path {
    $env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' +
                [Environment]::GetEnvironmentVariable('Path', 'User')
    $cargoBin = Join-Path $env:USERPROFILE '.cargo\bin'
    if ((Test-Path $cargoBin) -and ($env:Path -notlike "*$cargoBin*")) { $env:Path = "$cargoBin;$env:Path" }
}

Refresh-Path

# ---------- 1. Rust ----------
Step 'Checking Rust (cargo)'
if (-not (Has 'cargo')) {
    if (-not (Has 'winget')) { Fail 'cargo not found and winget is unavailable. Install Rust from https://rustup.rs then re-run.' }
    Write-Host 'Rust not found -> installing rustup via winget...'
    winget install --id Rustlang.Rustup -e --accept-source-agreements --accept-package-agreements
    Refresh-Path
    if (-not (Has 'cargo')) { Fail 'Rust installed but cargo is still not on PATH. Close this terminal, open a new one and run .\run.bat again.' }
    rustup default stable
}
cargo --version

# ---------- 2. MSVC linker (needed by Rust on Windows) ----------
Step 'Checking Visual C++ Build Tools'
$vswhere = Join-Path ${env:ProgramFiles(x86)} 'Microsoft Visual Studio\Installer\vswhere.exe'
$hasVc = $false
if (Test-Path $vswhere) {
    $vc = & $vswhere -latest -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath
    $hasVc = [bool]$vc
}
if (-not $hasVc) {
    if (-not (Has 'winget')) { Fail 'Visual C++ Build Tools missing. Install "Desktop development with C++" from https://visualstudio.microsoft.com/visual-cpp-build-tools/' }
    Write-Host 'Installing Visual Studio 2022 Build Tools (C++). This is a few GB and can take 10-20 minutes...' -ForegroundColor Yellow
    winget install --id Microsoft.VisualStudio.2022.BuildTools -e --accept-source-agreements --accept-package-agreements `
        --override '--wait --passive --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended'
} else {
    Write-Host 'OK'
}

# ---------- 3. Overlay bundle (optional, needs Node) ----------
if (-not $SkipOverlay) {
    Step 'Building overlay bundle'
    if (Has 'npm') {
        if (-not (Test-Path 'overlay\node_modules')) { npm --prefix overlay ci; if ($LASTEXITCODE) { Fail 'npm ci failed' } }
        npm --prefix overlay run build; if ($LASTEXITCODE) { Fail 'Overlay build failed' }
    } else {
        Write-Host 'Node.js not found -> using prebuilt overlay\dist\overlay.bundle.js' -ForegroundColor Yellow
        Write-Host '(Install Node.js LTS if you edit files in overlay\src: winget install OpenJS.NodeJS.LTS)'
    }
}

# ---------- Stop a running dev build (Windows locks the .exe while it runs) ----------
$devExe = Join-Path $PSScriptRoot 'target\release\NoLineLimit.exe'
Get-Process -Name 'NoLineLimit' -ErrorAction SilentlyContinue |
    Where-Object { $_.Path -eq $devExe } |
    ForEach-Object {
        Write-Host "Stopping running NoLineLimit (PID $($_.Id))..."
        $_ | Stop-Process -Force
        $_.WaitForExit(5000) | Out-Null
    }

# ---------- 4. Build & run ----------
Step 'Building and running NoLineLimit (first build takes a few minutes)'
cargo run --release
if ($LASTEXITCODE) { Fail "cargo exited with code $LASTEXITCODE" }
