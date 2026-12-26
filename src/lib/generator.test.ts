import { describe, expect, it } from 'vitest';
import { hexToOklch, normalizeHex } from './color';
import {
  generatePalette,
  GENERATOR_MOODS,
  MOOD_LABELS,
  type GeneratorMood,
} from './generator';

function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const FIXED_MOODS: GeneratorMood[] = ['pastel', 'vivid', 'earth', 'retro', 'mono', 'neon'];

describe('palette generator', () => {
  it('exposes labels for every mood', () => {
    for (const mood of GENERATOR_MOODS) {
      expect(MOOD_LABELS[mood.id]).toBe(mood.label);
    }
    expect(GENERATOR_MOODS).toHaveLength(7);
  });

  it('is deterministic for a seeded RNG', () => {
    for (const mood of FIXED_MOODS) {
      const a = generatePalette({ mood, rng: seeded(1234) });
      const b = generatePalette({ mood, rng: seeded(1234) });
      expect(a.colors).toEqual(b.colors);
      expect(a.resolvedMood).toBe(mood);
    }
  });

  it('always generates five unique, valid hex colors for every mood', () => {
    for (const mood of FIXED_MOODS) {
      for (let seed = 1; seed <= 40; seed += 1) {
        const palette = generatePalette({ mood, rng: seeded(seed * 97) });
        expect(palette.colors).toHaveLength(5);
        expect(new Set(palette.colors).size).toBe(5);
        for (const color of palette.colors) {
          expect(color).toMatch(/^#[0-9A-F]{6}$/);
          expect(normalizeHex(color)).toBe(color);
        }
      }
    }
  });

  it('sorts generated colors from light to dark in OKLCH lightness', () => {
    for (const mood of FIXED_MOODS) {
      for (let seed = 1; seed <= 15; seed += 1) {
        const { colors } = generatePalette({ mood, rng: seeded(seed * 31) });
        const lightness = colors.map((color) => hexToOklch(color)[0]);
        for (let i = 1; i < lightness.length; i += 1) {
          expect(lightness[i - 1]).toBeGreaterThanOrEqual(lightness[i] - 0.015);
        }
      }
    }
  });

  it('resolves "auto" to a concrete mood', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 30; seed += 1) {
      const palette = generatePalette({ mood: 'auto', rng: seeded(seed) });
      expect(['pastel', 'vivid', 'earth', 'retro', 'mono', 'neon']).toContain(palette.resolvedMood);
      expect(palette.mood).toBe('auto');
      seen.add(palette.resolvedMood);
    }
    expect(seen.size).toBeGreaterThanOrEqual(4);
  });

  it('keeps locked slots and fills the rest with fresh colors', () => {
    const previous = ['#2B193D', '#6B2D5C', '#D1495B', '#F77F00', '#FCBF49'];
    const locked = [true, false, false, true, false];
    const result = generatePalette({ mood: 'pastel', previous, locked, rng: seeded(7) });
    expect(result.colors).toHaveLength(5);
    expect(result.colors[0]).toBe(previous[0]);
    expect(result.colors[3]).toBe(previous[3]);
    expect(result.colors[1]).not.toBe(previous[1]);
    expect(result.colors[2]).not.toBe(previous[2]);
    expect(result.colors[4]).not.toBe(previous[4]);
    expect(new Set(result.colors).size).toBe(5);
  });

  it('returns the previous palette when every slot is locked', () => {
    const previous = ['#0B132B', '#FF4D6D', '#FFB703', '#00E5C0', '#F7F3E8'];
    const result = generatePalette({
      mood: 'vivid',
      previous,
      locked: [true, true, true, true, true],
      rng: seeded(9),
    });
    expect(result.colors).toEqual(previous);
  });

  it('stays varied across seeds', () => {
    for (const mood of FIXED_MOODS) {
      const palettes = new Set(
        Array.from({ length: 25 }, (_, index) =>
          generatePalette({ mood, rng: seeded(index + 500) }).colors.join(','),
        ),
      );
      expect(palettes.size).toBeGreaterThanOrEqual(20);
    }
  });
});
