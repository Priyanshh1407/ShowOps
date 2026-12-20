const { buildReport } = require('../../src/engine/report');

const T0 = new Date('2026-12-21T14:00:00Z').getTime();
const at = (sec) => new Date(T0 + sec * 1000);

// Minimal incident as the aggregation returns it.
const inc = (code, department, severity, status, ts) => ({
  _id: `${code}-${ts.detectedAt}`,
  equipmentCode: code,
  equipmentName: `${code} name`,
  department,
  severity,
  status,
  failureMode: 'no_output',
  cueAtDetection: 10,
  timestamps: Object.fromEntries(Object.entries(ts).map(([k, s]) => [k, at(s)])),
});

describe('buildReport', () => {
  // Hand calculation (seconds after detection):
  //   lighting  DIM-3  ack 30, mitigated 300, resolved 900
  //   lighting  DIM-3  ack 90, mitigated 500, resolved 1500
  //   power     PD-1   ack 60, mitigated 120, resolved 600
  const incidents = [
    inc('DIM-3', 'lighting', 'SEV2', 'resolved', {
      detectedAt: 0,
      acknowledgedAt: 30,
      mitigatedAt: 300,
      resolvedAt: 900,
    }),
    inc('DIM-3', 'lighting', 'SEV1', 'reviewed', {
      detectedAt: 2000,
      acknowledgedAt: 2090,
      mitigatedAt: 2500,
      resolvedAt: 3500,
    }),
    inc('PD-1', 'power', 'SEV1', 'resolved', {
      detectedAt: 4000,
      acknowledgedAt: 4060,
      mitigatedAt: 4120,
      resolvedAt: 4600,
    }),
  ];

  it('overall MTTA, MTTM and MTTR are the means over finished incidents', () => {
    const { overall } = buildReport(incidents);

    expect(overall).toMatchObject({ count: 3, mttaSec: 60, mttmSec: 307, mttrSec: 1000 });
  });

  it('splits the metrics by department', () => {
    const { byDepartment } = buildReport(incidents);

    expect(byDepartment).toEqual([
      expect.objectContaining({
        department: 'lighting',
        count: 2,
        mttaSec: 60,
        mttmSec: 400,
        mttrSec: 1200,
      }),
      expect.objectContaining({
        department: 'power',
        count: 1,
        mttaSec: 60,
        mttmSec: 120,
        mttrSec: 600,
      }),
    ]);
  });

  it('MTTM reads mitigatedAt, not mitigatingAt', () => {
    const withMitigating = incidents.map((i) => ({
      ...i,
      timestamps: { ...i.timestamps, mitigatingAt: at(1) },
    }));

    expect(buildReport(withMitigating).overall.mttmSec).toBe(307);
  });

  it('an open incident counts towards MTTA and MTTM once it has them, never towards MTTR', () => {
    // Mitigated but not resolved: ack 20 s, mitigated 200 s, no resolvedAt.
    const open = inc('DIM-3', 'lighting', 'SEV2', 'mitigated', {
      detectedAt: 5000,
      acknowledgedAt: 5020,
      mitigatedAt: 5200,
    });

    const report = buildReport([...incidents, open]);

    expect(report.overall).toMatchObject({
      count: 4,
      openCount: 1,
      mttaSec: 50, // (30 + 90 + 60 + 20) / 4
      mttmSec: 280, // (300 + 500 + 120 + 200) / 4
      mttrSec: 1000, // the open one has no resolvedAt, so still (900 + 1500 + 600) / 3
    });
    expect(report.openIncidents).toHaveLength(1);
    expect(report.openIncidents[0]).toMatchObject({ equipmentCode: 'DIM-3', status: 'mitigated' });
    expect(report.totalIncidents).toBe(4);
    expect(report.byDepartment.find((d) => d.department === 'lighting').openCount).toBe(1);
  });

  it('an open incident that is not acknowledged yet changes no metric', () => {
    const fresh = inc('DIM-3', 'lighting', 'SEV3', 'detected', { detectedAt: 7000 });

    const { overall } = buildReport([...incidents, fresh]);

    expect(overall).toMatchObject({ mttaSec: 60, mttmSec: 307, mttrSec: 1000 });
  });

  it('counts incidents per severity, including severities with none', () => {
    expect(buildReport(incidents).bySeverity).toEqual({ SEV1: 2, SEV2: 1, SEV3: 0 });
  });

  it('lists equipment with two or more incidents, worst first', () => {
    const more = [
      ...incidents,
      inc('PD-1', 'power', 'SEV3', 'resolved', { detectedAt: 9000 }),
      inc('PD-1', 'power', 'SEV3', 'resolved', { detectedAt: 9500 }),
    ];

    const { repeatOffenders } = buildReport(more);

    expect(repeatOffenders.map((r) => [r.code, r.count])).toEqual([
      ['PD-1', 3],
      ['DIM-3', 2],
    ]);
  });

  it('returns nulls, not NaN, for a show with no incidents', () => {
    const report = buildReport([]);

    expect(report.overall).toEqual({
      count: 0,
      openCount: 0,
      mttaSec: null,
      mttmSec: null,
      mttrSec: null,
    });
    expect(report.byDepartment).toEqual([]);
    expect(report.repeatOffenders).toEqual([]);
    expect(report.bySeverity).toEqual({ SEV1: 0, SEV2: 0, SEV3: 0 });
  });

  it('lists incidents in the order they were detected', () => {
    const { incidents: rows } = buildReport([...incidents].reverse());

    expect(rows.map((r) => r.equipmentCode)).toEqual(['DIM-3', 'DIM-3', 'PD-1']);
  });
});
