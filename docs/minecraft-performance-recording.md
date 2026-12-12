# Minecraft performance recording on PS4

Use the standard UraxOS Vulkan emulator and a dedicated offline test world. The
recorder requires Python 3.9 or newer. It reads performance counters as the
player, does not change system settings, and writes to a new local directory.
Keep the native GPU experiment disabled.

## Record on UraxOS

Close Minecraft and select its separate test save in UraxOS. Start the recorder
in a terminal in the signed-in player's graphical session. Bring Minecraft to
the front from its Home tile if needed.

```sh
python3 urax-mc-record.py record "$HOME/mc-run-01" --seconds 900
```

The recorder samples once a second. It collects process CPU and RSS, GpuComm
CPU, available RAM and swap, I/O, and available CPU/GPU clocks, load, and
temperature. A blank metric means the kernel or device did not expose a reading.
CPU use is expressed in percent of one core, so a multithreaded process can
exceed 100%. When MangoHud is installed, the Vulkan layer records frame times
without displaying its HUD. The UraxOS launcher still uses its normal Vulkan
executable. No MangoHud settings are saved outside the result directory and
uploading is disabled.

In a second terminal, mark the moment the camera starts each repeat. Reuse the
same vantage point and movement; keep the world, texture pack, render distance,
and video settings constant. Use any representative in-world scene and complete
the same 10-second movement at roughly 1, 5, and 12 minutes after entry. If the
world takes longer to load, extend the recording duration.

```sh
python3 urax-mc-record.py mark "$HOME/mc-run-01" camera-repeat-1
python3 urax-mc-record.py report "$HOME/mc-run-01"
```

The system timeline starts when the recorder launches. The frame log has its
own zero, shortly after MangoHud initialization. Each mark records the latest
flushed frame timestamp, where available. The report compares the 10 seconds
after each mark and labels incomplete windows. Both those windows and minute
summaries show average FPS, median frametime, and p95 frametime. Use the marked
in-world intervals for comparison because the minute summaries include loading.
If there is no frame log, use the system samples for diagnosis and omit FPS
claims. Closing the game ends sampling. Ending the sampler need not close
Minecraft, so close the test game from Home and restore the original save.

To collect system counters from a process that is already running, add
`--pid PID` to the record command. This mode does not add frame logging.

Keep the raw frame logs and hardware traces local. MangoHud includes hardware
and software details in its logs.

## Capture an existing PS4 Klog stream

If the owner's PS4 already provides a GoldHEN Klog stream on the local network,
run the read-only recorder from the computer:

```sh
python ps4-klog-record.py PS4_ADDRESS ps4-klog-run --seconds 900
```

The command saves the exact received bytes in `kernel.log`. The offsets and
local receipt times are in `receipts.jsonl`; those times include network delay.
The recorder sends no commands, stops at the requested duration or 32 MiB,
and refuses to overwrite a previous run. Leave raw kernel logs local.

Klog records only the messages the console emits. A Klog recording does not
guarantee Minecraft thread scheduling, GPU submissions, or per-frame events.
If those events are absent, use the authorized profiling path below.

### First Minecraft Klog capture

A physical PS4 running PlayStation system software with GoldHEN emitted a real
Klog stream during Minecraft CUSA00265 gameplay. The observed game startup was
38.8 seconds after the recorder connected. The snapshot through 255.2 seconds
contained 662 lines, including 19 save-service messages after startup. The owner
reported smooth play on the Elytra map.

There were no identified per-frame timing events, GPU command submissions, or
scheduler switches in that gameplay segment. This stream verifies application
startup and save-service activity. It does not establish an FPS number or show
how Minecraft's render work was scheduled.

### Dedicated Elytra race capture

The live Klog connection was restarted before the race. The start signal was
logged at about 54 seconds and the owner reported the race complete at about
261 seconds. The finished recording contains 5,935 bytes across 66 lines.
All bytes match the receipt index. The stream included save activity and one
system memory snapshot at 68.72 seconds. Its printed RSS value was 752.8 and
swap-out was 0.0; the message did not label units or attribute RSS to Minecraft.

No frame timings, CPU utilization counters, GPU command submissions, scheduler
events, or identified GPU faults were emitted in this capture. Klog exposed
application and system diagnostics but did not provide a hardware performance
timeline for the race.

### GoldHEN overlay snapshots on the physical PS4

The owner supplied two screenshots for the same game on PlayStation system
software. The values below are transcribed as displayed:

| Overlay label | Minecraft main menu | In the world |
| --- | ---: | ---: |
| CPU Usage Average | 8% | 34% |
| CPU Usage (first displayed value) | 10% | 48% |
| RAM | 2,322 / 6,144 MB (38%) | 2,329 / 6,144 MB (38%) |
| VRAM | 111 / 2,560 MB (4%) | 111 / 2,560 MB (4%) |
| CPU temperature | 66 °C | 67 °C |
| SoC temperature | 63 °C | 64 °C |

The displayed average CPU utilization rose by 26 percentage points, and RAM
rose by 7 MB between these two readings. This is a point comparison, not a
time series or a measurement of Minecraft's process-specific memory. VRAM
occupancy is distinct from GPU execution utilization. The frames are not
counted in either screenshot.

## Collect the equivalent trace from PlayStation system software

The comparison requires an authorized PS4 development environment that can run
and profile Minecraft: PlayStation 4 Edition (CUSA00265 v01.95) or a matching
build supplied by its publisher. Access to the developer tools alone does not
establish that the retail executable can be profiled. Confirm title support
with the publisher or Sony before collecting measurements.

Capture matched ten-second windows of the same offline camera route after
approximately 1, 5, and 12 minutes:

- CPU timeline with per-thread running and blocked time, sampled stacks where
  available, and game-to-render-thread dependencies.
- GPU timeline with graphics and compute queue activity, frame boundaries,
  queue waits, and CPU-to-GPU synchronization when the profiler exposes it.
- Memory and I/O counters where supported, alongside the exact game build,
  system version, console model, and trace timestamps.

Use the same world, settings, and camera route in UraxOS. Compare event order
and elapsed times at each frame boundary. Keep any publisher-provided trace
in the approved project environment.

[SN Systems Razor CPU presentation](https://llvm.org/devmtg/2017-03/assets/slides/delivering_sample_based_pgo_for_playstation_r_4.pdf)
and [Sony PlayStation developer access](https://sonyinteractive.com/en/news/blog/showing-your-game-to-playstation/).
