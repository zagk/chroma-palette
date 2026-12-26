import { describe, expect, it } from 'vitest';
import {
  parseSharedColors,
  toCssVariables,
  toPaletteJson,
  toTailwindTheme,
} from './share';

describe('shared palette URL parsing', () => {
  it('parses dash-separated hex colors from ?p=', () => {
    expect(parseSharedColors('?p=FF4D6D-FFB703-00D4B8')).toEqual([
      '#FF4D6D',
      '#FFB703',
      '#00D4B8',
    ]);
  });

  it('supports comma separators, # prefixes and the legacy palette param', () => {
    expect(parseSharedColors('?palette=%23ff4d6d,%23ffb703,%2300d4b8,%238b6cff')).toEqual([
      '#FF4D6D',
      '#FFB703',
      '#00D4B8',
      '#8B6CFF',
    ]);
  });

  it('rejects invalid palette links', () => {
    expect(parseSharedColors('')).toBeNull();
    expect(parseSharedColors('?p=FF4D6D-FFB703')).toBeNull();
    expect(parseSharedColors('?p=FF4D6D-FFB703-ZZZZZZ')).toBeNull();
    expect(
      parseSharedColors('?p=111111-222222-333333-444444-555555-666666-777777-888888-999999'),
    ).toBeNull();
  });
});

describe('export formats', () => {
  const colors = ['#0B132B', '#FF4D6D', '#FFB703'];

  it('creates CSS custom properties', () => {
    expect(toCssVariables(colors)).toBe(
      ':root {\n  --palette-1: #0B132B;\n  --palette-2: #FF4D6D;\n  --palette-3: #FFB703;\n}',
    );
  });

  it('creates a Tailwind v4 @theme block', () => {
    const output = toTailwindTheme(colors);
    expect(output).toContain('@theme {');
    expect(output).toContain('--color-palette-1: #0B132B;');
    expect(output).toContain('--color-palette-3: #FFB703;');
  });

  it('creates JSON with palette metadata', () => {
    const parsed = JSON.parse(toPaletteJson('열대야', colors)) as Record<string, unknown>;
    expect(parsed.name).toBe('열대야');
    expect(parsed.colors).toEqual(colors);
    expect(parsed.count).toBe(3);
    expect(String(parsed.generator)).toContain('CHROMA');
  });
});
