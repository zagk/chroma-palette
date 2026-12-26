import type { HSL, RGB } from './color';

export const MIN_EXTRACT_COLORS = 3;
export const MAX_EXTRACT_COLORS = 8;

export interface ExtractedColor {
  hex: string;
  /** Share of valid pixels assigned to this cluster (0–1). */
  ratio: number;
  /** Sampled pixel count assigned to this cluster. */
  count: number;
  rgb: RGB;
  hsl: HSL;
}

export interface ExtractRequest {
  id: number;
  bitmap: ImageBitmap;
  k: number;
  boost: boolean;
}

export type ExtractResponse =
  | {
      id: number;
      ok: true;
      colors: ExtractedColor[];
      width: number;
      height: number;
    }
  | {
      id: number;
      ok: false;
      error: string;
    };

export interface PickedColor {
  hex: string;
  /** Normalized 0–1 position inside the image, used to label the pick. */
  x: number;
  y: number;
}
