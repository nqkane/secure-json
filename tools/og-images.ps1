# Renders tools/og-card.html into the social preview images in src/static/og/ with headless Chrome.
# Usage (from the project folder): powershell -File tools\og-images.ps1
$chrome = 'C:\Program Files\Google\Chrome\Application\chrome.exe'
$card = (Resolve-Path "$PSScriptRoot\og-card.html").Path -replace '\\', '/'
$out = Join-Path $PSScriptRoot '..\src\static\og'
New-Item -ItemType Directory -Force $out | Out-Null
foreach ($t in 'compare', 'edit', 'beautify', 'minify', 'jwt', 'csv', 'yaml', 'site') {
  $prof = Join-Path $env:TEMP ('sjog' + [guid]::NewGuid().ToString('N'))
  $png = (Join-Path (Resolve-Path $out) "$t.png")
  Start-Process -FilePath $chrome -ArgumentList @('--headless=new', '--disable-gpu', '--no-first-run', '--hide-scrollbars', '--force-device-scale-factor=1', "--user-data-dir=$prof", '--window-size=1200,630', '--virtual-time-budget=5000', "--screenshot=$png", "file:///$card`?t=$t") -Wait -WindowStyle Hidden
  Remove-Item -Recurse -Force $prof -ErrorAction SilentlyContinue
  "$t -> $png"
}
# Square icons: the Organization logo in structured data, and the iPhone/iPad home-screen icon.
# Chrome won't make a window smaller than about 500px, so render at 512 and scale down for the 180px icon.
$icon = (Resolve-Path "$PSScriptRoot\icon.html").Path -replace '\\', '/'
$static = Resolve-Path (Join-Path $PSScriptRoot '..\src\static')
$prof = Join-Path $env:TEMP ('sjog' + [guid]::NewGuid().ToString('N'))
$big = Join-Path $static 'icon-512.png'
Start-Process -FilePath $chrome -ArgumentList @('--headless=new', '--disable-gpu', '--no-first-run', '--hide-scrollbars', '--force-device-scale-factor=1', "--user-data-dir=$prof", '--window-size=512,512', "--screenshot=$big", "file:///$icon") -Wait -WindowStyle Hidden
Remove-Item -Recurse -Force $prof -ErrorAction SilentlyContinue
"icon -> $big"
Add-Type -AssemblyName System.Drawing
$src = [System.Drawing.Image]::FromFile($big)
$dst = New-Object System.Drawing.Bitmap 180, 180
$g = [System.Drawing.Graphics]::FromImage($dst)
$g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
$g.DrawImage($src, 0, 0, 180, 180)
$touch = Join-Path $static 'apple-touch-icon.png'
$dst.Save($touch, [System.Drawing.Imaging.ImageFormat]::Png)
$g.Dispose(); $dst.Dispose(); $src.Dispose()
"icon -> $touch"
