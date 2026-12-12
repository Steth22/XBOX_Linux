#!/usr/bin/env python3
"""Record local shadPS4 frame timing and Linux performance counters."""

import argparse
import csv
import json
import math
import os
from pathlib import Path
import re
import shutil
import signal
import statistics
import subprocess
import sys
import time

PROC = Path("/proc")
SYS = Path("/sys")
INSTALLER = "/usr/libexec/urax/svc/installer"
TITLE = "CUSA00265"
COLUMNS = (
    "elapsed_s", "pid", "process_cpu_pct", "gpucomm_cpu_pct", "process_rss_kib",
    "mem_available_kib", "swap_used_kib", "io_read_bytes", "io_write_bytes",
    "cpu_mhz_mean", "cpu_mhz_low", "cpu_temp_c", "gpu_busy_pct", "gpu_mhz",
    "gpu_temp_c", "gpu_vram_mib", "gpu_gtt_mib",
)


def read(path):
    try:
        return path.read_text(encoding="utf-8").strip()
    except OSError:
        return ""


def number(path, scale=1):
    return as_number(read(path), scale)


def as_number(value, scale=1):
    try:
        result = float(value) / scale
    except (TypeError, ValueError):
        return None
    return result if math.isfinite(result) else None


def fields(path):
    return dict(line.split(":", 1) for line in read(path).splitlines() if ":" in line)


def field_number(values, name):
    value = values.get(name, "").split()
    return as_number(value[0]) if value else None


def process_stat(path):
    tail = read(path).rpartition(")")[2].split()
    if len(tail) < 20 or tail[0] in ("Z", "X"):
        return None
    return int(tail[19]), int(tail[11]) + int(tail[12])


def cpu_usage(current, previous, seconds, ticks):
    if current is None or previous is None or seconds <= 0 or current[0] != previous[0]:
        return None
    return round((current[1] - previous[1]) * 100 / ticks / seconds, 1)


def temperature(directories, driver_names):
    for directory in directories:
        if read(directory / "name") in driver_names:
            for sensor in sorted(directory.glob("temp*_input")):
                value = number(sensor, 1000)
                if value is not None:
                    return value
    return None


def gpu_clock(gpu):
    for line in read(gpu / "pp_dpm_sclk").splitlines():
        tokens = line.split()
        if len(tokens) >= 3 and tokens[-1] == "*":
            return as_number(tokens[1].lower().removesuffix("mhz"))
    return None


class Sampler:
    def __init__(self, pid):
        self.process = PROC / str(pid)
        self.ticks = os.sysconf("SC_CLK_TCK")
        self.cpu_freq = sorted((SYS / "devices/system/cpu").glob("cpu[0-9]*/cpufreq/scaling_cur_freq"))
        self.hwmon = sorted((SYS / "class/hwmon").glob("hwmon*"))
        self.gpu = next(
            (card / "device" for card in sorted((SYS / "class/drm").glob("card[0-9]*"))
             if read(card / "device/vendor") == "0x1002"),
            SYS / "class/drm/unavailable",
        )
        self.gpu_hwmon = sorted((self.gpu / "hwmon").glob("hwmon*"))
        self.thread = None
        self.started = None
        self.previous = (0, None, None)

    def sample(self, elapsed):
        current = process_stat(self.process / "stat")
        if current is None or (self.started is not None and current[0] != self.started):
            return None
        self.started = current[0]
        if self.thread is None or not self.thread.exists():
            self.thread = next(
                (task / "stat" for task in (self.process / "task").glob("[0-9]*")
                 if read(task / "comm") == "GpuComm"),
                None,
            )
        thread = process_stat(self.thread) if self.thread else None
        last, last_process, last_thread = self.previous
        self.previous = elapsed, current, thread
        mem = fields(PROC / "meminfo")
        status = fields(self.process / "status")
        io = fields(self.process / "io")
        swap_total, swap_free = (field_number(mem, key) for key in ("SwapTotal", "SwapFree"))
        clocks = [x for path in self.cpu_freq if (x := number(path, 1000)) is not None]
        return (
            round(elapsed, 3), self.process.name,
            cpu_usage(current, last_process, elapsed - last, self.ticks),
            cpu_usage(thread, last_thread, elapsed - last, self.ticks),
            field_number(status, "VmRSS"), field_number(mem, "MemAvailable"),
            swap_total - swap_free if swap_total is not None and swap_free is not None else None,
            field_number(io, "read_bytes"), field_number(io, "write_bytes"),
            round(statistics.mean(clocks), 1) if clocks else None,
            min(clocks) if clocks else None,
            temperature(self.hwmon, {"k10temp", "zenpower", "coretemp"}),
            number(self.gpu / "gpu_busy_percent"), gpu_clock(self.gpu),
            temperature(self.gpu_hwmon, {"amdgpu"}),
            number(self.gpu / "mem_info_vram_used", 1024**2),
            number(self.gpu / "mem_info_gtt_used", 1024**2),
        )


