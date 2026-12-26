import { describe, expect, it } from 'vitest';
import { PALETTES } from '../data/palettes';
import {
  bestTextOn,
  colorFamily,
  contrastRatio,
  familiesOfColors,
  FAMILY_IDS,
  FAMILY_META,
  formatHsl,
  formatRgb,
  hexToHsl,
  hexToOklab,
  hexToOklch,
  hexToRgb,
  hslToHex,
  normalizeColors,
  normalizeHex,
  oklchToHex,
  oklabToOklch,
  paletteKey,
  readableInk,
  rgbToHex,
  rgbToOklab,
} from './color';

describe('hex normalization & formatting', () => {
  it('normalizes short and long hex values', () => {
    expect(normalizeHex('#abc')).toBe('#AABBCC');
    expect(normalizeHex('ff4d6d')).toBe('#FF4D6D');
    expect(normalizeHex('  #00d4b8 ')).toBe('#00D4B8');
    expect(normalizeHex('#12345')).toBeNull();
    expect(normalizeHex('not-a-color')).toBeNull();
  });

  it('normalizes color arrays and builds a stable key', () => {
    expect(normalizeColors(['#abc', '112233', '#FF4D6D'])).toEqual(['#AABBCC', '#112233', '#FF4D6D']);
    expect(normalizeColors(['#abc', 'oops'])).toBeNull();
    expect(paletteKey(['#abc', '#112233'])).toBe('#AABBCC,#112233');
  });

  it('formats RGB and HSL strings', () => {
    expect(formatRgb('#FF4D6D')).toBe('255, 77, 109');
    expect(formatHsl('#FF4D6D')).toBe('349, 100%, 65%');
  });
});

describe('color space conversions', () => {
  const samples = ['#000000', '#FFFFFF', '#FF4D6D', '#FFB703', '#00D4B8', '#8B6CFF', '#1D3557', '#F3EFE7'];

  it('round-trips sRGB → HSL → sRGB', () => {
    for (const hex of samples) {
      expect(hslToHex(hexToHsl(hex))).toBe(hex);
    }
  });

  it('round-trips sRGB → OKLCH → sRGB within one channel step', () => {
    for (const hex of samples) {
      const [r, g, b] = hexToRgb(hex);
      const back = hexToRgb(oklchToHex(hexToOklch(hex)));
      expect(Math.abs(back[0] - r)).toBeLessThanOrEqual(1);
      expect(Math.abs(back[1] - g)).toBeLessThanOrEqual(1);
      expect(Math.abs(back[2] - b)).toBeLessThanOrEqual(1);
    }
  });

  it('matches reference OKLab values for pure red and white', () => {
    const red = rgbToOklab([255, 0, 0]);
    expect(red[0]).toBeCloseTo(0.6279, 3);
    expect(red[1]).toBeCloseTo(0.2249, 3);
    expect(red[2]).toBeCloseTo(0.1258, 3);
    const white = hexToOklab('#FFFFFF');
    expect(white[0]).toBeCloseTo(1, 4);
    expect(white[1]).toBeCloseTo(0, 4);
    expect(white[2]).toBeCloseTo(0, 4);
    const redLch = oklabToOklch(red);
    expect(redLch[2]).toBeCloseTo(29.23, 1);
  });

  it('gamut-maps out-of-gamut OKLCH requests into valid hex colors', () => {
    const hex = oklchToHex([0.7, 0.4, 150]);
    expect(hex).toMatch(/^#[0-9A-F]{6}$/);
    const [L, C] = hexToOklch(hex);
    expect(L).toBeCloseTo(0.7, 2);
    expect(C).toBeLessThan(0.4);
    expect(rgbToHex(1.2, -20, 300)).toBe('#0100FF');
    expect(rgbToHex(300, -20, 300.4)).toBe('#FF00FF');
  });
});

describe('contrast & readability', () => {
  it('computes WCAG contrast for black and white', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 5);
    expect(contrastRatio('#FF4D6D', '#FF4D6D')).toBeCloseTo(1, 5);
  });

  it('picks a readable ink for light and dark swatches', () => {
    expect(readableInk('#FFD166')).toBe('#111113');
    expect(readableInk('#FFE5D9')).toBe('#111113');
    expect(readableInk('#101820')).toBe('#FFFDF8');
    expect(readableInk('#7A2148')).toBe('#FFFDF8');
  });

  it('finds the highest-contrast text candidate and its grade', () => {
    const dark = bestTextOn('#101820', ['#FFB703', '#FF4D6D', '#F7F3E8']);
    expect(dark.ratio).toBeGreaterThanOrEqual(7);
    expect(dark.grade).toBe('AAA');
    const light = bestTextOn('#FFF8E7', ['#101820', '#FFB703']);
    expect(light.color).toBe('#111113');
    expect(light.ratio).toBeGreaterThan(15);
  });
});

describe('color families', () => {
  it('classifies signature colors into expected families', () => {
    expect(colorFamily('#6F4E37')).toBe('brown');
    expect(colorFamily('#B08968')).toBe('brown');
    expect(colorFamily('#FF4D6D')).toBe('red');
    expect(colorFamily('#FFB703')).toBe('yellow');
    expect(colorFamily('#F77F00')).toBe('orange');
    expect(colorFamily('#00D4B8')).toBe('teal');
    expect(colorFamily('#4CC9F0')).toBe('blue');
    expect(colorFamily('#8B6CFF')).toBe('purple');
    expect(colorFamily('#F72585')).toBe('pink');
    expect(colorFamily('#1A1A1A')).toBe('neutral');
    expect(colorFamily('#F6F1E7')).toBe('neutral');
  });

  it('returns families ordered by frequency', () => {
    const families = familiesOfColors(['#6F4E37', '#B08968', '#FFB703', '#1A1A1A', '#101820']);
    expect(families[0]).toBe('brown');
    expect(families).toContain('yellow');
    expect(families).toContain('neutral');
  });
});

describe('curated palette library', () => {
  it('contains 61 complete, well-formed palettes', () => {
    expect(PALETTES).toHaveLength(61);
    const ids = new Set<string>();
    for (const palette of PALETTES) {
      expect(ids.has(palette.id)).toBe(false);
      ids.add(palette.id);
      expect(palette.name.length).toBeGreaterThan(0);
      expect(palette.tags.length).toBeGreaterThanOrEqual(2);
      expect(palette.likes).toBeGreaterThan(0);
      expect(palette.createdAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(palette.colors).toHaveLength(5);
      expect(new Set(palette.colors).size).toBe(5);
      for (const color of palette.colors) {
        expect(color).toMatch(/^#[0-9A-F]{6}$/);
      }
    }
  });

  it('covers every color family with multiple palettes', () => {
    const counts = new Map<string, number>(FAMILY_IDS.map((id) => [id, 0]));
    for (const palette of PALETTES) {
      for (const family of familiesOfColors(palette.colors)) {
        counts.set(family, (counts.get(family) ?? 0) + 1);
      }
    }
    // Every family chip in the UI must lead to a non-empty result list.
    for (const id of FAMILY_IDS) {
      expect(counts.get(id), `${FAMILY_META[id].label} (${id})`).toBeGreaterThanOrEqual(3);
    }
  });
});
