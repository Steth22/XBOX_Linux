<#
  UraxOS-Test.ps1 - pre-flight check, create/repair and start the "UraxOS test" VirtualBox VM.
  Safe defaults: read-only checks first; asks before creating, changing or deleting anything.
  Usage:  .\UraxOS-Test.ps1                 (check + create/repair + start)
          .\UraxOS-Test.ps1 -CheckOnly      (report only, changes nothing)
          .\UraxOS-Test.ps1 -FixedResolution (stop the guest resolution following the window size)
#>
[CmdletBinding()]
param(
    [string]$VmName     = 'UraxOS test',
    [string]$KitDir     = $PSScriptRoot,
    [string]$ZipName    = 'uraxos-disk.zip',
    [long]  $ZipSize    = 5586665043,      # actual size of the current build's zip; replace with a SHA256 when the build publishes one
    [string]$ZipSha256  = '',              # optional: fill in to enforce a hash check
    [int]   $SshPort    = 2222,
    [int]   $DiskGB     = 64,
    [switch]$CheckOnly,
    [switch]$FixedResolution
)
$ErrorActionPreference = 'Stop'
$log = Join-Path $KitDir ('uraxos-test-{0:yyyyMMdd-HHmmss}.log' -f (Get-Date))
Start-Transcript -Path $log -Append | Out-Null

function Write-Step($m) { Write-Host "`n== $m" -ForegroundColor Cyan }
function Write-Ok($m)   { Write-Host "  [OK]   $m" -ForegroundColor Green }
function Write-Warn2($m){ Write-Host "  [WARN] $m" -ForegroundColor Yellow }
function Write-Bad($m)  { Write-Host "  [FAIL] $m" -ForegroundColor Red }
function Confirm-Action($q) { (Read-Host "$q [y/N]") -match '^(y|yes)$' }

# ---------- locate VBoxManage (env var set by the MSI, registry, default path) ----------
function Find-VBoxManage {
    $c = @()
    if ($env:VBOX_MSI_INSTALL_PATH) { $c += (Join-Path $env:VBOX_MSI_INSTALL_PATH 'VBoxManage.exe') }
    try { $c += (Join-Path (Get-ItemProperty 'HKLM:\SOFTWARE\Oracle\VirtualBox' -ErrorAction Stop).InstallDir 'VBoxManage.exe') } catch {}
    $c += (Join-Path $env:ProgramFiles 'Oracle\VirtualBox\VBoxManage.exe')
    foreach ($p in $c) { if ($p -and (Test-Path $p)) { return $p } }
    return $null
}
$script:VBM = Find-VBoxManage
function Invoke-VBM {
    # Runs VBoxManage; throws with its own error text if it fails (no silent >nul).
    $out = & $script:VBM @args 2>&1
    if ($LASTEXITCODE -ne 0) { throw "VBoxManage $($args -join ' ') failed:`n$($out | Out-String)" }
    return $out
}
function Get-VmInfo {
    $h = @{}
    $out = & $script:VBM showvminfo $VmName --machinereadable 2>$null
    if ($LASTEXITCODE -ne 0) { return $null }
    foreach ($l in $out) { if ($l -match '^"?([^"=]+)"?="?(.*?)"?$') { $h[$Matches[1]] = $Matches[2] } }
    return $h
}

# ================= 1. PRE-FLIGHT (read-only, no admin) =================
Write-Step 'Pre-flight checks'
$problems = 0

if ($script:VBM) { Write-Ok ("VirtualBox " + (& $script:VBM --version)) }
else { Write-Bad 'VirtualBox is not installed. Install it from https://www.virtualbox.org/wiki/Downloads (official signed installer), then run again.'; $problems++ }

$cs  = Get-CimInstance Win32_ComputerSystem
$cpu = Get-CimInstance Win32_Processor | Select-Object -First 1
$hvPresent = [bool]$cs.HypervisorPresent
if ($hvPresent) {
    # NOTE: while a hypervisor runs, Win32_Processor reports VT-x/SLAT as False - that is NOT the BIOS state.
    Write-Warn2 'Windows hypervisor (Hyper-V) is running. VirtualBox will use the slow NEM fallback. Run UraxOS-FixSpeed.ps1 to see why and fix it.'
} elseif ($cpu.VirtualizationFirmwareEnabled) {
    Write-Ok 'VT-x/AMD-V is enabled in firmware and no hypervisor is running (fast mode).'
} else {
    Write-Bad 'VT-x/AMD-V looks disabled in BIOS/UEFI. Turn on "Intel Virtualization Technology" / "SVM" in the BIOS.'; $problems++
}

