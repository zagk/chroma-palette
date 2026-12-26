export type RGB = [number, number, number];
export type HSL = [number, number, number];
export type OKLab = [number, number, number];
export type OKLCH = [number, number, number];

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** Normalize #rgb / #rrggbb / rrggbb (case-insensitive) into #RRGGBB. */
export function normalizeHex(input: string): string | null {
  let value = input.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(value)) {
    value = value
      .split('')
      .map((char) => char + char)
      .join('');
  }
  if (!/^[0-9a-fA-F]{6}$/.test(value)) return null;
  return `#${value.toUpperCase()}`;
}

export function hexToRgb(hex: string): RGB {
  const value = (normalizeHex(hex) ?? '#000000').slice(1);
  return [
    parseInt(value.slice(0, 2), 16),
    parseInt(value.slice(2, 4), 16),
    parseInt(value.slice(4, 6), 16),
  ];
}

export function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (channel: number) =>
    Math.round(clamp(channel, 0, 255))
      .toString(16)
      .padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

export function clampRgb(rgb: RGB): RGB {
  return [clamp(rgb[0], 0, 255), clamp(rgb[1], 0, 255), clamp(rgb[2], 0, 255)];
}

/* -------------------------------------------------------------------------- */
/* sRGB <-> HSL                                                               */
/* -------------------------------------------------------------------------- */

export function rgbToHsl([r255, g255, b255]: RGB): HSL {
  const r = r255 / 255;
  const g = g255 / 255;
  const b = b255 / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  const l = (max + min) / 2;

  let h = 0;
  let s = 0;

  if (delta !== 0) {
    s = delta / (1 - Math.abs(2 * l - 1));
    switch (max) {
      case r:
        h = ((g - b) / delta) % 6;
        break;
      case g:
        h = (b - r) / delta + 2;
        break;
      default:
        h = (r - g) / delta + 4;
    }
    h *= 60;
    if (h < 0) h += 360;
  }

  return [h, s * 100, l * 100];
}

export function hslToRgb([h, s, l]: HSL): RGB {
  const hue = ((h % 360) + 360) % 360;
  const sat = clamp(s, 0, 100) / 100;
  const light = clamp(l, 0, 100) / 100;
  const c = (1 - Math.abs(2 * light - 1)) * sat;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = light - c / 2;

  let rgb: [number, number, number];
  if (hue < 60) rgb = [c, x, 0];
  else if (hue < 120) rgb = [x, c, 0];
  else if (hue < 180) rgb = [0, c, x];
  else if (hue < 240) rgb = [0, x, c];
  else if (hue < 300) rgb = [x, 0, c];
  else rgb = [c, 0, x];

  return [
    Math.round((rgb[0] + m) * 255),
    Math.round((rgb[1] + m) * 255),
    Math.round((rgb[2] + m) * 255),
  ];
}

export function hexToHsl(hex: string): HSL {
  return rgbToHsl(hexToRgb(hex));
}

export function hslToHex(hsl: HSL): string {
  const [r, g, b] = hslToRgb(hsl);
  return rgbToHex(r, g, b);
}

/* -------------------------------------------------------------------------- */
/* sRGB <-> OKLab / OKLCH (Björn Ottosson, 2020)                              */
/* -------------------------------------------------------------------------- */

