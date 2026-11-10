# Renders tools/og-card.html into the social preview images in src/static/og/ with headless Chrome.
# Usage (from the project folder): powershell -File tools\og-images.ps1
$chrome = 'C:\Program Files\Google\Chrome\Application\chrome.exe'
$card = (Resolve-Path "$PSScriptRoot\og-card.html").Path -replace '\\', '/'
$out = Join-Path $PSScriptRoot '..\src\static\og'
New-Item -ItemType Directory -Force $out | Out-Null
foreach ($t in 'compare', 'edit', 'beautify', 'minify', 'jwt', 'site') {
  $prof = Join-Path $env:TEMP ('sjog' + [guid]::NewGuid().ToString('N'))
  $png = (Join-Path (Resolve-Path $out) "$t.png")
  Start-Process -FilePath $chrome -ArgumentList @('--headless=new', '--disable-gpu', '--no-first-run', '--hide-scrollbars', '--force-device-scale-factor=1', "--user-data-dir=$prof", '--window-size=1200,630', '--virtual-time-budget=5000', "--screenshot=$png", "file:///$card`?t=$t") -Wait -WindowStyle Hidden
  Remove-Item -Recurse -Force $prof -ErrorAction SilentlyContinue
  "$t -> $png"
}
# Square icons: the Organization logo in structured data, and the iPhone/iPad home-screen icon.
$icon = (Resolve-Path "$PSScriptRoot\icon.html").Path -replace '\\', '/'
$static = Resolve-Path (Join-Path $PSScriptRoot '..\src\static')
foreach ($pair in @(@('icon-512.png', 512), @('apple-touch-icon.png', 180))) {
  $prof = Join-Path $env:TEMP ('sjog' + [guid]::NewGuid().ToString('N'))
  $png = Join-Path $static $pair[0]
  $size = $pair[1]
  Start-Process -FilePath $chrome -ArgumentList @('--headless=new', '--disable-gpu', '--no-first-run', '--hide-scrollbars', '--force-device-scale-factor=1', "--user-data-dir=$prof", "--window-size=$size,$size", "--screenshot=$png", "file:///$icon") -Wait -WindowStyle Hidden
  Remove-Item -Recurse -Force $prof -ErrorAction SilentlyContinue
  "icon -> $png"
}