try {
    $dg = Get-CimInstance -Namespace root\Microsoft\Windows\DeviceGuard -ClassName Win32_DeviceGuard -ErrorAction Stop
    $running = @($dg.SecurityServicesRunning)
    $vbs = @('off','enabled, not running','running')[[int]$dg.VirtualizationBasedSecurityStatus]
    Write-Host "  VBS: $vbs; Memory Integrity (HVCI) running: $($running -contains 2); Credential Guard running: $($running -contains 1)"
} catch { Write-Warn2 'Could not read Device Guard state.' }
try {
    $hvci = Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Control\DeviceGuard\Scenarios\HypervisorEnforcedCodeIntegrity' -ErrorAction Stop
    Write-Host "  Memory Integrity setting (registry): Enabled=$($hvci.Enabled) Locked=$($hvci.Locked)"
} catch {}
Write-Host '  (hypervisorlaunchtype needs admin to read; UraxOS-FixSpeed.ps1 shows it.)'

$disk = Join-Path $KitDir 'disk'
$vdi  = Join-Path $disk 'uraxos.vdi'
$zip  = Join-Path $KitDir $ZipName
$drive = Get-PSDrive -Name ((Split-Path $KitDir -Qualifier).TrimEnd(':'))
$freeGB = [math]::Round($drive.Free / 1GB, 1)
if (Test-Path $vdi) {
    Write-Ok ("Disk present: {0} ({1:N1} GB)" -f $vdi, ((Get-Item $vdi).Length / 1GB))
    if ($freeGB -lt 10) { Write-Warn2 "Only $freeGB GB free; the dynamic disk can grow to $DiskGB GB." } else { Write-Ok "$freeGB GB free" }
} elseif (Test-Path $zip) {
    $sz = (Get-Item $zip).Length
    if ($sz -ne $ZipSize) { Write-Bad "Zip is $sz bytes, expected $ZipSize (still downloading or a different build)."; $problems++ }
    else { Write-Ok 'Disk zip present and complete' }
    $needGB = [math]::Ceiling(($ZipSize * 4) / 1GB)   # extracted VMDK + VDI + margin, measured: VDI ~17.6 GB from a 5.6 GB zip
    if ($freeGB -lt $needGB) { Write-Bad "Need about $needGB GB free on $($drive.Name):, have $freeGB GB."; $problems++ } else { Write-Ok "$freeGB GB free (need ~$needGB GB)" }
} else { Write-Bad "Neither $vdi nor $zip found."; $problems++ }

$vm = $null
if ($script:VBM) { $vm = Get-VmInfo }
if ($vm) { Write-Host "  VM '$VmName' exists, state: $($vm.VMState)" } else { Write-Host "  VM '$VmName' not created yet." }

if ($CheckOnly) { Write-Host "`nCheck only - nothing changed. Log: $log"; Stop-Transcript | Out-Null; exit $problems }
if ($problems -gt 0) { Write-Host "`nFix the [FAIL] items above, then run again. Log: $log"; Stop-Transcript | Out-Null; Read-Host 'Press Enter'; exit 1 }

