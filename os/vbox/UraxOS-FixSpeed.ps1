<#
  UraxOS-FixSpeed.ps1 - why VirtualBox is slow on this PC, and an opt-in, reversible fix.
  WHY: Memory Integrity (HVCI) needs VBS, which needs the Windows hypervisor. With it running,
       VirtualBox cannot use VT-x directly and falls back to "NEM" (VBox.log: "Attempting fall back to NEM").
       Turning off only hypervisorlaunchtype is not enough while HVCI/VBS stays configured.
  FIX:  HVCI Enabled=0 + bcdedit hypervisorlaunchtype off, then reboot.
  COST: lower kernel protection; WSL2, Windows Sandbox, Hyper-V VMs and some anti-cheat/security tools
        that need VBS stop working until you revert.
  Usage: .\UraxOS-FixSpeed.ps1            (status only, no admin)
         .\UraxOS-FixSpeed.ps1 -Disable   (asks, then UAC; saves the previous state)
         .\UraxOS-FixSpeed.ps1 -Restore   (asks, then UAC; restores the saved state)
#>
[CmdletBinding(DefaultParameterSetName='Status')]
param([Parameter(ParameterSetName='Off')][switch]$Disable,
      [Parameter(ParameterSetName='On')] [switch]$Restore,
      [switch]$Elevated)
$ErrorActionPreference = 'Stop'
$hvciKey = 'HKLM:\SYSTEM\CurrentControlSet\Control\DeviceGuard\Scenarios\HypervisorEnforcedCodeIntegrity'
$state   = Join-Path $env:LOCALAPPDATA 'UraxOS\speed-backup.json'
$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)

function Get-LaunchType {   # needs admin; cmd /c avoids PowerShell mangling {current}
    $o = cmd /c 'bcdedit /enum {current}' 2>&1
    $l = $o | Select-String 'hypervisorlaunchtype'
    if ($l) { return ($l.Line -split '\s+')[-1] } else { return 'Auto (not set)' }
}
function Show-Status {
    $cs = Get-CimInstance Win32_ComputerSystem
    $dg = Get-CimInstance -Namespace root\Microsoft\Windows\DeviceGuard -ClassName Win32_DeviceGuard
    $h  = Get-ItemProperty $hvciKey -ErrorAction SilentlyContinue
    Write-Host "Hypervisor running now     : $($cs.HypervisorPresent)"
    Write-Host "Memory Integrity running   : $(@($dg.SecurityServicesRunning) -contains 2)"
    Write-Host "Credential Guard running   : $(@($dg.SecurityServicesRunning) -contains 1)"
    Write-Host "HVCI registry Enabled/Locked: $($h.Enabled) / $($h.Locked)"
    if ($isAdmin) { Write-Host "hypervisorlaunchtype       : $(Get-LaunchType)" } else { Write-Host 'hypervisorlaunchtype       : (needs admin)' }
    $pol = Get-ItemProperty 'HKLM:\SOFTWARE\Policies\Microsoft\Windows\DeviceGuard' -ErrorAction SilentlyContinue
    if ($pol) { Write-Host 'WARNING: Device Guard is set by policy (GPO/MDM); a local change may be reverted.' -ForegroundColor Yellow }
    $log = Join-Path ([Environment]::GetFolderPath('UserProfile')) 'VirtualBox VMs\UraxOS test\Logs\VBox.log'
    if (Test-Path $log) {
        if (Select-String -Path $log -Pattern 'fall back to NEM' -Quiet) { Write-Host 'Last VM run: SLOW mode (NEM over Hyper-V).' -ForegroundColor Yellow }
        else { Write-Host 'Last VM run: fast mode (VT-x).' -ForegroundColor Green }
    }
}

if (-not $Disable -and -not $Restore) { Show-Status; exit 0 }

# Re-launch elevated (one UAC prompt); never auto-elevate without the user's switch.
if (-not $isAdmin) {
    Show-Status
    $what = 'turn OFF Memory Integrity and the Windows hypervisor'
    if ($Restore) { $what = 'RESTORE Memory Integrity and the hypervisor' }
    if ((Read-Host "`nThis will $what and needs a reboot. Continue? [y/N]") -notmatch '^(y|yes)$') { exit 0 }
    $sw = '-Disable'; if ($Restore) { $sw = '-Restore' }
    Start-Process powershell.exe -Verb RunAs -Wait -ArgumentList @('-NoProfile','-ExecutionPolicy','Bypass','-File',"`"$PSCommandPath`"",$sw,'-Elevated')
    exit 0
}

if ($Disable) {
    # Save the current state first so -Restore puts back exactly what was there.
    $h = Get-ItemProperty $hvciKey -ErrorAction SilentlyContinue
    New-Item -ItemType Directory (Split-Path $state) -Force | Out-Null
    if (-not (Test-Path $state)) {   # keep the ORIGINAL backup if run twice
        @{ HvciEnabled = $h.Enabled; LaunchType = (Get-LaunchType); Date = (Get-Date).ToString('s') } | ConvertTo-Json | Set-Content $state -Encoding UTF8
    }
    if ($h.Locked -eq 1) { Write-Warning 'Memory Integrity is UEFI-locked; it cannot be turned off from Windows. Nothing changed.'; Read-Host 'Enter'; exit 1 }
    if (-not (Test-Path $hvciKey)) { New-Item $hvciKey -Force | Out-Null }
    Set-ItemProperty $hvciKey -Name Enabled -Value 0 -Type DWord
    cmd /c 'bcdedit /set {current} hypervisorlaunchtype off' | Out-Host
    Write-Host "Done. Backup: $state. Reboot, then run this script again: 'Hypervisor running now' should be False."
} else {
    $b = $null; if (Test-Path $state) { $b = Get-Content $state -Raw | ConvertFrom-Json }
    $en = 1; if ($b -and $b.HvciEnabled -ne $null) { $en = [int]$b.HvciEnabled }
    Set-ItemProperty $hvciKey -Name Enabled -Value $en -Type DWord
    if ($b -and $b.LaunchType -match '^(Off|off)$') { Write-Host 'hypervisorlaunchtype was already Off before; leaving it.' }
    else { cmd /c 'bcdedit /set {current} hypervisorlaunchtype auto' | Out-Host }
    Write-Host 'Restored. Reboot to apply. (Windows Security > Device security > Core isolation shows the result.)'
    if (Test-Path $state) { Remove-Item $state }
}
if ((Read-Host 'Reboot now? [y/N]') -match '^(y|yes)$') { Restart-Computer }
