import {
  deltaEokSquared,
  hexToRgb,
  oklabToHexWithChromaBoost,
  rgbToHsl,
  rgbToOklab,
  type OKLab,
} from './color';
import type { ExtractedColor } from './extract.types';

export class ExtractionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ExtractionError';
  }
}

export interface QuantizeOptions {
  /** Requested number of colors (1–8). */
  k: number;
  /** Slightly boost chroma for livelier results. */
  boost?: boolean;
  /** Upper bound for the sampled pixel count. */
  maxSamples?: number;
  /** Lloyd iterations per restart. */
  iterations?: number;
  /** Number of k-means++ restarts; the lowest-inertia result wins. */
  restarts?: number;
  seed?: number;
}

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function nearestCenter(sample: OKLab, centers: OKLab[]): { index: number; distance: number } {
  let index = 0;
  let distance = Infinity;
  for (let i = 0; i < centers.length; i += 1) {
    const d = deltaEokSquared(sample, centers[i]);
    if (d < distance) {
      distance = d;
      index = i;
    }
  }
  return { index, distance };
}

function initCenters(samples: OKLab[], k: number, rng: () => number): OKLab[] {
  const centers: OKLab[] = [samples[Math.min(samples.length - 1, Math.floor(rng() * samples.length))]];
  const closest = new Float64Array(samples.length).fill(Infinity);

  while (centers.length < k) {
    const latest = centers[centers.length - 1];
    let total = 0;
    for (let i = 0; i < samples.length; i += 1) {
      const d = deltaEokSquared(samples[i], latest);
      if (d < closest[i]) closest[i] = d;
      total += closest[i];
    }
    if (total <= 1e-12) {
      // Every remaining sample is identical to an existing centroid.
      centers.push(samples[Math.floor(rng() * samples.length)]);
      continue;
    }
    let threshold = rng() * total;
    let chosen = samples.length - 1;
    for (let i = 0; i < samples.length; i += 1) {
      threshold -= closest[i];
      if (threshold <= 0) {
        chosen = i;
        break;
      }
    }
    centers.push(samples[chosen]);
  }
  return centers;
}

interface LloydResult {
  centers: OKLab[];
  counts: Int32Array;
  inertia: number;
}

function assignAll(samples: OKLab[], centers: OKLab[]): { assignment: Int32Array; counts: Int32Array; inertia: number } {
  const assignment = new Int32Array(samples.length);
  const counts = new Int32Array(centers.length);
  let inertia = 0;
  for (let i = 0; i < samples.length; i += 1) {
    const { index, distance } = nearestCenter(samples[i], centers);
    assignment[i] = index;
    counts[index] += 1;
    inertia += distance;
  }
  return { assignment, counts, inertia };
}

function lloyd(samples: OKLab[], initial: OKLab[], iterations: number): LloydResult {
  const k = initial.length;
  const centers = initial.map((center) => [...center] as OKLab);

  for (let iteration = 0; iteration < iterations; iteration += 1) {
    const { assignment } = assignAll(samples, centers);
    const sums = new Float64Array(k * 3);
    const counts = new Int32Array(k);

    for (let i = 0; i < samples.length; i += 1) {
      const cluster = assignment[i];
      const sample = samples[i];
      counts[cluster] += 1;
      sums[cluster * 3] += sample[0];
      sums[cluster * 3 + 1] += sample[1];
      sums[cluster * 3 + 2] += sample[2];
    }

    // Rescue empty clusters by moving them onto the worst-represented sample.
    for (let c = 0; c < k; c += 1) {
      if (counts[c] > 0) continue;
      let worstIndex = 0;
      let worstDistance = -1;
      for (let i = 0; i < samples.length; i += 1) {
        const d = deltaEokSquared(samples[i], centers[assignment[i]]);
        if (d > worstDistance) {
          worstDistance = d;
          worstIndex = i;
        }
      }
      centers[c] = [...samples[worstIndex]] as OKLab;
    }

    let maxShift = 0;
    for (let c = 0; c < k; c += 1) {
      if (counts[c] === 0) continue;
      const next: OKLab = [
        sums[c * 3] / counts[c],
        sums[c * 3 + 1] / counts[c],
        sums[c * 3 + 2] / counts[c],
      ];
      const shift = Math.sqrt(deltaEokSquared(next, centers[c]));
      if (shift > maxShift) maxShift = shift;
      centers[c] = next;
    }

    if (maxShift < 1e-5) break;
  }

  const final = assignAll(samples, centers);
  return { centers, counts: final.counts, inertia: final.inertia };
}