# ================= 2. DISK (zip -> vmdk -> vdi, atomic) =================
if (-not (Test-Path $vdi)) {
    Write-Step 'Preparing the disk'
    if ($ZipSha256) {
        Write-Host '  Checking SHA256 (takes a minute)...'
        if ((Get-FileHash $zip -Algorithm SHA256).Hash -ne $ZipSha256.ToUpper()) { throw 'Zip hash mismatch - download it again.' }
    }
    $unz = Join-Path $KitDir 'unz'
    if (Test-Path $unz) { Remove-Item $unz -Recurse -Force }   # our own temp folder from an earlier failed run
    New-Item -ItemType Directory $unz, $disk -Force | Out-Null
    try {
        # tar.exe (built into Windows 10 1803+) is much faster than PS 5.1 Expand-Archive on multi-GB zips.
        & "$env:SystemRoot\System32\tar.exe" -xf $zip -C $unz
        if ($LASTEXITCODE -ne 0) { throw 'Unzipping failed.' }
        $vmdk = @(Get-ChildItem $unz -Recurse -Filter *.vmdk)
        if ($vmdk.Count -ne 1) { throw "Expected exactly one .vmdk in the zip, found $($vmdk.Count)." }
        # Clone to a temp name; only rename when the clone fully succeeded (a half-written VDI is never reused).
        $tmp = Join-Path $disk 'uraxos.tmp.vdi'
        if (Test-Path $tmp) { & $script:VBM closemedium disk $tmp 2>$null | Out-Null; Remove-Item $tmp -Force }
        Write-Host '  Converting streamOptimized VMDK to VDI (a few minutes)...'
        Invoke-VBM clonemedium disk $vmdk[0].FullName $tmp --format VDI | Out-Null
        Invoke-VBM modifymedium disk $tmp --resize ($DiskGB * 1024) | Out-Null
        & $script:VBM closemedium disk $tmp 2>$null | Out-Null
        & $script:VBM closemedium disk $vmdk[0].FullName 2>$null | Out-Null
        Rename-Item $tmp 'uraxos.vdi'
        Write-Ok "Disk ready: $vdi (the guest must grow its partition to use the extra space)"
    } finally {
        if (Test-Path $unz) { Remove-Item $unz -Recurse -Force }
    }
}

# ================= 3. VM settings (from the host) =================
$hostMB  = [int]($cs.TotalPhysicalMemory / 1MB)
$memMB   = [int]([math]::Min(8192, [math]::Max(4096, [math]::Floor($hostMB / 4 / 1024) * 1024)))   # 25% of RAM, 4-8 GB
$cores   = [int]((Get-CimInstance Win32_Processor | Measure-Object NumberOfCores -Sum).Sum)
$cpus    = [int]([math]::Min(8, [math]::Max(2, [math]::Floor($cores / 2))))                        # half the physical cores, 2-8
$modify  = @('--firmware','efi','--memory',$memMB,'--cpus',$cpus,
             '--graphicscontroller','vmsvga','--vram','128','--accelerate-3d','on',
             '--usb-xhci','on','--mouse','usbtablet','--rtc-use-utc','on',
             '--audio-driver','default','--audio-enabled','on','--audio-out','on','--audio-in','off',  # mic off by default (privacy)
             '--clipboard-mode','bidirectional','--nic1','nat')

# Controllers: match VID+PID (VID 045E alone = every Microsoft keyboard/mouse/webcam!).
# IDs are the commonly published ones; confirm yours with:  VBoxManage list usbhost
$pads = @(
    @{n='DualShock 4 v1';   v='054C'; p='05C4'}, @{n='DualShock 4 v2'; v='054C'; p='09CC'},
    @{n='DualSense';        v='054C'; p='0CE6'}, @{n='DualSense Edge'; v='054C'; p='0DF2'},
    @{n='Xbox 360 wired';   v='045E'; p='028E'}, @{n='Xbox One';       v='045E'; p='02D1'},
    @{n='Xbox One (2015)';  v='045E'; p='02DD'}, @{n='Xbox One S';     v='045E'; p='02EA'},
    @{n='Xbox Series X|S';  v='045E'; p='0B12'}
)

function Set-VmConfig {
    Invoke-VBM modifyvm $VmName @modify | Out-Null
    $info = Get-VmInfo
    # NAT SSH forward 127.0.0.1:2222 -> 22 (localhost only, not exposed to the LAN)
    if (-not ($info.Keys | Where-Object { $_ -like 'Forwarding*' -and $info[$_] -like 'ssh,*' })) {
        Invoke-VBM modifyvm $VmName --nat-pf1 "ssh,tcp,127.0.0.1,$SshPort,,22" | Out-Null
    }
    # Replace our old broad filters with VID+PID filters (only ones whose names we created).
    $idx = @($info.Keys | Where-Object { $_ -match '^USBFilterName(\d+)$' } | ForEach-Object { [int]$Matches[1] } | Sort-Object -Descending)
    foreach ($i in $idx) {
        if ($info["USBFilterName$i"] -in @('Sony controllers','Xbox controllers','PS4 controller') -or $info["USBFilterName$i"] -like 'UraxOS pad:*') {
            Invoke-VBM usbfilter remove ($i - 1) --target $VmName | Out-Null      # machinereadable is 1-based, usbfilter is 0-based
        }
    }
    $k = 0
    foreach ($p in $pads) {
        Invoke-VBM usbfilter add $k --target $VmName --name "UraxOS pad: $($p.n)" --vendorid $p.v --productid $p.p --active yes | Out-Null
        $k++
    }
    if ($FixedResolution) { Invoke-VBM setextradata $VmName 'GUI/AutoresizeGuest' 'false' | Out-Null }  # same as View > Auto-resize Guest Display (Host+G)
}

