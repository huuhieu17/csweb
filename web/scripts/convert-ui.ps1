param(
    [Parameter(Mandatory=$true)][string]$SourceDir,
    [Parameter(Mandatory=$true)][string]$DestDir,
    [string[]]$Folders = @('CORE','PLAYMAIN','AMMOICON','KILLMSG','SCOREICON','SCOREBOARD','HELP','GAUGE','CROSSHAIR','NANO','FUNCITEM','SPECTATEUI','OVERVIEW','WEAPONICON','BUYSETUP')
)
Add-Type -AssemblyName System.Drawing
$ErrorActionPreference = 'SilentlyContinue'
$converted = 0
$skipped = 0

foreach ($folder in $Folders) {
    $srcSub = Join-Path $SourceDir $folder
    if (-not (Test-Path $srcSub)) { continue }
    $files = Get-ChildItem -Path $srcSub -Recurse -File | Where-Object { $_.Extension -match '^\.(tif|tiff|png|bmp)$' }
    foreach ($f in $files) {
        $rel = $f.FullName.Substring($SourceDir.Length).TrimStart('\','/')
        $relPng = [System.IO.Path]::ChangeExtension($rel, '.png')
        $outPath = Join-Path $DestDir $relPng
        $outDir = Split-Path $outPath -Parent
        if (-not (Test-Path $outDir)) { New-Item -ItemType Directory -Force -Path $outDir | Out-Null }
        if ((Test-Path $outPath) -and ((Get-Item $outPath).LastWriteTimeUtc -ge $f.LastWriteTimeUtc)) {
            $skipped++
            continue
        }
        if ($f.Extension -ieq '.png') {
            Copy-Item $f.FullName $outPath -Force
            $converted++
            continue
        }
        try {
            $img = [System.Drawing.Image]::FromFile($f.FullName)
            $img.Save($outPath, [System.Drawing.Imaging.ImageFormat]::Png)
            $img.Dispose()
            $converted++
        } catch {
            # Ignore unreadable/corrupt image
        }
    }
}
Write-Output "Converted: $converted, Skipped (cached): $skipped"
