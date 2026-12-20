// One place that talks to the server. Every call returns the `data` field of the
// response or throws an ApiError carrying the server's { code, message, details }.

const BASE = (import.meta.env.VITE_API_URL || 'http://localhost:4000/api').replace(/\/$/, '');

export class ApiError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function request(method, path, body) {
  let res;
  try {
    res = await fetch(BASE + path, {
      method,
      headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'NETWORK', 'Cannot reach the server. Check that the API is running.');
  }

  if (res.status === 204) return null;
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    throw new ApiError(res.status, 'BAD_RESPONSE', 'The server sent something unreadable.');
  }
  if (!res.ok) {
    const e = json?.error;
    throw new ApiError(res.status, e?.code || 'ERROR', e?.message || 'Request failed', e?.details);
  }
  return json?.data ?? null;
}

const get = (path) => request('GET', path);
const send = (method, path, body) => request(method, path, body ?? {});

export const api = {
  health: () => get('/health'),

  listShows: () => get('/shows'),
  createShow: (body) => send('POST', '/shows', body),
  getShow: (id) => get(`/shows/${id}`),
  updateShow: (id, body) => send('PATCH', `/shows/${id}`, body),
  moveCue: (id, body) => send('PATCH', `/shows/${id}/cue`, body),

  listEquipment: (showId) => get(`/shows/${showId}/equipment`),
  createEquipment: (showId, body) => send('POST', `/shows/${showId}/equipment`, body),
  updateEquipment: (id, body) => send('PATCH', `/equipment/${id}`, body),
  deleteEquipment: (id) => request('DELETE', `/equipment/${id}`),
  swapFixture: (showId, body) => send('POST', `/shows/${showId}/cues/swap-fixture`, body),
  listCues: (showId) => get(`/shows/${showId}/cues`),
  createCue: (showId, body) => send('POST', `/shows/${showId}/cues`, body),
  updateCue: (id, body) => send('PATCH', `/cues/${id}`, body),
  deleteCue: (id) => request('DELETE', `/cues/${id}`),

  preview: (showId, body) => send('POST', `/shows/${showId}/blast-radius/preview`, body),
  getReport: (showId) => get(`/shows/${showId}/report`),
  listIncidents: (showId) => get(`/shows/${showId}/incidents`),
  createIncident: (showId, body) => send('POST', `/shows/${showId}/incidents`, body),
  getIncident: (id) => get(`/incidents/${id}`),
  changeStatus: (id, body) => send('PATCH', `/incidents/${id}/status`, body),
  addNote: (id, text) => send('POST', `/incidents/${id}/timeline`, { text }),
  tickStep: (id, stepIndex) => send('PATCH', `/incidents/${id}/runbook-step`, { stepIndex }),
};
