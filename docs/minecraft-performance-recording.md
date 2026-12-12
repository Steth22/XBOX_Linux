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

## Compare with the official PS4 system

Record the same camera movements in the same version of Minecraft using the PS4
SHARE feature or an available HDMI recorder. Use the same capture method for both
systems whenever comparing video. Confirm that the capture actually preserves
60 images per second before using it to verify 60 FPS. On a moving view, count
distinct rendered frames over equal windows. A 60 Hz signal can contain repeated
frames, and a 30 FPS export cannot verify 60 distinct frames. Official recording
does not expose the original game's internal CPU or GPU counters.

Copy the original clip from Capture Gallery using the controller's OPTIONS
button and Copy to USB Storage Device. Note the start times of the movements
within the clip. Run the comparison on the computer with FFmpeg in PATH or
with the Python package imageio-ffmpeg installed:

```sh
python urax-mc-record.py reference minecraft-stock.mp4 --at 60 --at 300 --at 720
```

The report separates the capture rate from an estimate of how often the image
changed in the center of the screen. Camera movement is required for interpreting
that estimate. A recording that samples fewer than 60 images per second is
insufficient to establish a 60 FPS result. Incomplete intervals are flagged
and omitted from the estimated rate.

Sony's public recording instructions are at
[How to capture gameplay on PS4](https://www.playstation.com/en-us/support/games/ps4-capture-gameplay-screenshots/).
MangoHud's options are documented in the
[MangoHud README](https://github.com/flightlessmango/MangoHud#hud-configuration).
Sony also documents
[copying a PS4 capture to USB](https://www.playstation.com/en-gb/support/games/ps4-edit-share-screenshots-clips/).
