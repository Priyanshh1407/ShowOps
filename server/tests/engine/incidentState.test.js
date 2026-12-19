const {
  TRANSITIONS,
  transition,
  runbookComplete,
  computeMetrics,
} = require('../../src/engine/incidentState');

const T0 = new Date('2026-12-21T20:00:00Z');
const at = (sec) => new Date(T0.getTime() + sec * 1000);
const incident = (status, extra = {}) => ({
  status,
  timestamps: { detectedAt: T0 },
  runbookProgress: [],
  ...extra,
});

const STATUSES = Object.keys(TRANSITIONS);

describe('transition', () => {
  const allowedMoves = STATUSES.flatMap((from) => TRANSITIONS[from].map((to) => [from, to]));

  it.each(allowedMoves)('%s -> %s succeeds and stamps its timestamp', (from, to) => {
    const now = at(60);
    const result = transition(incident(from, { mitigationNote: 'swapped pack' }), to, { now });

    expect(result.status).toBe(to);
    expect(result.timestamps[`${to}At`]).toEqual(now);
    expect(result.timestamps.detectedAt).toEqual(T0);
    expect(result.timelineEntry).toEqual({ at: now, kind: 'status', text: `${from} -> ${to}` });
  });

  const disallowedMoves = STATUSES.flatMap((from) =>
    STATUSES.filter((to) => !TRANSITIONS[from].includes(to)).map((to) => [from, to]),
  );

  it.each(disallowedMoves)(
    '%s -> %s throws INVALID_TRANSITION with the allowed list',
    (from, to) => {
      expect(() => transition(incident(from), to)).toThrow(
        expect.objectContaining({
          status: 409,
          code: 'INVALID_TRANSITION',
          details: { from, to, allowed: TRANSITIONS[from] },
        }),
      );
    },
  );

  it('mitigated -> mitigating (workaround failed) is allowed and keeps the first mitigatingAt', () => {
    const first = at(100);
    const result = transition(
      incident('mitigated', { timestamps: { detectedAt: T0, mitigatingAt: first } }),
      'mitigating',
      { now: at(500) },
    );

    expect(result.status).toBe('mitigating');
    expect(result.timestamps.mitigatingAt).toEqual(first);
  });

  it('does not modify the incident it is given', () => {
    const input = Object.freeze({
      status: 'detected',
      timestamps: Object.freeze({ detectedAt: T0 }),
      runbookProgress: Object.freeze([]),
    });

    expect(() => transition(input, 'acknowledged')).not.toThrow();
    expect(input.status).toBe('detected');
  });

  it('adds the note to the timeline text', () => {
    const result = transition(incident('detected'), 'acknowledged', { note: 'on my way' });

    expect(result.timelineEntry.text).toBe('detected -> acknowledged: on my way');
  });

  it('marks equipment for recovery only on resolve', () => {
    const resolved = transition(incident('mitigated', { mitigationNote: 'ok' }), 'resolved');
    const acked = transition(incident('detected'), 'acknowledged');

    expect(resolved.equipmentRecovered).toBe(true);
    expect(acked.equipmentRecovered).toBe(false);
  });

  describe('resolve precondition', () => {
    it('refuses resolve with no mitigation note and an incomplete runbook', () => {
      const inc = incident('mitigated', { runbookProgress: [{ stepIndex: 0 }] });

      expect(() => transition(inc, 'resolved', { runbookStepCount: 3 })).toThrow(
        expect.objectContaining({ status: 409, code: 'RESOLVE_PRECONDITION' }),
      );
    });

    it('allows resolve with an existing mitigation note', () => {
      const inc = incident('mitigated', { mitigationNote: 'moved load to DIM-4' });

      expect(transition(inc, 'resolved', { runbookStepCount: 3 }).status).toBe('resolved');
    });

    it('allows resolve when a note is sent with the resolve', () => {
      const result = transition(incident('mitigated'), 'resolved', { note: 'pack replaced' });

      expect(result.mitigationNote).toBe('pack replaced');
    });

    it('allows resolve with a complete runbook and no note', () => {
      const inc = incident('mitigated', {
        runbookProgress: [{ stepIndex: 2 }, { stepIndex: 0 }, { stepIndex: 1 }],
      });

      expect(transition(inc, 'resolved', { runbookStepCount: 3 }).status).toBe('resolved');
    });

    it('a note sent while mitigating becomes the mitigation note', () => {
      const result = transition(incident('mitigating'), 'mitigated', { note: 'on spare pack' });

      expect(result.mitigationNote).toBe('on spare pack');
    });
  });
});

describe('runbookComplete', () => {
  it('is true only when every step is ticked, in any order', () => {
    expect(runbookComplete([{ stepIndex: 1 }, { stepIndex: 0 }], 2)).toBe(true);
    expect(runbookComplete([{ stepIndex: 0 }], 2)).toBe(false);
    expect(runbookComplete([], 0)).toBe(false);
  });
});

describe('computeMetrics', () => {
  const done = (ack, mit, res) => ({
    status: 'resolved',
    timestamps: {
      detectedAt: T0,
      acknowledgedAt: at(ack),
      mitigatedAt: at(mit),
      resolvedAt: at(res),
    },
  });

  it('computes MTTA, MTTM and MTTR in seconds from fixed timestamps', () => {
    const metrics = computeMetrics([done(30, 300, 900), done(90, 500, 1500)]);

    expect(metrics).toEqual({ count: 2, openCount: 0, mttaSec: 60, mttmSec: 400, mttrSec: 1200 });
  });

  it('uses mitigatedAt for MTTM, not mitigatingAt', () => {
    const inc = done(30, 300, 900);
    inc.timestamps.mitigatingAt = at(120);

    expect(computeMetrics([inc]).mttmSec).toBe(300);
  });

  it('excludes open incidents from MTTR', () => {
    const open = {
      status: 'mitigated',
      timestamps: { detectedAt: T0, acknowledgedAt: at(10), mitigatedAt: at(100) },
    };
    const metrics = computeMetrics([done(30, 300, 900), open]);

    expect(metrics.openCount).toBe(1);
    expect(metrics.mttrSec).toBe(900);
    expect(metrics.mttaSec).toBe(20);
  });

  it('returns null metrics when there is nothing to average', () => {
    expect(computeMetrics([])).toEqual({
      count: 0,
      openCount: 0,
      mttaSec: null,
      mttmSec: null,
      mttrSec: null,
    });
  });
});
