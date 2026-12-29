# YDLIDAR X2 dashboard setup

The dashboard now has a **2D LiDAR** workspace and the backend exposes an authenticated scan-ingest endpoint. The scan view is live only when a Pi-side publisher is running; the page does not generate pretend points.

## Data path

```text
YDLIDAR X2 → USB serial adapter → Raspberry Pi → Wi-Fi → Windows backend → browser /lidar
```

The backend keeps only the latest scan in process memory. Scans are not written to Postgres and are cleared if the backend restarts. The UI marks scans stale if no new scan arrives for 3 seconds.

## 1. Confirm the Pi can see the adapter

From Windows PowerShell, SSH to the Pi (use its current Wi-Fi IP):

```powershell
ssh trushal@<PI_IP>
```

On the Pi, run:

```bash
lsusb
ls -l /dev/serial/by-id /dev/ttyUSB* /dev/ttyACM* 2>/dev/null
```

The adapter should appear as a USB serial bridge and a serial device, commonly `/dev/ttyUSB0` or `/dev/ttyACM0`. Prefer the stable `/dev/serial/by-id/...` path if available. **Until one appears, the reader cannot start.** In the current remote check, only the Pi's built-in USB hubs appeared and no serial device was present. Its kernel was also logging repeated USB over-current-change events. Do not apply GPIO or USB power workarounds blindly; inspect the adapter/cable and confirm the Pi's USB hardware state first.

The X2 is a 5 V sensor; its documented supply range is 4.8–5.2 V. Keep the sensor's separate supply wired through the intended YDLIDAR adapter. Do not join a second supply's 5 V output to the Pi's USB 5 V/VBUS line unless that adapter explicitly supports it. Check the board wiring/label before powering it.

## 2. Install the official SDK on the Pi

Use the official [YDLidar-SDK repository](https://github.com/YDLIDAR/YDLidar-SDK) and its build instructions to install the Python binding (`import ydlidar`). The project publisher is `scripts/ydlidar_x2_publisher.py`; it is configured for X2 serial at 115200 baud, triangle type, single-channel mode, 3K sample rate and 0.1–8 m range. The official SDK includes a Python scan example and documents the X2 serial settings.

Add the Pi login to the serial-device group once the adapter is enumerated, then sign out/in for the group change to apply:

```bash
sudo usermod -aG dialout trushal
```

## 3. Point the Pi publisher at the Windows backend

Find the **current Windows Wi-Fi IPv4 address** with `ipconfig`; it can change when Wi-Fi/hotspot changes. The backend must be running and reachable from the Pi on TCP 3010. Set `BACKEND_URL` to the backend's detections URL (the publisher derives `/api/lidar/scan` from it), and make `BACKEND_INGEST_TOKEN` available from the existing root-protected Pi environment file. Never paste the token into chat or commit it.

From the project folder on the Pi, run the publisher as the Pi user:

```bash
BACKEND_URL=http://<WINDOWS_IP>:3010/api/detections \
LIDAR_SERIAL_PORT=/dev/serial/by-id/<ADAPTER_ID> \
python3 scripts/ydlidar_x2_publisher.py
```

If the project environment already exports `BACKEND_INGEST_TOKEN`, the publisher uses it for the authenticated upload. Otherwise arrange the root-managed environment/service to pass it securely; do not put the token directly in the command or shell history. For the first live check, keep the command in the foreground over SSH. Once it reports real scans being forwarded, open the dashboard's **2D LiDAR** page. Service-manager integration can be added after the serial hardware and scan stream are confirmed.

## 4. Interpret the display

- **LIVE SCAN** means fresh samples reached the backend.
- **SCAN STALE** means the Pi stopped forwarding scans for more than 3 seconds.
- **WAITING FOR PI SCAN** means no publisher has delivered a scan yet.
- **BACKEND OFFLINE** means the dashboard cannot contact the API.

This is a planar distance view, not a georeferenced map and not a person detector. To place scans on a world map or use them for navigation, the project would additionally need sensor-to-drone mounting calibration, synchronized vehicle pose/heading, and a localization or SLAM pipeline.
