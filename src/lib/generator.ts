import { deltaEokSquared, hexToOklab, oklchToHex } from './color';

export type GeneratorMood = 'auto' | 'pastel' | 'vivid' | 'earth' | 'retro' | 'mono' | 'neon';
export type ResolvedMood = Exclude<GeneratorMood, 'auto'>;
export type RandomFn = () => number;

interface Candidate {
  l: number;
  c: number;
  h: number;
}

export const GENERATOR_MOODS: { id: GeneratorMood; label: string; hint: string }[] = [
  { id: 'auto', label: '자동', hint: '무드를 알아서 섞어요' },
  { id: 'pastel', label: '파스텔', hint: '몽글몽글 파스텔 톤' },
  { id: 'vivid', label: '비비드', hint: '선명하고 경쾌한 색' },
  { id: 'earth', label: '어스', hint: '흙과 우드의 자연스러운 색' },
  { id: 'retro', label: '레트로', hint: '70년대 빈티지 무드' },
  { id: 'mono', label: '모노', hint: '한 가지 색의 톤 스케일' },
  { id: 'neon', label: '네온', hint: '어두운 배경 위 네온 컬러' },
];

export const MOOD_LABELS: Record<GeneratorMood, string> = GENERATOR_MOODS.reduce(
  (labels, mood) => {
    labels[mood.id] = mood.label;
    return labels;
  },
  {} as Record<GeneratorMood, string>,
);

const RESOLVED_MOODS: ResolvedMood[] = ['pastel', 'vivid', 'earth', 'retro', 'mono', 'neon'];

const rand = (rng: RandomFn, min: number, max: number) => min + (max - min) * rng();
const pick = <T,>(rng: RandomFn, items: readonly T[]): T =>
  items[Math.min(items.length - 1, Math.floor(rng() * items.length))];
const wrapHue = (hue: number) => ((hue % 360) + 360) % 360;
const jitter = (rng: RandomFn, amount: number) => rand(rng, -amount, amount);

function resolveMood(mood: GeneratorMood, rng: RandomFn): ResolvedMood {
  if (mood !== 'auto') return mood;
  return pick(rng, RESOLVED_MOODS);
}

function buildPastel(rng: RandomFn): Candidate[] {
  const baseHue = rand(rng, 0, 360);
  const schemes = [
    [0, 28, 64, 132, 196],
    [0, 24, 52, 170, 204],
    [0, 36, 72, 180, 216],
    [0, 30, 150, 178, 210],
  ];
  const scheme = pick(rng, schemes);
  const lightness = [0.935, 0.875, 0.82, 0.755, 0.645];
  const chroma = [0.034, 0.066, 0.086, 0.094, 0.11];

  return scheme.map((offset, index) => ({
    l: lightness[index] + jitter(rng, 0.014),
    c: Math.max(0.022, chroma[index] + jitter(rng, 0.012)),
    h: wrapHue(baseHue + offset + jitter(rng, 7)),
  }));
}

function buildVivid(rng: RandomFn): Candidate[] {
  const baseHue = rand(rng, 0, 360);
  const schemes = [
    [0, 26, 58, 150, 188],
    [0, 42, 126, 164, 232],
    [0, 30, 90, 180, 214],
    [0, 58, 104, 196, 242],
    [0, 34, 76, 142, 202],
  ];
  const scheme = pick(rng, schemes);
  // Small hue jitter keeps the harmony recognizable while feeling hand-tuned.
  const twist = (index: number) => (index === 0 || index === 4 ? 0 : rand(rng, -14, 14));
  const lightness = [0.915, 0.8, 0.73, 0.655, 0.56];
  const chroma = [0.05, 0.155, 0.19, 0.2, 0.175];

  return scheme.map((offset, index) => ({
    l: lightness[index] + jitter(rng, 0.025),
    c: Math.max(0.03, chroma[index] + jitter(rng, 0.022)),
    h: wrapHue(baseHue + offset + twist(index) + jitter(rng, 5)),
  }));
}

function buildEarth(rng: RandomFn): Candidate[] {
  const baseHue = rand(rng, 38, 92);
  const coolAccent = pick(rng, [128, 142, 156, 172, 190]);
  const lightness = [0.9, 0.795, 0.67, 0.53, 0.34];
  const targetHues = [
    baseHue + 14,
    baseHue + 2,
    baseHue + 22,
    (baseHue + coolAccent) / 2 + 12,
    baseHue - 4,
  ];
  const chroma = [0.036, 0.064, 0.082, 0.078, 0.048];

  return lightness.map((l, index) => ({
    l: l + jitter(rng, 0.025),
    c: Math.max(0.022, chroma[index] + jitter(rng, 0.014)),
    h: wrapHue(targetHues[index] + jitter(rng, 8)),
  }));
}

