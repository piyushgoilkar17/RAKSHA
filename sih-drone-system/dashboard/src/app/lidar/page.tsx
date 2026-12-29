'use client';

import { useEffect, useMemo, useState } from 'react';
import { API_BASE_URL, type LidarLatestRecord } from '../../lib/api';

const VIEWBOX = 640;
const CENTER = VIEWBOX / 2;
const PLOT_RADIUS = 252;
const RANGE_OPTIONS = [2, 4, 6, 8];

export default function LidarPage() {
  const [latest, setLatest] = useState<LidarLatestRecord | null>(null);
  const [range, setRange] = useState(8);
  const [connectionError, setConnectionError] = useState(false);

  useEffect(() => {
    let active = true;
    const refresh = async () => {
      try {
        const response = await fetch(`${API_BASE_URL}/lidar/latest`, { cache: 'no-store' });
        if (!response.ok) throw new Error(`LiDAR API returned ${response.status}`);
        const payload = await response.json() as LidarLatestRecord;
        if (active) {
          setLatest(payload);
          setConnectionError(false);
        }
      } catch {
        if (active) setConnectionError(true);
      }
    };
    void refresh();
    const timer = window.setInterval(() => void refresh(), 800);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  const scan = latest?.scan ?? null;
  const visiblePoints = useMemo(() => (scan?.points ?? []).filter((point) => point.distance_m <= range), [scan, range]);
  const state = connectionError ? 'offline' : latest?.state ?? 'waiting';
  const statusTone = state === 'online' ? 'text-green-700 bg-green-50 border-green-200' : state === 'stale' ? 'text-orange-800 bg-orange-50 border-orange-200' : 'text-slate-700 bg-slate-100 border-slate-200';

  return (
    <div className="ops-page">
      <header className="ops-page-header">
        <div>
          <span className="ops-kicker">Edge sensor / YDLIDAR X2</span>
          <h1>2D LiDAR view</h1>
          <p>Live top-down scan received from the Raspberry Pi. A LiDAR return is a distance sample, not a person or survivor detection.</p>
        </div>
        <span className={`inline-flex items-center gap-2 rounded border px-3 py-2 font-mono text-xs font-bold uppercase ${statusTone}`}>
          <span className={`h-2 w-2 rounded-full ${state === 'online' ? 'bg-green-600' : state === 'stale' ? 'bg-orange-600' : 'bg-slate-500'}`} />
          {state === 'online' ? 'LIVE SCAN' : state === 'stale' ? 'SCAN STALE' : connectionError ? 'BACKEND OFFLINE' : 'WAITING FOR PI SCAN'}
        </span>
      </header>

      {connectionError && <div role="alert" className="ops-error">The backend LiDAR endpoint is unreachable. Check that the Windows backend is running and the browser can reach it.</div>}
      {state === 'waiting' && !connectionError && (
        <div role="status" className="rounded border border-orange-200 bg-orange-50 p-3 text-sm text-orange-900">
          <strong>Waiting for the Pi reader.</strong> The dashboard is ready, but no scan has arrived. The Pi must detect the USB serial adapter and run the YDLIDAR publisher before points appear here.
        </div>
      )}

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="LiDAR scan status">
        <Metric label="Sensor" value="YDLIDAR X2" />
        <Metric label="Scan rate" value={scan ? `${scan.scan_rate_hz.toFixed(1)} Hz` : '—'} />
        <Metric label="Samples in scan" value={scan ? String(scan.point_count) : '—'} />
        <Metric label="Last received" value={latest?.received_at ? new Date(latest.received_at).toLocaleTimeString() : 'Never'} />
      </section>

      <section className="ops-panel">
        <div className="ops-panel-header flex-wrap">
          <div><h2>Top-down range scan</h2><p className="mt-1 text-xs font-normal normal-case tracking-normal text-muted">0° is forward; distance is measured from the sensor.</p></div>
          <div className="flex items-center gap-2 font-mono text-xs" aria-label="Maximum display range">
            <span className="text-muted">RANGE</span>
            {RANGE_OPTIONS.map((option) => (
              <button key={option} type="button" aria-pressed={range === option} onClick={() => setRange(option)} className={`rounded border px-2.5 py-1.5 font-bold ${range === option ? 'border-blue-600 bg-blue-50 text-blue-800' : 'border-line bg-panel text-secondary hover:bg-hover'}`}>
                {option} m
              </button>
            ))}
          </div>
        </div>
        <div className="grid gap-4 p-3 lg:grid-cols-[minmax(0,1fr)_260px] lg:p-5">
          <div className="mx-auto w-full max-w-[660px] rounded border border-slate-700 bg-slate-950 p-2">
            <svg viewBox={`0 0 ${VIEWBOX} ${VIEWBOX}`} role="img" aria-label={`Polar LiDAR plot. ${visiblePoints.length} points within ${range} metres.`} className="block h-auto w-full">
              <rect width={VIEWBOX} height={VIEWBOX} fill="#07111d" />
              {[1, 2, 3, 4].map((step) => {
                const radius = PLOT_RADIUS * step / 4;
                return <g key={step}><circle cx={CENTER} cy={CENTER} r={radius} fill="none" stroke="#284157" strokeWidth="1" /><text x={CENTER + 4} y={CENTER - radius + 15} fill="#9aafc2" fontSize="11">{(range * step / 4).toFixed(0)}m</text></g>;
              })}
              {[0, 45, 90, 135].map((angle) => {
                const radians = angle * Math.PI / 180;
                const dx = Math.sin(radians) * PLOT_RADIUS;
                const dy = -Math.cos(radians) * PLOT_RADIUS;
                return <g key={angle}>
                  <line x1={CENTER - dx} y1={CENTER - dy} x2={CENTER + dx} y2={CENTER + dy} stroke="#1b3042" strokeWidth="1" />
                </g>;
              })}
              <text x={CENTER} y="25" textAnchor="middle" fill="#e2e8f0" fontSize="13" fontWeight="700">FRONT · 0°</text>
              <text x={CENTER} y={VIEWBOX - 11} textAnchor="middle" fill="#94a3b8" fontSize="12">BACK · 180°</text>
              <text x="16" y={CENTER + 4} fill="#94a3b8" fontSize="12">LEFT</text>
              <text x={VIEWBOX - 43} y={CENTER + 4} fill="#94a3b8" fontSize="12">RIGHT</text>
              {visiblePoints.map((point, index) => {
                const angle = point.angle_deg * Math.PI / 180;
                const radius = Math.min(point.distance_m / range, 1) * PLOT_RADIUS;
                return <circle key={`${index}-${point.angle_deg}`} cx={CENTER + Math.sin(angle) * radius} cy={CENTER - Math.cos(angle) * radius} r="2.5" fill="#38bdf8" opacity="0.9" />;
              })}
              <circle cx={CENTER} cy={CENTER} r="7" fill="#f8fafc" stroke="#38bdf8" strokeWidth="3" />
            </svg>
          </div>
          <aside className="space-y-3 text-sm">
            <div className="rounded border border-line bg-inset p-3">
              <div className="font-mono text-[11px] font-bold uppercase tracking-wider text-muted">Data status</div>
              <div className="mt-1 font-semibold">{state === 'online' ? 'Fresh scan received' : state === 'stale' ? 'No recent scan' : connectionError ? 'API not reachable' : 'No scan received yet'}</div>
              <p className="mt-1 text-xs text-muted">{latest?.age_ms != null ? `Last update ${Math.max(0, latest.age_ms / 1000).toFixed(1)} seconds ago.` : 'Only real scan data will be drawn.'}</p>
            </div>
            <div className="rounded border border-line bg-inset p-3">
              <div className="font-mono text-[11px] font-bold uppercase tracking-wider text-muted">Current limits</div>
              <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-secondary">
                <li>Range view only; no map localization.</li>
                <li>Scan held in backend memory, not saved to database.</li>
                <li>LiDAR points do not identify people on their own.</li>
              </ul>
            </div>
          </aside>
        </div>
      </section>

      <p className="text-xs text-muted">For source setup and the next hardware check, see <a className="font-semibold text-blue-700 underline" href="https://github.com/YDLIDAR/YDLidar-SDK">YDLIDAR SDK</a> and the project guide <code>docs/YDLIDAR_X2_SETUP.md</code>.</p>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return <div className="rounded border border-line bg-panel p-3"><div className="font-mono text-[11px] font-bold uppercase tracking-wider text-muted">{label}</div><div className="mt-1 font-semibold text-foreground">{value}</div></div>;
}