def start_minecraft(output, duration):
    native = Path.home() / ".local/state/urax-native-gpu/enabled"
    if native.exists():
        raise ValueError("Disable the experimental native GPU opt-in before recording.")
    if not Path(INSTALLER).is_file():
        raise ValueError("The UraxOS PS4 installer is missing.")
    for name in PROC.glob("[0-9]*/comm"):
        if read(name) == "shadps4":
            raise ValueError("Close the running PS4 game before starting a recording.")
    env = os.environ.copy()
    env.pop("MANGOHUD_CONFIG", None)
    env.pop("MANGOHUD_CONFIGFILE", None)
    for name in ("URAX_NATIVE_GPU", "URAX_NATIVE_GPU_RUN", "URAX_NATIVE_GPU_REPLAY", "URAX_NATIVE_GPU_ANALYZE"):
        env.pop(name, None)
    env["MANGOHUD"] = "0"
    frames = output / "frames"
    frames.mkdir()
    hud = shutil.which("mangohud") is not None
    if hud:
        config = output / "MangoHud.conf"
        config.write_text(
            f"no_display\nautostart_log=1\nlog_interval=0\nlog_duration={duration}\n"
            f"output_folder={frames}\npermit_upload=0\nupload_logs=0\n",
            encoding="utf-8",
        )
        env.update(MANGOHUD="1", MANGOHUD_CONFIGFILE=str(config))
    game = subprocess.Popen(
        [INSTALLER, "--launch-ps4", TITLE], env=env,
        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    )
    return game, hud


def record(args):
    output = args.output.resolve()
    if "\n" in str(output) or "\r" in str(output):
        raise ValueError("The recording path must be on one line.")
    if not PROC.is_dir() or not (PROC / "meminfo").is_file():
        raise ValueError("Recording requires Linux or UraxOS.")
    if args.pid is not None and process_stat(PROC / str(args.pid) / "stat") is None:
        raise ValueError("The selected process is unavailable.")
    if args.pid is None and os.geteuid() == 0:
        raise ValueError("Launch the recorder from the player's user session.")
    output.mkdir(mode=0o700, parents=True)
    started = time.monotonic()
    game, hud = (None, False) if args.pid is not None else start_minecraft(output, args.seconds)
    pid = args.pid if game is None else game.pid
    sampler = Sampler(pid)
    metadata = {
        "pid": pid,
        "start_monotonic_s": started,
        "duration_s": args.seconds,
        "requested_frame_logging": hud,
        "title": TITLE if game is not None else None,
    }
    with (output / "markers.csv").open("w", encoding="utf-8", newline="") as file:
        csv.writer(file).writerow(("elapsed_s", "label", "frame_log", "frame_elapsed_s"))
    (output / "run.json").write_text(json.dumps(metadata, indent=2) + "\n", encoding="utf-8")
    stopped = False

    def stop(_signal, _frame):
        nonlocal stopped
        stopped = True

    old_handlers = {sig: signal.signal(sig, stop) for sig in (signal.SIGTERM, signal.SIGINT)}
    try:
        with (output / "telemetry.csv").open("w", encoding="utf-8", newline="", buffering=1) as file:
            writer = csv.writer(file)
            writer.writerow(COLUMNS)
            index = 0
            while not stopped and time.monotonic() < started + args.seconds:
                elapsed = time.monotonic() - started
                if game is not None and game.poll() is not None:
                    break
                row = sampler.sample(elapsed)
                if row is None:
                    break
                writer.writerow(row)
                index = max(index + 1, math.floor(elapsed) + 1)
                time.sleep(max(0, min(started + index, started + args.seconds) - time.monotonic()))
    finally:
        for sig, handler in old_handlers.items():
            signal.signal(sig, handler)
    game_failed = game is not None and game.poll() not in (None, 0) and not stopped
    if game_failed:
        print(f"Game exited with code {game.returncode}. Check the existing shadPS4 logs.", file=sys.stderr)
    result = summarize(output)
    (output / "summary.json").write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
    print(output)
    if result["frame_samples"] == 0:
        print("No frame log captured; only system telemetry is available.", file=sys.stderr)
    return 1 if game_failed else 0


