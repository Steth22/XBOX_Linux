#!/usr/bin/env python3
"""Record an existing PS4 Klog stream to local files without sending commands."""

import argparse
from datetime import datetime, timezone
import json
from pathlib import Path
import socket
import sys
import time

MAX_BYTES = 32 * 1024**2
CHUNK_BYTES = 16 * 1024


def json_line(stream, value):
    stream.write(json.dumps(value, ensure_ascii=True) + "\n")


def record(host, port, output, seconds):
    output = output.resolve()
    # Connect first so an unreachable endpoint does not leave an empty recording.
    if output.exists():
        raise FileExistsError(f"Recording already exists: {output}")
    with socket.create_connection((host, port), timeout=5) as connection:
        output.mkdir(parents=True, mode=0o700)
        started_at = datetime.now(timezone.utc).isoformat()
        start = time.monotonic()
        deadline = start + seconds
        received = chunks = 0
        state = "duration_reached"
        try:
            with (output / "kernel.log").open("xb", buffering=0) as raw, (
                output / "receipts.jsonl"
            ).open("x", encoding="utf-8", buffering=1) as receipts:
                while received < MAX_BYTES:
                    remaining = deadline - time.monotonic()
                    if remaining <= 0:
                        break
                    connection.settimeout(min(1, remaining))
                    try:
                        data = connection.recv(min(CHUNK_BYTES, MAX_BYTES - received))
                    except socket.timeout:
                        continue
                    if not data:
                        state = "source_closed"
                        break
                    offset = received
                    timestamp = round(time.monotonic() - start, 6)
                    raw.write(data)
                    received += len(data)
                    chunks += 1
                    json_line(receipts, {
                        "elapsed_s": timestamp,
                        "offset": offset,
                        "bytes": len(data),
                    })
                else:
                    state = "size_limit"
        except KeyboardInterrupt:
            state = "stopped"
        except OSError:
            state = "io_error"
            raise
        finally:
            summary = {
                "source": "PS4 Klog",
                "started_utc": started_at,
                "elapsed_s": round(time.monotonic() - start, 3),
                "bytes_received": received,
                "chunks_received": chunks,
                "stop_reason": state,
            }
            (output / "recording.json").write_text(
                json.dumps(summary, indent=2) + "\n", encoding="utf-8"
            )
    return output, summary


def ranged_int(low, high):
    def parse(value):
        number = int(value)
        if not low <= number <= high:
            raise argparse.ArgumentTypeError(f"Use a value from {low} to {high}.")
        return number

    return parse


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("host", help="Address of your PS4 with an accessible Klog stream.")
    parser.add_argument("output", type=Path, help="New directory for the recording.")
    parser.add_argument("--port", type=ranged_int(1, 65535), default=3232)
    parser.add_argument("--seconds", type=ranged_int(1, 3600), default=900)
    args = parser.parse_args()
    try:
        output, summary = record(args.host, args.port, args.output, args.seconds)
    except OSError as error:
        parser.exit(1, f"Klog recording failed: {error}\n")
    print(f"{output}: {summary['bytes_received']} bytes ({summary['stop_reason']}).")
    if not summary["bytes_received"]:
        print("The source produced no log data during this capture.", file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(main())
