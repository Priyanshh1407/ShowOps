'use strict';

// The post-show report as a pure function: incidents in, numbers out. The service only
// fetches (one aggregation joins each incident to its equipment); all the maths is here,
// so it can be tested with fixed timestamps.

const { computeMetrics, OPEN_STATUSES } = require('./incidentState');

const SEVERITIES = ['SEV1', 'SEV2', 'SEV3'];

/**
 * @param {Array} incidents each { _id, status, severity, failureMode, timestamps,
 *   cueAtDetection, equipmentCode, equipmentName, department }
 */
function buildReport(incidents) {
  const isOpen = (i) => OPEN_STATUSES.includes(i.status);

  // Each metric averages the incidents that reached its timestamp. An open incident that is
  // acknowledged or mitigated counts towards MTTA / MTTM; it has no resolvedAt, so it never
  // reaches MTTR. Open incidents are also listed apart below.

  const departments = [...new Set(incidents.map((i) => i.department))].sort();
  const byDepartment = departments.map((department) => ({
    department,
    ...computeMetrics(incidents.filter((i) => i.department === department)),
  }));

  const bySeverity = Object.fromEntries(
    SEVERITIES.map((s) => [s, incidents.filter((i) => i.severity === s).length]),
  );

  // Equipment that failed twice or more, worst first (ties by code so the order is stable).
  const counts = new Map();
  for (const i of incidents) {
    const row = counts.get(i.equipmentCode) || {
      code: i.equipmentCode,
      name: i.equipmentName,
      department: i.department,
      count: 0,
    };
    row.count += 1;
    counts.set(i.equipmentCode, row);
  }
  const repeatOffenders = [...counts.values()]
    .filter((r) => r.count >= 2)
    .sort((a, b) => b.count - a.count || a.code.localeCompare(b.code));

  const row = (i) => ({
    _id: i._id,
    equipmentCode: i.equipmentCode,
    equipmentName: i.equipmentName,
    department: i.department,
    severity: i.severity,
    failureMode: i.failureMode,
    status: i.status,
    cueAtDetection: i.cueAtDetection,
    detectedAt: i.timestamps?.detectedAt,
    resolvedAt: i.timestamps?.resolvedAt || null,
  });

  return {
    overall: computeMetrics(incidents),
    totalIncidents: incidents.length,
    byDepartment,
    bySeverity,
    repeatOffenders,
    openIncidents: incidents.filter(isOpen).map(row),
    incidents: incidents
      .slice()
      .sort((a, b) => new Date(a.timestamps?.detectedAt) - new Date(b.timestamps?.detectedAt))
      .map(row),
  };
}

module.exports = { buildReport };