if (-not $vm) {
    Write-Step "Creating VM '$VmName' ($memMB MB RAM, $cpus CPUs, 3D on, EFI, xHCI, SSH on localhost:$SshPort)"
    if (-not (Confirm-Action 'Create the VM now?')) { Stop-Transcript | Out-Null; exit 0 }
    $vmDir = Join-Path ([Environment]::GetFolderPath('UserProfile')) "VirtualBox VMs\$VmName"
    if (Test-Path (Join-Path $vmDir "$VmName.vbox")) {
        # Leftover from a failed run: re-register instead of failing on "already exists".
        Invoke-VBM registervm (Join-Path $vmDir "$VmName.vbox") | Out-Null
    } else {
        Invoke-VBM createvm --name $VmName --ostype Fedora_64 --register | Out-Null
    }
    try {
        Set-VmConfig
        if (-not ((Get-VmInfo).Keys -contains 'storagecontrollername0')) {
            Invoke-VBM storagectl $VmName --name SATA --add sata --controller IntelAhci --portcount 1 | Out-Null
        }
        Invoke-VBM storageattach $VmName --storagectl SATA --port 0 --device 0 --type hdd --medium $vdi | Out-Null
    } catch {
        Write-Bad $_.Exception.Message
        # Never leave a half-made VM that a later run would "just start".
        if (Confirm-Action "Unregister the half-created VM (the disk file $vdi is kept)?") {
            & $script:VBM unregistervm $VmName 2>$null | Out-Null     # no --delete: the VDI is never removed
        }
        Stop-Transcript | Out-Null; Read-Host 'Press Enter'; exit 1
    }
    $vm = Get-VmInfo
} elseif ($vm.VMState -in @('poweroff','aborted','saved')) {
    # Show what differs from the recommended settings and offer to fix.
    $diff = @()
    if ($vm.accelerate3d -ne 'on') { $diff += '3D acceleration off' }
    if ($vm.graphicscontroller -ne 'vmsvga') { $diff += "graphics = $($vm.graphicscontroller)" }
    if ($vm.firmware -ne 'EFI') { $diff += "firmware = $($vm.firmware)" }
    if ($vm.xhci -ne 'on') { $diff += 'USB 3 (xHCI) off' }
    if (-not ($vm.Keys | Where-Object { $_ -like 'Forwarding*' -and $vm[$_] -like 'ssh,*' })) { $diff += 'no SSH port forward' }
    if ($vm.Values -contains 'Xbox controllers') { $diff += 'USB filter matches ALL Microsoft devices' }
    if ($diff.Count -gt 0 -or $FixedResolution) {
        Write-Step 'VM settings differ from recommended:'; $diff | ForEach-Object { Write-Warn2 $_ }
        if ($vm.VMState -eq 'saved') { Write-Warn2 'VM is in a saved state; settings can only change after a full shutdown (or discarding the saved state).' }
        elseif (Confirm-Action 'Apply the recommended settings? (disk and data are not touched)') { Set-VmConfig }
    } else { Write-Ok 'VM settings look right.' }
}

# ================= 4. START =================
$vm = Get-VmInfo
if ($vm.VMState -eq 'running') { Write-Ok 'UraxOS is already running.' }
else {
    Write-Step 'Starting UraxOS'
    Invoke-VBM startvm $VmName --type gui | Out-Null
}
Write-Host "`nSSH:  ssh -p $SshPort <user>@127.0.0.1"
Write-Host 'USB controllers pass through; Bluetooth pads do not (pair them by USB cable, or pass a whole USB Bluetooth dongle).'
if ($hvPresent) { Write-Warn2 'Running in slow mode (Hyper-V on). See UraxOS-FixSpeed.ps1.' }
Write-Host "Log: $log"
Stop-Transcript | Out-Null
