export type PaletteSource = 'curated' | 'generator' | 'image' | 'shared';

export interface CurrentPalette {
  id: string;
  name: string;
  colors: string[];
  source: PaletteSource;
}

export interface SavedPalette extends CurrentPalette {
  savedAt: number;
}

export interface PaletteDetail {
  id: string;
  name: string;
  colors: string[];
  tags: string[];
  likes?: number;
  source: 'curated' | 'custom';
}

export type SortId = 'popular' | 'newest' | 'name' | 'random';
