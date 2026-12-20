const { computeBlastRadius } = require('../../src/engine/blastRadius');
const { EQUIPMENT, CUES } = require('../../src/seed/data');

// The engine takes plain objects. Here each item's code doubles as its _id,
// so the seed rig can be used as-is and failures are named by code.
const equipment = EQUIPMENT.map((e) => ({ ...e, _id: e.code }));
const cues = CUES.map((c) => ({ ...c, _id: `cue-${c.number}` }));

const run = (failedId, currentCue, failureMode) =>
  computeBlastRadius({ equipment, cues, failedId, currentCue, failureMode });

// [12, 13, 14] from range(12, 14)
const range = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

describe('computeBlastRadius', () => {
  // Written first, as the spec asks: MH-1 is reached from PD-2 directly
  // and through FOH-CON -> DMX-U1. It must be counted once.
  it('double path: a PD-2 failure counts MH-1 exactly once', () => {
    const result = run('PD-2', 10, 'power_loss');

    expect(result.affectedEquipment.filter((code) => code === 'MH-1')).toHaveLength(1);
    expect(new Set(result.affectedEquipment).size).toBe(result.affectedEquipment.length);
  });

  describe('worked examples from the spec', () => {
    it('#1 DIM-3 no output at cue 10: SEV2, cue 22 blocked, cue 12 in 240 s', () => {
      const result = run('DIM-3', 10, 'no_output');

      expect(result.blockedCues).toEqual([22]);
      expect(result.degradedCues).toEqual([...range(12, 21), ...range(23, 39)]);
      expect(result.blockedCues.length + result.degradedCues.length).toBe(28);
      expect(result.nextAffectedCue).toBe(12);
      expect(result.secondsUntilImpact).toBe(240);
      expect(result.severity).toBe('SEV2');
      expect(result.backupSuggested).toBeNull();
    });

    it('#3 PD-1 power loss at cue 22: SEV1, current cue blocked', () => {
      const result = run('PD-1', 22, 'power_loss');

      expect(result.blockedCues).toEqual([...range(22, 29), 35, 40]);
      expect(result.degradedCues).toEqual([...range(30, 34), ...range(36, 39)]);
      expect(result.blockedCues.length + result.degradedCues.length).toBe(19);
      expect(result.nextAffectedCue).toBe(22);
      expect(result.secondsUntilImpact).toBe(0);
      expect(result.severity).toBe('SEV1');
      expect(result.backupSuggested).toBeNull();
    });

    it('#4 MH-3 no output at cue 10: SEV3, 22 cues degraded, none blocked', () => {
      const result = run('MH-3', 10, 'no_output');

      expect(result.blockedCues).toEqual([]);
      expect(result.degradedCues).toEqual([...range(10, 21), ...range(30, 39)]);
      expect(result.degradedCues).toHaveLength(22);
      expect(result.nextAffectedCue).toBe(10);
      expect(result.secondsUntilImpact).toBe(0);
      expect(result.severity).toBe('SEV3');
      expect(result.backupSuggested).toBeNull();
    });

    it('#5 PD-2 power loss at cue 10: SEV1, cues 10-22 and 30-40 blocked', () => {
      const result = run('PD-2', 10, 'power_loss');

      expect(result.blockedCues).toEqual([...range(10, 22), ...range(30, 40)]);
      expect(result.degradedCues).toEqual(range(23, 29));
      expect(result.blockedCues.length + result.degradedCues.length).toBe(31);
      expect(result.nextAffectedCue).toBe(10);
      expect(result.secondsUntilImpact).toBe(0);
      expect(result.severity).toBe('SEV1');
      expect(result.backupSuggested).toBeNull();
    });

    it('#6 DIM-3 overheat at cue 1: SEV1 for safety even though impact is 1320 s away', () => {
      const result = run('DIM-3', 1, 'overheat');

      expect(result.blockedCues).toEqual([22]);
      expect(result.degradedCues).toEqual([...range(12, 21), ...range(23, 39)]);
      expect(result.nextAffectedCue).toBe(12);
      expect(result.secondsUntilImpact).toBe(1320);
      expect(result.severity).toBe('SEV1');
      expect(result.backupSuggested).toBeNull();
    });
  });

  describe('affected equipment', () => {
    it('includes the failed item and everything downstream of it, as codes', () => {
      const result = run('DIM-3', 10, 'no_output');

      expect(result.affectedEquipment.sort()).toEqual(
        ['DIM-3', ...Array.from({ length: 12 }, (_, i) => `PAR-${i + 1}`)].sort(),
      );
    });

    it('does not walk upstream: a dimmer failure leaves its distro and DMX alone', () => {
      const result = run('DIM-3', 10, 'no_output');

      expect(result.affectedEquipment).not.toContain('PD-1');
      expect(result.affectedEquipment).not.toContain('DMX-U2');
    });
  });

  describe('cue window and urgency', () => {
    it('pre-show (currentCue = 0) counts every cue and measures from offset 0', () => {
      const result = run('DIM-3', 0, 'no_output');

      expect(result.blockedCues.length + result.degradedCues.length).toBe(28);
      expect(result.nextAffectedCue).toBe(12);
      expect(result.secondsUntilImpact).toBe(1320);
      expect(result.severity).toBe('SEV2');
    });

    it('a leaf fixture used in no remaining cue: SEV3 and no next impact', () => {
      // CYC lights are only used in cues 1-5 and 23-29.
      const result = run('CYC-1', 30, 'no_output');

      expect(result.blockedCues).toEqual([]);
      expect(result.degradedCues).toEqual([]);
      expect(result.nextAffectedCue).toBeNull();
      expect(result.secondsUntilImpact).toBeNull();
      expect(result.severity).toBe('SEV3');
    });

    it('current cue already past the affected range: no impact', () => {
      // DIM-3's PARs are last used in cue 39; only cue 40 (FRT) is left.
      const result = run('DIM-3', 40, 'no_output');

      expect(result.blockedCues).toEqual([]);
      expect(result.degradedCues).toEqual([]);
      expect(result.nextAffectedCue).toBeNull();
      expect(result.severity).toBe('SEV3');
    });

    it('SEV1 when the next blocked cue starts within 120 s', () => {
      // At cue 21, cue 22 (PAR-critical) is exactly 120 s away.
      const result = run('DIM-3', 21, 'no_output');

      expect(result.blockedCues).toContain(22);
      expect(result.nextAffectedCue).toBe(21);
      expect(result.severity).toBe('SEV1');
    });
  });

  describe('reasons', () => {
    it('explains each blocked and degraded cue in plain words', () => {
      const result = run('DIM-3', 10, 'no_output');

      expect(result.reasons).toContain('Cue 22 BLOCKED: critical fixture PAR-1 fed by DIM-3');
      expect(result.reasons).toContain('Cue 12 DEGRADED: 12 of 16 fixtures affected');
      expect(result.reasons.some((r) => r.startsWith('SEV2'))).toBe(true);
    });

    it('names the cue as fully dark when every fixture is affected', () => {
      const result = run('PD-1', 22, 'power_loss');

      expect(result.reasons).toContain('Cue 23 BLOCKED: all 17 fixtures affected');
    });
  });

  describe('backup (rule 6)', () => {
    it('#2 FOH-CON freeze at cue 10: SEV1, suggests FOH-CON-B, no impact with the backup', () => {
      const result = run('FOH-CON', 10, 'freeze');

      expect(result.blockedCues).toEqual([...range(10, 22), ...range(30, 40)]);
      expect(result.degradedCues).toEqual(range(23, 29));
      expect(result.nextAffectedCue).toBe(10);
      expect(result.secondsUntilImpact).toBe(0);
      expect(result.severity).toBe('SEV1');
      expect(result.backupSuggested).toBe('FOH-CON-B');
      expect(result.withBackup).toEqual({
        affectedEquipment: [],
        blockedCues: [],
        degradedCues: [],
        nextAffectedCue: null,
        secondsUntilImpact: null,
        severity: 'SEV3',
      });
      expect(result.reasons).toContain(
        'Backup FOH-CON-B available: with backup, no cue is affected',
      );
    });

    it('keeps the no-backup severity: the backup does not downgrade the incident', () => {
      expect(run('FOH-CON', 10, 'freeze').severity).toBe('SEV1');
      expect(run('FOH-CON', 10, 'overheat').severity).toBe('SEV1');
    });

    it('an item without a backup returns null for both fields', () => {
      const result = run('DIM-3', 10, 'no_output');

      expect(result.backupSuggested).toBeNull();
      expect(result.withBackup).toBeNull();
    });

    it('no suggestion when a parent of the backup has failed', () => {
      const rig = equipment.map((e) => (e.code === 'PD-2' ? { ...e, status: 'failed' } : e));
      const result = computeBlastRadius({
        equipment: rig,
        cues,
        failedId: 'FOH-CON',
        currentCue: 10,
        failureMode: 'freeze',
      });

      expect(result.backupSuggested).toBeNull();
      expect(result.withBackup).toBeNull();
    });

    it('no suggestion when the backup itself has failed', () => {
      const rig = equipment.map((e) => (e.code === 'FOH-CON-B' ? { ...e, status: 'failed' } : e));
      const result = computeBlastRadius({
        equipment: rig,
        cues,
        failedId: 'FOH-CON',
        currentCue: 10,
        failureMode: 'freeze',
      });

      expect(result.backupSuggested).toBeNull();
    });

    it('no suggestion when the backup is downstream of the failure (it would fail too)', () => {
      // PD-2 feeds FOH-CON-B, so if PD-2 had a backup that was FOH-CON-B it would be affected.
      const rig = equipment.map((e) => (e.code === 'PD-2' ? { ...e, backup: 'FOH-CON-B' } : e));
      const result = computeBlastRadius({
        equipment: rig,
        cues,
        failedId: 'PD-2',
        currentCue: 10,
        failureMode: 'power_loss',
      });

      expect(result.backupSuggested).toBeNull();
    });
  });

  describe('purity', () => {
    it('does not modify its inputs', () => {
      const deepFreeze = (o) => {
        Object.values(o).forEach((v) => v && typeof v === 'object' && deepFreeze(v));
        return Object.freeze(o);
      };
      const frozenEquipment = deepFreeze(equipment.map((e) => ({ ...e, feeds: [...e.feeds] })));
      const frozenCues = deepFreeze(
        cues.map((c) => ({
          ...c,
          fixtures: [...c.fixtures],
          criticalFixtures: [...c.criticalFixtures],
        })),
      );

      expect(() =>
        computeBlastRadius({
          equipment: frozenEquipment,
          cues: frozenCues,
          failedId: 'DIM-3',
          currentCue: 10,
          failureMode: 'no_output',
        }),
      ).not.toThrow();
    });

    it('throws if the failed item is not in the rig', () => {
      expect(() => run('NOPE-1', 10, 'no_output')).toThrow('NOPE-1');
    });
  });
});
