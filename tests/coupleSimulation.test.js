import { describe, it, expect } from 'vitest';
import { COUPLE_PROFILES, simulateCouple30Days } from '../scripts/simulate-couples.mjs';
import { SAFETY_LEVELS } from '../src/data/safety.js';
import { buildProfileReassurance } from '../src/data/profile.js';
import { UNIVERSAL_RULES } from '../src/data/conversations.js';
import { CURRICULUM_DAYS } from '../src/data/curriculum.js';

describe('30-Day Multi-Couple Nature Simulation (12 Profiles)', () => {
  const results = COUPLE_PROFILES.map((profile) => simulateCouple30Days(profile));

  it('simulates all 12 distinct couple natures through Days 1, 15, and 30', () => {
    expect(results).toHaveLength(12);
    for (const r of results) {
      expect(r.curriculumDaysCompleted).toBe(30);
      expect(r.day1Report.ready).toBe(true);
      expect(r.day1Report.customPlan?.priorityStageIds?.length).toBeGreaterThan(0);
      expect(r.day1Report.customPlan?.summary).toContain('pre-Day 1 quiz');
      expect(r.day1Report.currentScoresMeasured).toBe(false);
      expect(r.day15Report.currentScoresMeasured).toBe(true);
      expect(r.day15Report.measurementSource).toBe('reassessment_day_15');
      expect(r.day30Report.currentScoresMeasured).toBe(true);
      expect(r.day30Report.measurementSource).toBe('reassessment_day_30');
    }
  });

  it('never leaks private reflections or partner attribution in any couple report', () => {
    for (const r of results) {
      const serialized = JSON.stringify([r.day1Report, r.day15Report, r.day30Report]);
      expect(serialized).not.toContain('Partner A');
      expect(serialized).not.toContain('Partner B');
      expect(serialized).not.toContain('_PRIVATE');
      expect(serialized).not.toContain('safetyMode');
    }
  });

  it('shows measurable progress from Day 1 to Day 15 to Day 30 for cooperative couples', () => {
    const cooperative = results.filter((r) => r.id !== 'safety_flagged_coercive');
    for (const r of cooperative) {
      const avg = (scores) => {
        const vals = Object.values(scores).filter((v) => typeof v === 'number');
        return vals.reduce((a, b) => a + b, 0) / vals.length;
      };
      const d1 = avg(r.day1Report.beginningScores);
      const d15 = avg(r.day15Report.currentScores);
      const d30 = avg(r.day30Report.currentScores);
      expect(d15).toBeGreaterThan(d1);
      expect(d30).toBeGreaterThan(d15);
      expect(r.day30Report.holisticStatus.allWillingToContinue).toBe(true);
    }
  });

  it('isolates safety support strictly to the flagged partner without exposing it on the shared report', () => {
    const safetyCouple = results.find((r) => r.id === 'safety_flagged_coercive');
    expect(safetyCouple.safetyA).toBe(SAFETY_LEVELS.NONE);
    expect(safetyCouple.safetyB).toBe(SAFETY_LEVELS.SUPPORT);
    expect(safetyCouple.day30Report.holisticStatus.allFeelSafe).toBe(false);
    expect(safetyCouple.day30Report.holisticStatus.allWillingToContinue).toBe(false);
  });

  it('supports long-distance couples with LDR profile framing, Day 19 rituals, and video-call rules', () => {
    const ldrCouple = results.find((r) => r.id === 'long_distance_rituals');
    expect(ldrCouple).toBeDefined();
    expect(ldrCouple.day1Report.beginningScores.connection_affection).toBeLessThan(3);
    expect(ldrCouple.day30Report.currentScores.connection_affection).toBeGreaterThan(3.8);

    const ldrNote = buildProfileReassurance({
      conflictStyle: 'space',
      currentWeight: 'distance',
      setting: 'long_distance',
    });
    expect(ldrNote.toLowerCase()).toContain('long-distance');

    const day19 = CURRICULUM_DAYS.find((d) => d.day === 19);
    expect(day19.understanding.toLowerCase()).toContain('long distance');
    expect(UNIVERSAL_RULES[0].toLowerCase()).toContain('video call');
  });
});
