import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import { acknowledgeScreens, evaluatePartnerSafety } from '../server/safetyEngine.js';
import { SAFETY_LEVELS } from '../src/data/safety.js';

/**
 * Guards the two invariants that had already been broken once each.
 *
 * tests/privacyEngine.test.js asserts that generateSharedReport() cannot carry
 * a safety signal. That was true of the JavaScript and false of the database:
 * shared_reports had a `safety_mode` column, private_assessments had a
 * `safety_check` column, and a deployed Edge Function copied one into the
 * other. shared_reports is readable by BOTH partners, so that flag disclosed
 * which of the two had raised it. The function is deleted and the columns are
 * dropped; these tests are what stops them coming back.
 */

const ROOT = path.join(import.meta.dirname, '..');

function sqlFiles() {
  const dir = path.join(ROOT, 'supabase');
  return fs
    .readdirSync(dir, { recursive: true })
    .filter((f) => String(f).endsWith('.sql'))
    .map((f) => ({ name: String(f), text: fs.readFileSync(path.join(dir, String(f)), 'utf-8') }));
}

describe('the shared surface has no safety channel', () => {
  it('defines no safety column on any table', () => {
    // Matches a column DEFINITION (name followed by a type), so the
    // `drop column if exists safety_mode` migration statements still pass.
    const definition = /safety_(mode|check)\s+(boolean|jsonb|text|integer)/i;
    for (const file of sqlFiles()) {
      expect(definition.test(file.text), `${file.name} defines a safety column`).toBe(false);
    }
  });

  it('keeps no Edge Function that could write one', () => {
    const fnDir = path.join(ROOT, 'supabase', 'functions');
    if (!fs.existsSync(fnDir)) return;
    const sources = fs
      .readdirSync(fnDir, { recursive: true })
      .filter((f) => /\.(ts|js)$/.test(String(f)))
      .map((f) => fs.readFileSync(path.join(fnDir, String(f)), 'utf-8'));
    for (const text of sources) {
      expect(/safety/i.test(text) && /shared_reports/.test(text)).toBe(false);
    }
  });

  it('never grants a blanket select on the couples table', () => {
    // `select ... using (true)` on couples publishes every invite code to every
    // anonymous account, which is how a stranger took the free partner seat.
    for (const file of sqlFiles()) {
      const blanket = /on\s+public\.couples\s+for\s+select[\s\S]{0,120}?using\s*\(\s*true\s*\)/i;
      expect(blanket.test(file.text), `${file.name} grants blanket select on couples`).toBe(false);
    }
  });

  it('generates invite codes server-side, never in the browser', () => {
    const adapter = fs.readFileSync(path.join(ROOT, 'src/api/supabaseAdapter.js'), 'utf-8');
    expect(/Math\.random/.test(adapter)).toBe(false);
  });
});

describe('acknowledgeScreens', () => {
  it('writes the field evaluatePartnerSafety reads', () => {
    const screens = [{ level: SAFETY_LEVELS.SUPPORT, onDay: 1, submittedAt: '2026-01-01' }];
    expect(evaluatePartnerSafety(screens).acknowledged).toBe(false);
    expect(evaluatePartnerSafety(acknowledgeScreens(screens)).acknowledged).toBe(true);
  });

  it('does not move an acknowledgement that already happened', () => {
    const screens = [{ level: SAFETY_LEVELS.CAUTION, acknowledgedAt: '2026-01-01T00:00:00.000Z' }];
    expect(acknowledgeScreens(screens, '2026-06-01T00:00:00.000Z')[0].acknowledgedAt).toBe(
      '2026-01-01T00:00:00.000Z'
    );
  });

  it('leaves the level alone — acknowledging is not getting safer', () => {
    const screens = acknowledgeScreens([{ level: SAFETY_LEVELS.SUPPORT }]);
    expect(evaluatePartnerSafety(screens).level).toBe(SAFETY_LEVELS.SUPPORT);
  });

  it('is empty-safe', () => {
    expect(acknowledgeScreens()).toEqual([]);
  });
});