export function srgbToLinear(channel: number): number {
  const c = channel / 255;
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

export function linearToSrgb(channel: number): number {
  const c = channel <= 0.0031308 ? channel * 12.92 : 1.055 * Math.pow(channel, 1 / 2.4) - 0.055;
  return c * 255;
}

/** Convert 0–255 sRGB into OKLab. */
export function rgbToOklab([r255, g255, b255]: RGB): OKLab {
  const r = srgbToLinear(r255);
  const g = srgbToLinear(g255);
  const b = srgbToLinear(b255);

  const l = 0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b;
  const m = 0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b;
  const s = 0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b;

  const l_ = Math.cbrt(l);
  const m_ = Math.cbrt(m);
  const s_ = Math.cbrt(s);

  return [
    0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_,
    1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_,
    0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_,
  ];
}

export function hexToOklab(hex: string): OKLab {
  return rgbToOklab(hexToRgb(hex));
}

/** Convert OKLab into linear sRGB (may be out of gamut). */
export function oklabToLinearSrgb([L, a, b]: OKLab): [number, number, number] {
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.291485548 * b;

  const l = l_ * l_ * l_;
  const m = m_ * m_ * m_;
  const s = s_ * s_ * s_;

  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

export function oklabToOklch([L, a, b]: OKLab): OKLCH {
  const C = Math.hypot(a, b);
  let h = (Math.atan2(b, a) * 180) / Math.PI;
  if (h < 0) h += 360;
  return [L, C, C < 1e-5 ? 0 : h];
}

export function oklchToOklab([L, C, h]: OKLCH): OKLab {
  const rad = (h * Math.PI) / 180;
  return [L, C * Math.cos(rad), C * Math.sin(rad)];
}

export function hexToOklch(hex: string): OKLCH {
  return oklabToOklch(hexToOklab(hex));
}

export function inLinearGamut(rgb: [number, number, number], epsilon = 1e-5): boolean {
  return rgb.every((channel) => channel >= -epsilon && channel <= 1 + epsilon);
}

/**
 * Convert OKLCH to 0–255 sRGB. If the requested chroma is outside the sRGB
 * gamut, chroma is reduced (lightness and hue stay intact) via binary search.
 */
export function oklchToRgb([L, C, h]: OKLCH): RGB {
  const lightness = clamp(L, 0, 1);
  if (lightness <= 0) return [0, 0, 0];
  if (lightness >= 1) return [255, 255, 255];

  const chroma = Math.max(0, C);
  const rad = (h * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  let linear = oklabToLinearSrgb([lightness, chroma * cos, chroma * sin]);

  if (!inLinearGamut(linear)) {
    let low = 0;
    let high = chroma;
    for (let i = 0; i < 22; i += 1) {
      const mid = (low + high) / 2;
      const candidate = oklabToLinearSrgb([lightness, mid * cos, mid * sin]);
      if (inLinearGamut(candidate)) low = mid;
      else high = mid;
    }
    linear = oklabToLinearSrgb([lightness, low * cos, low * sin]);
  }

  return [
    Math.round(clamp(linearToSrgb(clamp(linear[0], 0, 1)), 0, 255)),
    Math.round(clamp(linearToSrgb(clamp(linear[1], 0, 1)), 0, 255)),
    Math.round(clamp(linearToSrgb(clamp(linear[2], 0, 1)), 0, 255)),
  ];
}

export function oklchToHex(oklch: OKLCH): string {
  const [r, g, b] = oklchToRgb(oklch);
  return rgbToHex(r, g, b);
}

/** Convert an OKLab point to hex, optionally boosting chroma (used by the extractor). */
export function oklabToHexWithChromaBoost(lab: OKLab, chromaBoost = 1): string {
  const [L, C, h] = oklabToOklch(lab);
  return oklchToHex([L, C * chromaBoost, h]);
}

/** Squared Euclidean distance in OKLab (perceptually uniform enough for clustering). */
export function deltaEokSquared(a: OKLab, b: OKLab): number {
  const dL = a[0] - b[0];
  const da = a[1] - b[1];
  const db = a[2] - b[2];
  return dL * dL + da * da + db * db;
}

/* -------------------------------------------------------------------------- */
/* Contrast & readability                                                     */
/* -------------------------------------------------------------------------- */

export function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map(srgbToLinear) as RGB;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(hexA: string, hexB: string): number {
  const a = relativeLuminance(hexA);
  const b = relativeLuminance(hexB);
  const lighter = Math.max(a, b);
  const darker = Math.min(a, b);
  return (lighter + 0.05) / (darker + 0.05);
}

export const INK_DARK = '#111113';
export const INK_LIGHT = '#FFFDF8';

/** Pick the more legible of a warm off-white and near-black for text on a swatch. */
export function readableInk(background: string): string {
  return contrastRatio(background, INK_DARK) >= contrastRatio(background, INK_LIGHT)
    ? INK_DARK
    : INK_LIGHT;
}

export type ContrastGrade = 'AAA' | 'AA' | 'AA Large' | 'Fail';

export function contrastGrade(ratio: number): ContrastGrade {
  if (ratio >= 7) return 'AAA';
  if (ratio >= 4.5) return 'AA';
  if (ratio >= 3) return 'AA Large';
  return 'Fail';
}

/**
 * For a given background, choose whichever of the palette colors (or the
 * built-in ink tones) produces the highest WCAG contrast.
 */
export function bestTextOn(background: string, candidates: string[] = []): {
  color: string;
  ratio: number;
  grade: ContrastGrade;
} {
  const pool = [INK_DARK, INK_LIGHT, ...candidates];
  let best = pool[0];
  let bestRatio = contrastRatio(background, best);
  for (let i = 1; i < pool.length; i += 1) {
    const ratio = contrastRatio(background, pool[i]);
    if (ratio > bestRatio) {
      best = pool[i];
      bestRatio = ratio;
    }
  }
  return { color: best, ratio: bestRatio, grade: contrastGrade(bestRatio) };
}

/* -------------------------------------------------------------------------- */
/* Formatting                                                                 */
/* -------------------------------------------------------------------------- */

export function formatRgb(hex: string): string {
  return hexToRgb(hex).join(', ');
}

export function formatHsl(hex: string): string {
  const [h, s, l] = hexToHsl(hex);
  return `${Math.round(h)}, ${Math.round(s)}%, ${Math.round(l)}%`;
}

export function formatOklch(hex: string): string {
  const [l, c, h] = hexToOklch(hex);
  return `${(l * 100).toFixed(1)}% ${c.toFixed(3)} ${Math.round(h)}`;
}

export function normalizeColors(colors: string[]): string[] | null {
  const normalized = colors.map(normalizeHex);
  if (normalized.some((color) => color === null)) return null;
  return normalized as string[];
}

export function paletteKey(colors: string[]): string {
  return colors.map((color) => normalizeHex(color) ?? color.toUpperCase()).join(',');
}

/* -------------------------------------------------------------------------- */
/* Color families (for the “brown”, “blue”… explore filters)                  */
/* -------------------------------------------------------------------------- */

export type FamilyId =
  | 'red'
  | 'orange'
  | 'yellow'
  | 'green'
  | 'teal'
  | 'blue'
  | 'purple'
  | 'pink'
  | 'brown'
  | 'neutral';

export const FAMILY_IDS: FamilyId[] = [
  'red',
  'orange',
  'yellow',
  'green',
  'teal',
  'blue',
  'purple',
  'pink',
  'brown',
  'neutral',
];

export const FAMILY_META: Record<FamilyId, { label: string; en: string; swatch: string }> = {
  red: { label: '레드', en: 'red', swatch: '#EF4444' },
  orange: { label: '오렌지', en: 'orange', swatch: '#F97316' },
  yellow: { label: '옐로우', en: 'yellow', swatch: '#F2C230' },
  green: { label: '그린', en: 'green', swatch: '#2FA35F' },
  teal: { label: '민트', en: 'teal', swatch: '#12B5A5' },
  blue: { label: '블루', en: 'blue', swatch: '#3B82F6' },
  purple: { label: '퍼플', en: 'purple', swatch: '#8B5CF6' },
  pink: { label: '핑크', en: 'pink', swatch: '#EC4899' },
  brown: { label: '브라운', en: 'brown', swatch: '#9C6B45' },
  neutral: { label: '뉴트럴', en: 'neutral', swatch: '#8F8A82' },
};

export function isFamilyId(value: string): value is FamilyId {
  return (FAMILY_IDS as string[]).includes(value);
}

/**
 * Classify a hex color into a broad family using OKLCH lightness, chroma and
 * hue. Thresholds were tuned against the curated palette library.
 */
export function colorFamily(hex: string): FamilyId {
  const [L, C, h] = hexToOklch(hex);

  if (C < 0.03) return 'neutral';
  if (L > 0.93 && C < 0.048) return 'neutral';
  if (L < 0.17 && C < 0.036) return 'neutral';

  // Earthy low-chroma tones around orange / yellow read as brown or beige.
  if (h >= 28 && h < 105) {
    if ((C < 0.086 && L < 0.83) || (C < 0.118 && L < 0.68)) return 'brown';
  }

  if (h >= 14 && h < 42) return 'red';
  if (h >= 42 && h < 68) return 'orange';
  if (h >= 68 && h < 113) return 'yellow';
  if (h >= 113 && h < 170) return 'green';
  if (h >= 170 && h < 212) return 'teal';
  if (h >= 212 && h < 285) return 'blue';
  if (h >= 285 && h < 322) return 'purple';
  if (h >= 322 || h < 14) {
    // Magenta-ish hues are pink when bright enough, otherwise read as deep red.
    if (h >= 322 || L > 0.5) return 'pink';
    return 'red';
  }
  return 'neutral';
}

/** Families present in a palette, strongest (most frequent) first. */
export function familiesOfColors(colors: string[]): FamilyId[] {
  const counts = new Map<FamilyId, number>();
  for (const color of colors) {
    const family = colorFamily(color);
    counts.set(family, (counts.get(family) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || FAMILY_IDS.indexOf(a[0]) - FAMILY_IDS.indexOf(b[0]))
    .map(([family]) => family);
}
