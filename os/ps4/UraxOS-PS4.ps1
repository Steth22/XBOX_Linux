<#
  UraxOS-PS4.ps1 - send ps4-multiboot files to the PS4 in the layout its README documents:
     /data/linux/boot/  bzImage, initramfs.cpio.gz, bootargs.txt
     /user/home/        ps4-mesa.tar.xz (+ any <name>-ps4-rootfs.tar.* found in -SourceDir)
     /data/payloads/    linux-2048mb*.bin  (FW 14.02 uses the -14.02 variants; other FW the plain ones)
  Transfer is ALWAYS binary (README: ASCII/Auto mode corrupts bzImage).
  ps4-multiboot does NOT boot kernels from a USB stick; -MesaToUsb only copies ps4-mesa.tar.xz to a
  stick (the README's documented way to move it into an installed distro).
  UraxOS: -Fetch downloads the latest UraxOS PS4 package (GitHub release "ps4-latest", in parts
  under 2 GB), joins it into uraxos-ps4-rootfs.tar.xz and checks its SHA-256.
  Usage: .\UraxOS-PS4.ps1 -Fetch                           (download + join the UraxOS package)
         .\UraxOS-PS4.ps1 -Ps4Ip 192.168.1.50            (enable GoldHEN FTP first; port 2121)
         .\UraxOS-PS4.ps1 -Fetch -Ps4Ip 192.168.1.50     (both)
         .\UraxOS-PS4.ps1 -MesaToUsb E:
#>
[CmdletBinding()]
param(
    [string]$SourceDir = (Join-Path $env:USERPROFILE 'Downloads\UraxOS-PS4'),
    [string]$Ps4Ip,
    [int]   $Port = 2121,
    [string]$Firmware = '13.52',        # owner's PS4; 13.52 is inside the README's 5.05-14.02 range but not in its tested list
    [string]$MesaToUsb,
    [switch]$Fetch,
    [switch]$Yes,                       # no confirmation question (copying replaces files of the same name)
    [string]$Repo = 'Steth22/XBOX_Linux'
)
$ErrorActionPreference = 'Stop'

# ---- 0. UraxOS package: download the parts and join them ----
if ($Fetch) {
    if (-not (Get-Command gh -ErrorAction SilentlyContinue)) { throw 'GitHub CLI (gh) is needed for -Fetch.' }
    $parts = Join-Path $SourceDir 'parts'
    New-Item -ItemType Directory -Force $parts | Out-Null
    Write-Host 'Downloading the UraxOS PS4 package (several GB)...'
    & gh release download ps4-latest --repo $Repo --dir $parts --clobber
    if ($LASTEXITCODE -ne 0) { throw 'Download failed; run again to resume.' }
    $out = Join-Path $SourceDir 'uraxos-ps4-rootfs.tar.xz'
    $fs = [IO.File]::Create($out)
    try {
        Get-ChildItem $parts -Filter 'uraxos-ps4-rootfs.tar.xz.part*' | Sort-Object Name | ForEach-Object {
            Write-Host "  joining $($_.Name)"
            $in = [IO.File]::OpenRead($_.FullName); try { $in.CopyTo($fs, 4MB) } finally { $in.Close() }
        }
    } finally { $fs.Close() }
    $want = ((Get-Content (Join-Path $parts 'uraxos-ps4-rootfs.tar.xz.sha256')) -split '\s+')[0].ToUpper()
    if ((Get-FileHash $out -Algorithm SHA256).Hash -ne $want) { throw 'The joined package does not match its SHA-256. Download again.' }
    Write-Host "UraxOS package ready and verified: $out" -ForegroundColor Green
    Remove-Item $parts -Recurse -Force
    if (-not $Ps4Ip) { exit 0 }
}

# ---- 1. verify every file against SHA256SUMS (release v1.5.0-beta.9) ----
$sums = Join-Path $SourceDir 'SHA256SUMS'
if (-not (Test-Path $sums)) { throw "SHA256SUMS not found in $SourceDir" }
foreach ($line in Get-Content $sums) {
    $hash, $name = $line -split '\s+', 2
    $f = Join-Path $SourceDir $name.TrimStart('*')
    if (-not (Test-Path $f)) { throw "Missing: $name" }
    if ((Get-FileHash $f -Algorithm SHA256).Hash -ne $hash.ToUpper()) { throw "Hash mismatch: $name - download it again." }
}
Write-Host 'All files match SHA256SUMS.' -ForegroundColor Green

# ---- optional: mesa to a USB stick ----
if ($MesaToUsb) {
    $dl  = $MesaToUsb.TrimEnd(':\')
    $vol = Get-Volume -DriveLetter $dl
    if ($vol.DriveType -ne 'Removable') { throw "$dl`: is not a removable drive; refusing." }
    if ($vol.FileSystem -notin @('FAT32','exFAT')) { Write-Warning "$dl`: is $($vol.FileSystem); FAT32 or exFAT is the safest choice for a Linux guest." }
    $dst = "$dl`:\ps4-mesa.tar.xz"
    if ((Test-Path $dst) -and ((Read-Host "$dst exists. Overwrite? [y/N]") -notmatch '^(y|yes)$')) { exit 0 }
    Copy-Item (Join-Path $SourceDir 'ps4-mesa.tar.xz') $dst -Force
    if ((Get-FileHash $dst).Hash -ne (Get-FileHash (Join-Path $SourceDir 'ps4-mesa.tar.xz')).Hash) { throw 'Copy verify failed.' }
    Write-Host "Copied and verified: $dst"
    if (-not $Ps4Ip) { exit 0 }
}
if (-not $Ps4Ip) { throw 'Give -Ps4Ip (shown in GoldHEN when its FTP server is on) or -MesaToUsb.' }

# ---- 2. plan ----
$payloads = @('linux-2048mb.bin','linux-2048mb-gaming.bin')
if ($Firmware -eq '14.02') { $payloads = @('linux-2048mb-14.02.bin','linux-2048mb-14.02-gaming.bin') }
$plan = @()
foreach ($n in 'bzImage','initramfs.cpio.gz','bootargs.txt') { $plan += @{ L = $n; R = "/data/linux/boot/$n" } }
$plan += @{ L = 'ps4-mesa.tar.xz'; R = '/user/home/ps4-mesa.tar.xz' }
Get-ChildItem $SourceDir -Filter '*-ps4-rootfs.tar.*' -ErrorAction SilentlyContinue | Where-Object { $_.Name -match '-ps4-rootfs\.tar\.(xz|gz|bz2)$' } | ForEach-Object { $plan += @{ L = $_.Name; R = "/user/home/$($_.Name)" } }
# The README's folder, and GoldHEN's own Payloads menu folder.
foreach ($n in $payloads) { $plan += @{ L = $n; R = "/data/payloads/$n" }; $plan += @{ L = $n; R = "/data/GoldHEN/payloads/$n" } }

# ---- 3. FTP helpers (binary, passive, anonymous - GoldHEN's FTP has no login) ----
function New-Ftp($path, $method) {
    $r = [Net.FtpWebRequest]::Create("ftp://$Ps4Ip`:$Port$path")
    $r.Method = $method; $r.UseBinary = $true; $r.UsePassive = $true; $r.KeepAlive = $false
    $r.Credentials = New-Object Net.NetworkCredential('anonymous','')
    $r.Timeout = 15000; $r.ReadWriteTimeout = 300000
    return $r
}
function Get-RemoteSize($path) {
    try { $resp = (New-Ftp $path ([Net.WebRequestMethods+Ftp]::GetFileSize)).GetResponse(); $s = $resp.ContentLength; $resp.Close(); return $s } catch { return -1 }
}
function New-RemoteDir($path) {
    $acc = ''
    foreach ($part in ($path.Trim('/') -split '/')) {
        $acc += "/$part"
        try { (New-Ftp $acc ([Net.WebRequestMethods+Ftp]::MakeDirectory)).GetResponse().Close() } catch {}   # exists = fine
    }
}
function Send-File($local, $remote) {
    $req = New-Ftp $remote ([Net.WebRequestMethods+Ftp]::UploadFile)
    $in = [IO.File]::OpenRead($local); $out = $req.GetRequestStream()
    try { $in.CopyTo($out, 1MB) } finally { $out.Close(); $in.Close() }
    $req.GetResponse().Close()
}

# ---- 4. confirm, upload, verify sizes ----
Write-Host "`nWill upload to ftp://$Ps4Ip`:$Port (binary mode):"
$overwrite = @()
foreach ($p in $plan) {
    $rs = Get-RemoteSize $p.R
    $tag = ''; if ($rs -ge 0) { $tag = ' (EXISTS - will be replaced)'; $overwrite += $p.R }
    Write-Host ("  {0,-34} -> {1}{2}" -f $p.L, $p.R, $tag)
}
$q = 'Upload now?'; if ($overwrite.Count) { $q = "Upload and REPLACE $($overwrite.Count) existing file(s)?" }
if (-not $Yes -and (Read-Host "$q [y/N]") -notmatch '^(y|yes)$') { exit 0 }

foreach ($p in $plan) {
    $lf = Join-Path $SourceDir $p.L
    New-RemoteDir (Split-Path $p.R -Parent).Replace('\','/')
    Write-Host "  sending $($p.L) ..."
    Send-File $lf $p.R
    $rs = Get-RemoteSize $p.R
    if ($rs -ne (Get-Item $lf).Length) { throw "Size check failed for $($p.R): PS4 has $rs bytes, PC has $((Get-Item $lf).Length)." }
}
Write-Host "`nDone. On the PS4: GoldHEN > Payloads > $($payloads[0]) (use the -gaming one on a PS4 Pro)." -ForegroundColor Green
Write-Host 'A black screen / "No signal" for 1-2 minutes is normal (README).'
