#!/usr/bin/env python3
"""Switch shadPS4's FSR host shader from the 16-bit (A_HALF) path to the 32-bit one.

The PS4's GPU (GCN 2 / GFX7, "Liverpool") has no 16-bit ALU instructions: Mesa's ACO
aborts on v_sub_f16 (Fedora RADV) or jumps to 0xffffffff (the PS4 Mesa) while compiling
fsr.comp at startup, before any game code runs. FidelityFX ships an FP32 path with the
same math; use it.
"""
import re
import sys

path = sys.argv[1]
src = open(path, encoding='utf-8').read()
out = src.replace('#define A_HALF\n', '')
out = out.replace('FSR_EASU_H', 'FSR_EASU_F').replace('FSR_RCAS_H', 'FSR_RCAS_F')
out = re.sub(r'\bFsrEasu([RGB])H\b', r'FsrEasu\1F', out)
for old, new in (('FsrEasuH(', 'FsrEasuF('), ('FsrRcasH(', 'FsrRcasF('),
                 ('FsrRcasLoadH', 'FsrRcasLoadF'), ('FsrRcasInputH', 'FsrRcasInputF'),
                 ('ASW2 p', 'ASU2 p')):
    out = out.replace(old, new)
out = re.sub(r'\bAH([1-4])\b', r'AF\1', out)

left = re.findall(r'\bA[HW][1-4]\b|A_HALF|FsrEasuH|FsrRcasH|_H\b', out)
if out == src or left:
    sys.exit(f'fsr-fp32: patch did not apply cleanly, left: {sorted(set(left))}')
open(path, 'w', encoding='utf-8').write(out)
print('fsr-fp32: FSR now uses the FP32 path')