def record_marker(args):
    info = json.loads((args.output / "run.json").read_text(encoding="utf-8"))
    elapsed = time.monotonic() - info["start_monotonic_s"]
    if not 0 <= elapsed <= info["duration_s"]:
        raise ValueError("This run is outside its recording window.")
    log = max(frame_logs(args.output), key=lambda path: path.stat().st_mtime, default=None)
    frame_elapsed = latest_frame_time(log) if log else None
    with (args.output / "markers.csv").open("a", encoding="utf-8", newline="") as file:
        csv.writer(file).writerow((round(elapsed, 3), args.label, log.name if log else None, frame_elapsed))


def frame_logs(output):
    return sorted(path for path in (output / "frames").glob("*.csv") if not path.stem.endswith("_summary"))


def frame_columns(rows):
    for row in rows:
        if "elapsed" in row and "frametime" in row:
            return row.index("elapsed"), row.index("frametime")
    return None


def parse_frames(rows, columns):
    elapsed, frame = columns
    for row in rows:
        if len(row) <= max(frame, elapsed):
            continue
        ms, seconds = as_number(row[frame]), as_number(row[elapsed], 10**9)
        if ms is not None and ms > 0 and seconds is not None and seconds >= 0:
            yield seconds, ms


def read_frames(path):
    with path.open(encoding="utf-8", errors="replace", newline="") as file:
        rows = csv.reader(file)
        columns = frame_columns(rows)
        return list(parse_frames(rows, columns)) if columns else []


def latest_frame_time(path):
    # Avoid reading the whole run on the device while the game is rendering.
    with path.open("rb") as file:
        header = file.read(4096).decode("utf-8", errors="replace").splitlines()
        columns = frame_columns(csv.reader(header))
        if columns is None:
            return None
        length = file.seek(0, os.SEEK_END)
        file.seek(max(0, length - 8192))
        tail = file.read().decode("utf-8", errors="replace").rsplit("\n", 1)[0].splitlines()
        if length > 8192:
            tail = tail[1:]
    return max((seconds for seconds, _ in parse_frames(csv.reader(tail), columns)), default=None)


def frame_metrics(values):
    if not values:
        return {"samples": 0}
    ranked = sorted(values)
    return {
        "samples": len(ranked),
        "average_fps": round(1000 / statistics.mean(ranked), 2),
        "median_frame_ms": round(statistics.median(ranked), 2),
        "p95_frame_ms": round(ranked[math.ceil(0.95 * len(ranked)) - 1], 2),
    }


