# Installing UraxOS

> **Back up first.** Installing an operating system changes disk partitions. A wrong choice can
> erase Windows or your files. Copy anything important to another drive or the cloud first.

## What you need
- A PC with UEFI (any PC from the last ~10 years), 64-bit, 8 GB RAM or more, 64 GB free space.
- A USB stick of 16 GB or more (it will be erased).
- Graphics: AMD or Intel work out of the box. NVIDIA: use the **uraxos-nvidia** download.

## 1. Make the USB stick
1. Download the latest `*-disks` artifact from GitHub Actions (uraxos-image › latest run) and take
   the `.iso` inside it.
2. Write it with Fedora Media Writer (https://fedoraproject.org/workstation/download) or
   Rufus (https://rufus.ie) in DD mode.

## 2. Make room next to Windows (dual boot)
1. In Windows: Disk Management › right-click C: › Shrink Volume › at least 64 GB.
2. Turn off BitLocker on C: first if it is on (or keep your recovery key ready).
3. Leave the new space **unallocated**. Do not format it.

## 3. Install
1. Boot from the USB stick (boot menu key: often F12, F11, F8 or Esc).
2. The installer opens. In **Installation Destination** pick the disk, then
   **Custom/Advanced** and use only the **free space**. Do not delete Windows partitions.
3. Install, then restart and remove the USB stick.

## 4. First start
UraxOS greets you, connects to Wi-Fi and creates your first profile (the administrator).
If Windows is on the same PC, you are offered to copy your pictures, documents and wallpaper
(Windows itself is never changed).

## Secure Boot
UraxOS boots with Secure Boot on through Fedora's signed shim. NVIDIA drivers may ask you to
enroll a key once (the screen shows MOK Manager): pick *Enroll MOK* and use the password it shows.

## Getting back
- Bad update? Restart and pick the previous version in the boot menu, or Settings › Updates ›
  Roll back.
- To start Windows: pick *Windows Boot Manager* in the boot menu.
