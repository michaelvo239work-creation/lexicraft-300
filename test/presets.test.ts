import { describe, expect, it } from 'vitest';
import { PRESETS as SERVER_PRESETS } from '../server/ai.mjs';
import { PRESETS, nextPrompt } from '../src/lib/presets';

describe('prompt presets', () => {
  it('has the five tracks the server knows, each with editable practical prompts', () => {
    expect(PRESETS.map((p) => p.id).sort()).toEqual([...SERVER_PRESETS].sort());
    expect(PRESETS.map((p) => p.label)).toEqual(['BA Interview & Behavioral', 'Office & Excel Mindset', 'Workplace Soft Skills', 'Coding & Problem Decomposition', 'Random Deep-Dive']);
    for (const p of PRESETS) expect(p.prompts.every((t) => t.length > 30), p.id).toBe(true);
  });

  it('offers another prompt of the track when one is already showing', () => {
    const ba = PRESETS[0];
    for (let i = 0; i < 20; i++) expect(nextPrompt(ba, ba.prompts[1])).not.toBe(ba.prompts[1]);
    expect(nextPrompt(PRESETS[4], PRESETS[4].prompts[0])).toBe(PRESETS[4].prompts[0]);
    expect(ba.prompts).toContain(nextPrompt(ba, 'my own words'));
  });
});