function buildRetro(rng: RandomFn): Candidate[] {
  const baseHue = rand(rng, 44, 62);
  const lightness = [0.905, 0.79, 0.665, 0.53, 0.335];
  const hueOffsets = [18, 2, -22, 46, -6];
  const chroma = [0.038, 0.108, 0.148, 0.102, 0.058];

  return lightness.map((l, index) => ({
    l: l + jitter(rng, 0.025),
    c: Math.max(0.024, chroma[index] + jitter(rng, 0.016)),
    h: wrapHue(baseHue + hueOffsets[index] + jitter(rng, 7)),
  }));
}

function buildMono(rng: RandomFn): Candidate[] {
  const baseHue = rand(rng, 0, 360);
  const lightness = [0.935, 0.815, 0.675, 0.5, 0.285];
  const hueOffsets = [10, 0, -8, 3, -10];
  const chroma = [0.026, 0.062, 0.105, 0.132, 0.072];

  return lightness.map((l, index) => ({
    l: l + jitter(rng, 0.02),
    c: Math.max(0.018, chroma[index] + jitter(rng, 0.014)),
    h: wrapHue(baseHue + hueOffsets[index] + jitter(rng, 5)),
  }));
}

function buildNeon(rng: RandomFn): Candidate[] {
  const baseHue = rand(rng, 0, 360);
  const brightOffsets = [0, 55, 165, 225];
  // Bright neon hues first (sorted by lightness), deep night tone last.
  const darkHue = wrapHue(baseHue + 262);
  const lightness = [0.89, 0.815, 0.735, 0.65, 0.215];
  const chroma = [0.16, 0.2, 0.215, 0.19, 0.064];

  const colors: Candidate[] = brightOffsets.map((offset, index) => ({
    l: lightness[index] + jitter(rng, 0.018),
    c: Math.max(0.08, chroma[index] + jitter(rng, 0.018)),
    h: wrapHue(baseHue + offset + jitter(rng, 6)),
  }));
  colors.push({
    l: lightness[4] + jitter(rng, 0.015),
    c: Math.max(0.035, chroma[4] + jitter(rng, 0.012)),
    h: wrapHue(darkHue + jitter(rng, 10)),
  });
  return colors;
}

function buildCandidates(mood: ResolvedMood, rng: RandomFn): Candidate[] {
  switch (mood) {
    case 'pastel':
      return buildPastel(rng);
    case 'vivid':
      return buildVivid(rng);
    case 'earth':
      return buildEarth(rng);
    case 'retro':
      return buildRetro(rng);
    case 'mono':
      return buildMono(rng);
    case 'neon':
      return buildNeon(rng);
  }
}

export interface GenerateOptions {
  mood?: GeneratorMood;
  previous?: string[];
  locked?: boolean[];
  rng?: RandomFn;
}

export interface GeneratedPalette {
  colors: string[];
  mood: GeneratorMood;
  resolvedMood: ResolvedMood;
}

const MIN_DISTANCE = 0.042;

function isDistinct(hex: string, others: string[]): boolean {
  const lab = hexToOklab(hex);
  return others.every((other) => Math.sqrt(deltaEokSquared(lab, hexToOklab(other))) >= MIN_DISTANCE);
}

/**
 * Generate a five-color palette in OKLCH. Locked slots keep their previous
 * color; unlocked slots are filled with fresh colors from the generated mood.
 */
export function generatePalette(options: GenerateOptions = {}): GeneratedPalette {
  const rng = options.rng ?? Math.random;
  const mood = options.mood ?? 'auto';
  const resolvedMood = resolveMood(mood, rng);
  const candidates = buildCandidates(resolvedMood, rng);
  // Always present light → dark, which reads as a balanced strip.
  candidates.sort((a, b) => b.l - a.l);

  const fresh = candidates.map((candidate) => oklchToHex([candidate.l, candidate.c, candidate.h]));
  const previous = options.previous ?? [];
  const locked = options.locked ?? [];
  const result: string[] = new Array(5);

  const lockedColors: string[] = [];
  for (let i = 0; i < 5; i += 1) {
    if (locked[i] && previous[i]) {
      result[i] = previous[i].toUpperCase();
      lockedColors.push(result[i]);
    }
  }

  const unlocked = [0, 1, 2, 3, 4].filter((index) => !result[index]);
  const distinct = fresh.filter((color) => isDistinct(color, lockedColors));
  let pool = distinct.length >= unlocked.length ? distinct : fresh.slice();

  unlocked.forEach((slot, index) => {
    let chosen = pool[index % pool.length];
    // If a locked color sits close to this slot's default pick, try another.
    if (!isDistinct(chosen, [...lockedColors, ...result.filter(Boolean)])) {
      const alternative = pool.find((color) =>
        isDistinct(color, [...lockedColors, ...result.filter(Boolean)]),
      );
      if (alternative) chosen = alternative;
    }
    result[slot] = chosen;
  });

  // Guard against an empty unlocked pool (should never happen with 5 candidates).
  for (let i = 0; i < 5; i += 1) {
    if (!result[i]) result[i] = fresh[i];
  }

  return { colors: result, mood, resolvedMood };
}
