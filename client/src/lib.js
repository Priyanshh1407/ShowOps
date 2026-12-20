// Small shared helpers and constants. The status flow mirrors server/src/engine/incidentState.js;
// the server still enforces it, the client only uses it to enable the right buttons.

export const OPEN_STATUSES = ['detected', 'acknowledged', 'mitigating', 'mitigated'];
export const ACTIVE_STATUSES = ['detected', 'acknowledged', 'mitigating']; // the ones that affect live cue status
export const STATUS_ORDER = [
  'detected',
  'acknowledged',
  'mitigating',
  'mitigated',
  'resolved',
  'reviewed',
];
export const TRANSITIONS = {
  detected: ['acknowledged'],
  acknowledged: ['mitigating'],
  mitigating: ['mitigated'],
  mitigated: ['resolved', 'mitigating'],
  resolved: ['reviewed'],
  reviewed: [],
};

export const FAILURE_MODES = [
  { id: 'no_output', label: 'No output' },
  { id: 'freeze', label: 'Freeze' },
  { id: 'power_loss', label: 'Power loss' },
  { id: 'signal_loss', label: 'Signal loss' },
  { id: 'overheat', label: 'Overheat' },
];
// The API address from VITE_API_URL, made forgiving: a trailing slash is dropped and "/api" is added
// if it was left off, because a missing "/api" would make every request 404 after a deploy.
export function apiBase(raw) {
  const url = String(raw || 'http://localhost:4000/api')
    .trim()
    .replace(/\/+$/, '');
  return url.endsWith('/api') ? url : `${url}/api`;
}

// What an open incident takes down right now (recomputed from the current rig), falling back to the
// frozen record from detection for incidents that are worked around or finished.
export const radiusOf = (incident) => incident.liveRadius || incident.blastRadius;

export const modeLabel = (id) => FAILURE_MODES.find((m) => m.id === id)?.label ?? id;

// The failure that most often happens to each kind of kit, used as the picker's default.
const DEFAULT_MODE = {
  console: 'freeze',
  power: 'power_loss',
  led_processor: 'signal_loss',
  dimmer: 'no_output',
};
export const defaultMode = (type) => DEFAULT_MODE[type] || 'no_output';

// Spike-tape colours: crews mark cases and stage floors by department.
export const TAPE = { lighting: '#5b8def', sound: '#e6c229', video: '#e2559b', power: '#d8d8d8' };

export function fmtDuration(totalSec) {
  const s = Math.max(0, Math.round(totalSec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${String(m).padStart(2, '0')}:${ss}`;
}

export const fmtClock = (d) => new Date(d).toLocaleTimeString('en-GB', { hour12: false });

export function fmtAgo(from, now = Date.now()) {
  const sec = Math.max(0, Math.round((now - new Date(from).getTime()) / 1000));
  if (sec < 60) return `${sec} s`;
  if (sec < 3600) return `${Math.floor(sec / 60)} min`;
  return `${Math.floor(sec / 3600)} h ${Math.floor((sec % 3600) / 60)} min`;
}

export const SEV_RANK = { SEV1: 0, SEV2: 1, SEV3: 2 };

// [22, 23, 24, 30] -> "22–24, 30"
export function fmtRanges(numbers) {
  const sorted = [...numbers].sort((a, b) => a - b);
  const out = [];
  for (let i = 0; i < sorted.length; i += 1) {
    let j = i;
    while (j + 1 < sorted.length && sorted[j + 1] === sorted[j] + 1) j += 1;
    out.push(j > i + 0 ? `${sorted[i]}–${sorted[j]}` : String(sorted[i]));
    i = j;
  }
  return out.join(', ') || 'none';
}
