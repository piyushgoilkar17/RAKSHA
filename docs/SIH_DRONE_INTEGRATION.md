# SIH Drone integration guide

## Repository layout

| Path | Purpose |
| --- | --- |
| `src/`, `public/`, root `package.json` | The current RAKSHA Vite/React frontend from this repository. |
| `backend/` | RAKSHA's original FastAPI image-analysis backend. |
| `sih-drone-system/backend/` | The SIH Express API, launcher, event ingestion, and mission services. |
| `sih-drone-system/dashboard/` | The SIH Next.js operations dashboard, including launcher and LiDAR pages. |
| `sih-drone-system/ai/`, `scripts/` | Pi detection, camera/evidence delivery, telemetry, and YDLIDAR X2 publisher. |
| `sih-drone-system/database/`, `docker-compose.yml` | PostgreSQL/PostGIS schema and local database services. |
| `sih-drone-system/docs/` | System architecture, setup, safety boundaries, and hardware runbooks. |

The root frontend and the SIH operations dashboard are both retained. They are
separate apps, and their existing API contracts have not been silently merged.
Use the SIH dashboard and launcher for the full Pi/PX4/LiDAR runtime.

## Run the RAKSHA frontend

From the repository root:

```bash
npm install
npm run dev
```

The Vite app serves on port 3000. Its existing FastAPI backend is documented in
the root project files and is separate from the SIH Express backend.

## Run the SIH Drone system

Follow [`sih-drone-system/README.md`](../sih-drone-system/README.md) and
[`sih-drone-system/docs/LAUNCHER.md`](../sih-drone-system/docs/LAUNCHER.md).
Run the Windows launcher scripts from inside `sih-drone-system/`; this keeps
their project-relative paths, Docker files, and dashboard configuration valid.
The launcher opens the SIH operations dashboard and manages the backend,
PostgreSQL/PostGIS, and optional PX4 SITL workers.

The Raspberry Pi has its own setup and remains an edge runtime. Its camera,
detector, evidence delivery, and LiDAR publisher communicate with the Windows
backend over the local network. Use the Pi runbooks under
[`sih-drone-system/docs/`](../sih-drone-system/docs/) and set the current LAN
addresses in local configuration; hotspot addresses can change.

## YDLIDAR X2

The Pi publisher is
[`sih-drone-system/scripts/ydlidar_x2_publisher.py`](../sih-drone-system/scripts/ydlidar_x2_publisher.py).
It forwards real scans to the SIH backend's authenticated LiDAR endpoint. The
SIH dashboard page is `/lidar`. Follow
[`sih-drone-system/docs/YDLIDAR_X2_SETUP.md`](../sih-drone-system/docs/YDLIDAR_X2_SETUP.md)
for wiring, SDK, credentials, and serial-device checks. The page reports stale
when the Pi is not sending scans; it does not synthesize scan points.

## Safety and deployment

PX4 SITL and physical Pixhawk profiles remain separate. The imported system's
mission execution safeguards and human control requirements are documented in
its launcher and project reports. Do not copy local `.env` files or Pi tokens
into this repository. Configure deployment secrets in the host's secret store
using the checked-in `.env.example` files as variable-name references.