function hashSeed(rgba: Uint8ClampedArray, width: number, height: number): number {
  let hash = (2166136261 ^ width ^ (height << 16)) >>> 0;
  const step = Math.max(4, Math.floor(rgba.length / 256));
  for (let i = 0; i < rgba.length; i += step) {
    hash = Math.imul(hash ^ rgba[i], 16777619) >>> 0;
  }
  return hash || 0x9e3779b9;
}

/**
 * Perceptual palette extraction with k-means++ in OKLab space.
 *
 * - Pixels are sampled uniformly across all opaque pixels (alpha ≥ 128).
 * - Every restart is deterministic for the same image, so UI sliders produce
 *   stable, comparable results.
 * - Near-duplicate clusters are merged; this can return fewer than `k` colors
 *   for flat graphics, which is intentional.
 */
export function quantizeImageData(imageData: ImageData, options: QuantizeOptions): ExtractedColor[] {
  return quantizeColors(imageData.data, imageData.width, imageData.height, options);
}

export function quantizeColors(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  options: QuantizeOptions,
): ExtractedColor[] {
  const totalPixels = Math.min(Math.floor(rgba.length / 4), width * height);
  if (totalPixels <= 0) throw new ExtractionError('이미지에서 픽셀을 읽을 수 없어요.');

  const validPixels: number[] = [];
  for (let p = 0; p < totalPixels; p += 1) {
    if (rgba[p * 4 + 3] >= 128) validPixels.push(p);
  }
  if (validPixels.length < 24) {
    throw new ExtractionError('사용할 수 있는 색이 거의 없어요. 불투명한 이미지를 올려 주세요.');
  }

  const k = Math.max(1, Math.min(8, Math.round(options.k || 5)));
  const maxSamples = Math.max(200, options.maxSamples ?? 12000);
  const stride = Math.max(1, Math.ceil(validPixels.length / maxSamples));
  const samples: OKLab[] = [];
  for (let i = 0; i < validPixels.length; i += stride) {
    const p = validPixels[i];
    samples.push(rgbToOklab([rgba[p * 4], rgba[p * 4 + 1], rgba[p * 4 + 2]]));
  }

  const sampleCount = samples.length;
  const effectiveK = Math.min(k, sampleCount);
  const rng = mulberry32(options.seed ?? hashSeed(rgba, width, height));
  const restarts = Math.max(1, options.restarts ?? 3);
  const iterations = Math.max(1, options.iterations ?? 18);

  let best: LloydResult | null = null;
  for (let restart = 0; restart < restarts; restart += 1) {
    const centers = initCenters(samples, effectiveK, rng);
    const result = lloyd(samples, centers, iterations);
    if (!best || result.inertia < best.inertia) best = result;
  }

  if (!best) throw new ExtractionError('색을 추출하지 못했어요.');

  const clusters = best.centers
    .map((center, index) => ({ center, count: best.counts[index] }))
    .filter((cluster) => cluster.count > 0)
    .sort((a, b) => b.count - a.count);

  // Merge clusters that are perceptually almost identical.
  const merged: { center: OKLab; count: number }[] = [];
  for (const cluster of clusters) {
    const near = merged.find(
      (existing) => Math.sqrt(deltaEokSquared(existing.center, cluster.center)) < 0.022,
    );
    if (near) near.count += cluster.count;
    else merged.push({ center: cluster.center, count: cluster.count });
  }

  const boost = options.boost ? 1.16 : 1;
  return merged.map(({ center, count }) => {
    const hex = oklabToHexWithChromaBoost(center, boost);
    const rgb = hexToRgb(hex);
    return {
      hex,
      ratio: count / sampleCount,
      count,
      rgb,
      hsl: rgbToHsl(rgb),
    };
  });
}