def summarize(output):
    with (output / "telemetry.csv").open(encoding="utf-8", newline="") as file:
        telemetry = list(csv.DictReader(file))
    logs = {path.name: read_frames(path) for path in frame_logs(output)}
    by_minute = {}
    for filename, frames in logs.items():
        for seconds, ms in frames:
            by_minute.setdefault((filename, int(seconds // 60)), []).append(ms)
    windows = [
        {"frame_log": filename, "minute_from_frame_log_start": minute, **frame_metrics(values)}
        for (filename, minute), values in sorted(by_minute.items())
    ]
    repeats = []
    with (output / "markers.csv").open(encoding="utf-8", newline="") as file:
        for marker in csv.DictReader(file):
            elapsed = as_number(marker["frame_elapsed_s"])
            frames = logs.get(marker["frame_log"], [])
            end = elapsed + 10 if elapsed is not None else None
            # A partial or missing interval cannot be compared with a complete repeat.
            complete = bool(frames and end is not None and frames[-1][0] >= end)
            values = [ms for seconds, ms in frames if elapsed < seconds <= end] if complete else []
            repeats.append({"label": marker["label"], "complete_10s": complete, **frame_metrics(values)})
    return {
        "system_samples": len(telemetry),
        "frame_samples": sum(map(len, by_minute.values())),
        "frames_by_minute": windows,
        "marked_10s_repeats": repeats,
        "gpucomm_cpu_pct_max": max(
            (float(row["gpucomm_cpu_pct"]) for row in telemetry if row["gpucomm_cpu_pct"]),
            default=None,
        ),
        "process_rss_kib_peak": max(
            (float(row["process_rss_kib"]) for row in telemetry if row["process_rss_kib"]),
            default=None,
        ),
    }



def find_ffmpeg():
    executable = shutil.which("ffmpeg")
    if executable:
        return executable
    try:
        from imageio_ffmpeg import get_ffmpeg_exe
    except ImportError:
        raise ValueError("FFmpeg is missing; use ffmpeg in PATH or the imageio-ffmpeg package.") from None
    return get_ffmpeg_exe()


def analyze_reference(ffmpeg, video, start, window):
    filters = "crop=iw*0.6:ih*0.6,scale=160:90:flags=area,format=gray,showinfo,mpdecimate,showinfo"
    command = [
        ffmpeg, "-nostdin", "-hide_banner", "-loglevel", "info",
        "-protocol_whitelist", "file,pipe", "-ss", str(start), "-t", str(window),
        "-i", str(video), "-map", "0:v:0", "-an", "-sn", "-dn",
        "-vf", filters, "-fps_mode", "passthrough", "-f", "null", "-",
    ]
    result = subprocess.run(command, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL,
                            stderr=subprocess.PIPE, text=True, encoding="utf-8", errors="replace")
    if result.returncode:
        detail = "\n".join(result.stderr.splitlines()[-4:])
        raise ValueError(f"Could not read the reference clip at {start}s.\n{detail}")
    timestamps = {}
    for index, stamp in re.findall(
        r"Parsed_showinfo_(\d+) @ [^\]]+\] n:\s*\d+.*?pts_time:\s*([-+0-9.eE]+)",
        result.stderr,
    ):
        when = as_number(stamp)
        if when is not None and 0 <= when < window:
            timestamps.setdefault(int(index), []).append(when)
    indexes = sorted(timestamps)
    if len(indexes) != 2:
        raise ValueError(f"No comparable video frames at {start}s. Check the clip and start time.")
    decoded, changed = (timestamps[index] for index in indexes)
    span = decoded[-1] - decoded[0]
    cadence = (len(decoded) - 1) / span if span > 0 else 0
    complete = cadence > 0 and span + max(0.15, 2 / cadence) >= window
    return {
        "clip_start_s": start,
        "window_s": window,
        "complete_window": complete,
        "video_frames": len(decoded),
        "visibly_changed_frames_estimate": len(changed),
        "capture_rate_fps": round(cadence, 2) if cadence else None,
        "visible_update_rate_estimate_fps": round(len(changed) / window, 2) if complete else None,
        "capture_can_sample_60_fps": complete and cadence >= 59,
    }


def reference(args):
    video = args.video.resolve()
    if not video.is_file():
        raise ValueError("Choose a local gameplay video file.")
    if any(not math.isfinite(start) or start < 0 for start in args.at):
        raise ValueError("Use non-negative start times in seconds.")
    ffmpeg = find_ffmpeg()
    print(json.dumps({
        "measurement": "Visible changes in the center of the captured image during movement",
        "windows": [analyze_reference(ffmpeg, video, start, args.window) for start in args.at],
    }, indent=2))


def duration(value):
    seconds = int(value)
    if not 1 <= seconds <= 3600:
        raise argparse.ArgumentTypeError("Use 1 to 3600 seconds.")
    return seconds


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="action", required=True)
    capture = commands.add_parser("record", help="Launch Minecraft or sample a running process.")
    capture.add_argument("output", type=Path, help="New directory for local recording files.")
    capture.add_argument("--seconds", type=duration, default=900)
    capture.add_argument("--pid", type=int, help="Sample an existing process without attaching a frame logger.")
    mark = commands.add_parser("mark", help="Mark a repeated view or route in the system timeline.")
    mark.add_argument("output", type=Path)
    mark.add_argument("label")
    report = commands.add_parser("report", help="Summarize an existing recording.")
    report.add_argument("output", type=Path)
    stock = commands.add_parser("reference", help="Measure visible updates in a stock PS4 gameplay clip.")
    stock.add_argument("video", type=Path)
    stock.add_argument("--at", type=float, action="append", required=True, help="Start time in the clip; repeat for each camera movement.")
    stock.add_argument("--window", type=int, choices=range(1, 61), default=10, metavar="SECONDS")
    args = parser.parse_args()
    if args.action == "record":
        return record(args)
    if args.action == "mark":
        record_marker(args)
    elif args.action == "reference":
        reference(args)
    else:
        print(json.dumps(summarize(args.output), indent=2))


if __name__ == "__main__":
    try:
        sys.exit(main())
    except (OSError, ValueError) as error:
        sys.exit(str(error))
