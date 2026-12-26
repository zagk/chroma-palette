import { describe, expect, it } from 'vitest';
import { hexToOklch, hexToRgb } from './color';
import { ExtractionError, quantizeColors } from './kmeans';

function makeBlocks(
  colors: [number, number, number][],
  blockWidth: number,
  height: number,
): { data: Uint8ClampedArray; width: number; height: number } {
  const width = blockWidth * colors.length;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const color = colors[Math.min(colors.length - 1, Math.floor(x / blockWidth))];
      const p = (y * width + x) * 4;
      data[p] = color[0];
      data[p + 1] = color[1];
      data[p + 2] = color[2];
      data[p + 3] = 255;
    }
  }
  return { data, width, height };
}

function hexDistance(a: string, b: string): number {
  const ra = hexToRgb(a);
  const rb = hexToRgb(b);
  return Math.max(Math.abs(ra[0] - rb[0]), Math.abs(ra[1] - rb[1]), Math.abs(ra[2] - rb[2]));
}

describe('OKLab k-means++ extraction', () => {
  it('recovers the three colors of a flat three-block image with equal ratios', () => {
    const colors: [number, number, number][] = [
      [230, 57, 70],
      [241, 250, 238],
      [29, 53, 87],
    ];
    const image = makeBlocks(colors, 20, 30);
    const result = quantizeColors(image.data, image.width, image.height, {
      k: 3,
      restarts: 3,
      iterations: 15,
    });

    expect(result).toHaveLength(3);
    const resultHexes = result.map((item) => item.hex).sort();
    expect(resultHexes).toEqual(['#1D3557', '#E63946', '#F1FAEE'].sort());
    for (const item of result) {
      expect(item.ratio).toBeCloseTo(1 / 3, 2);
      expect(item.count).toBeGreaterThan(0);
      expect(item.rgb).toHaveLength(3);
      expect(item.hsl[0]).toBeGreaterThanOrEqual(0);
      expect(item.hsl[0]).toBeLessThanOrEqual(360);
    }
    expect(result.reduce((sum, item) => sum + item.ratio, 0)).toBeCloseTo(1, 5);
  });

  it('is deterministic for the same pixels and options', () => {
    const data = new Uint8ClampedArray(64 * 64 * 4);
    for (let i = 0; i < 64 * 64; i += 1) {
      const x = i % 64;
      const y = Math.floor(i / 64);
      data[i * 4] = (x * 4) % 256;
      data[i * 4 + 1] = (y * 4) % 256;
      data[i * 4 + 2] = ((x + y) * 3) % 256;
      data[i * 4 + 3] = 255;
    }
    const a = quantizeColors(data, 64, 64, { k: 5, seed: 42, restarts: 2, iterations: 12 });
    const b = quantizeColors(data, 64, 64, { k: 5, seed: 42, restarts: 2, iterations: 12 });
    expect(a).toEqual(b);
    expect(a).toHaveLength(5);
  });

  it('ignores transparent pixels', () => {
    const width = 60;
    const height = 10;
    const data = new Uint8ClampedArray(width * height * 4);
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const p = (y * width + x) * 4;
        if (x < 30) {
          data[p] = 46;
          data[p + 1] = 160;
          data[p + 2] = 67;
          data[p + 3] = 255;
        } else {
          data[p] = 255;
          data[p + 1] = 0;
          data[p + 2] = 0;
          data[p + 3] = 0;
        }
      }
    }
    const result = quantizeColors(data, width, height, { k: 5, restarts: 2, iterations: 10 });
    expect(result).toHaveLength(1);
    expect(result[0].ratio).toBeCloseTo(1, 5);
    expect(hexDistance(result[0].hex, '#2EA043')).toBeLessThanOrEqual(1);
  });

  it('merges near-identical clusters on flat graphics instead of inventing colors', () => {
    const image = makeBlocks(
      [
        [255, 77, 109],
        [255, 183, 3],
      ],
      30,
      20,
    );
    const result = quantizeColors(image.data, image.width, image.height, { k: 8 });
    expect(result).toHaveLength(2);
    const hexes = result.map((item) => item.hex).sort();
    expect(hexes).toEqual(['#FF4D6D', '#FFB703'].sort());
  });

  it('increases chroma when the boost option is enabled', () => {
    const image = makeBlocks([[122, 143, 176]], 40, 20);
    const plain = quantizeColors(image.data, image.width, image.height, { k: 3 });
    const boosted = quantizeColors(image.data, image.width, image.height, { k: 3, boost: true });
    expect(plain).toHaveLength(1);
    expect(boosted).toHaveLength(1);
    expect(hexToOklch(boosted[0].hex)[1]).toBeGreaterThan(hexToOklch(plain[0].hex)[1] + 0.005);
  });

  it('throws a friendly error for fully transparent images', () => {
    const data = new Uint8ClampedArray(20 * 20 * 4);
    expect(() => quantizeColors(data, 20, 20, { k: 5 })).toThrow(ExtractionError);
    expect(() => quantizeColors(new Uint8ClampedArray(0), 0, 0, { k: 5 })).toThrow(ExtractionError);
  });

  it('sorts clusters from most to least dominant', () => {
    const image = makeBlocks(
      [
        [20, 40, 90],
        [20, 40, 90],
        [20, 40, 90],
        [240, 190, 60],
        [240, 190, 60],
        [210, 70, 80],
      ],
      10,
      10,
    );
    const result = quantizeColors(image.data, image.width, image.height, { k: 3, maxSamples: 10000 });
    expect(result).toHaveLength(3);
    expect(result[0].ratio).toBeGreaterThan(result[1].ratio);
    expect(result[1].ratio).toBeGreaterThan(result[2].ratio);
    expect(result[0].ratio).toBeCloseTo(0.5, 1);
  });
});
