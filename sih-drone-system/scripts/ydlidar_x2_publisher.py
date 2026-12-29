"""Forward real YDLIDAR X2 scans from the Pi to the live dashboard endpoint.

Requires the official YDLidar-SDK Python binding to be installed on the Pi.
The script intentionally has no synthetic-data mode.
"""

from __future__ import annotations

from datetime import datetime, timezone
import json
import math
import os
from pathlib import Path
import sys
import time
from urllib.error import URLError
from urllib.request import Request, urlopen


def backend_endpoint() -> str:
    configured = os.environ.get("BACKEND_URL", "http://127.0.0.1:3010/api/detections").rstrip("/")
    if not configured.endswith("/api/detections"):
        raise ValueError("BACKEND_URL must end with /api/detections")
    return f"{configured.rsplit('/', 1)[0]}/lidar/scan"


def publish_scan(endpoint: str, scan, token: str) -> int:
    points = []
    for point in scan.points:
        distance = float(point.range)
        angle = math.degrees(float(point.angle)) % 360.0
        if math.isfinite(distance) and 0.1 <= distance <= 8.0 and math.isfinite(angle):
            points.append({"angle_deg": angle, "distance_m": distance})
    if not points:
        return 0

    scan_time = float(scan.config.scan_time)
    payload = {
        "source": "ydlidar_x2",
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "scan_rate_hz": 1.0 / scan_time if math.isfinite(scan_time) and scan_time > 0 else 0.0,
        "points": points[:720],
    }
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    request = Request(endpoint, data=json.dumps(payload, separators=(",", ":")).encode(), headers=headers, method="POST")
    with urlopen(request, timeout=2.5) as response:
        if not 200 <= response.status < 300:
            raise RuntimeError(f"backend rejected scan with HTTP {response.status}")
    return min(len(points), 720)


def main() -> int:
    # Debian/Raspberry Pi OS may install the SDK wrapper here via its CMake
    # install script; Python 3.13 does not always include this legacy site path.
    local_sdk_site = Path("/usr/local/lib/python3/dist-packages")
    if local_sdk_site.is_dir():
        sys.path.insert(0, str(local_sdk_site))
    try:
        import ydlidar
    except ImportError:
        print("YDLidar-SDK Python binding is missing; install the official YDLidar-SDK first.", file=sys.stderr)
        return 2

    endpoint = backend_endpoint()
    token = os.environ.get("BACKEND_INGEST_TOKEN", "").strip()
    explicit_port = os.environ.get("LIDAR_SERIAL_PORT", "").strip()
    port = explicit_port or "/dev/ydlidar"

    ydlidar.os_init()
    laser = ydlidar.CYdLidar()
    ports = ydlidar.lidarPortList()
    if not explicit_port and ports:
        port = next(iter(ports.values()))

    laser.setlidaropt(ydlidar.LidarPropSerialPort, port)
    laser.setlidaropt(ydlidar.LidarPropSerialBaudrate, 115200)
    laser.setlidaropt(ydlidar.LidarPropLidarType, ydlidar.TYPE_TRIANGLE)
    laser.setlidaropt(ydlidar.LidarPropDeviceType, ydlidar.YDLIDAR_TYPE_SERIAL)
    laser.setlidaropt(ydlidar.LidarPropScanFrequency, 6.0)
    laser.setlidaropt(ydlidar.LidarPropSampleRate, 3)
    laser.setlidaropt(ydlidar.LidarPropSingleChannel, True)
    laser.setlidaropt(ydlidar.LidarPropMinAngle, -180.0)
    laser.setlidaropt(ydlidar.LidarPropMaxAngle, 180.0)
    laser.setlidaropt(ydlidar.LidarPropMinRange, 0.1)
    laser.setlidaropt(ydlidar.LidarPropMaxRange, 8.0)
    laser.setlidaropt(ydlidar.LidarPropIntenstiy, False)

    if not laser.initialize():
        print(f"YDLIDAR initialization failed: {laser.DescribeError()}", file=sys.stderr)
        return 1
    if not laser.turnOn():
        print(f"YDLIDAR scan did not start: {laser.DescribeError()}", file=sys.stderr)
        laser.disconnecting()
        return 1

    print(f"YDLIDAR X2 scan forwarding started on {port}; backend={endpoint}", flush=True)
    scan = ydlidar.LaserScan()
    try:
        while ydlidar.os_isOk():
            if not laser.doProcessSimple(scan):
                print("No scan received from YDLIDAR", file=sys.stderr, flush=True)
                time.sleep(0.1)
                continue
            try:
                count = publish_scan(endpoint, scan, token)
                if count:
                    print(f"forwarded real scan with {count} points", flush=True)
            except (OSError, URLError, RuntimeError, ValueError) as error:
                print(f"scan forwarding failed: {error}", file=sys.stderr, flush=True)
                time.sleep(0.5)
    except KeyboardInterrupt:
        pass
    finally:
        laser.turnOff()
        laser.disconnecting()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
