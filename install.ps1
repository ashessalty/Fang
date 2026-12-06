# Fang installer (Windows / PowerShell).
# Usage: powershell -ExecutionPolicy Bypass -File install.ps1
$ErrorActionPreference = 'Stop'

Write-Host '=== Fang installer ===' -ForegroundColor Magenta

# 1. Node.js check
try {
  $nodeVersion = (node --version)
} catch {
  Write-Host 'Node.js is not installed. Install Node.js 22 or newer and run this again.' -ForegroundColor Red
  exit 1
}
$major = [int]($nodeVersion.TrimStart('v').Split('.')[0])
if ($major -lt 20) {
  Write-Host "Node $nodeVersion is too old. Fang needs Node.js 22 or newer." -ForegroundColor Red
  exit 1
}
Write-Host "Node $nodeVersion detected."

# 2. Make npm's git clones use HTTPS (GitHub over SSH is often blocked)
git config url."https://github.com/".insteadOf "ssh://git@github.com/"
$env:GIT_CONFIG_COUNT = '1'
$env:GIT_CONFIG_KEY_0 = 'url.https://github.com/.insteadOf'
$env:GIT_CONFIG_VALUE_0 = 'ssh://git@github.com/'

# 3. Dependencies
Write-Host 'Installing dependencies (this can take a while)...' -ForegroundColor Cyan
npm install --omit=optional --no-audit --no-fund
if ($LASTEXITCODE -ne 0) {
  Write-Host 'npm install failed. Fix the error above and run this script again.' -ForegroundColor Red
  exit $LASTEXITCODE
}

# 4. Configuration file
if (-not (Test-Path '.env')) {
  Copy-Item '.env.example' '.env'
  Write-Host 'Created .env from .env.example (edit it to add your owners and API keys).'
}

Write-Host ''
Write-Host 'Done. Next steps:' -ForegroundColor Green
Write-Host '  npm start      # connect to WhatsApp'
Write-Host '  npm run qr     # pair with a QR code'
Write-Host '  npm run code   # pair with a text code'
Write-Host '  npm run tui    # terminal interface'
