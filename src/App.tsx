import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CollectionDialog } from './components/CollectionDialog';
import { Explore, type FamilyFilter } from './components/Explore';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import { Hero } from './components/Hero';
import { ImageExtractor } from './components/ImageExtractor';
import { MobileNav } from './components/MobileNav';
import { PaletteDetailDialog } from './components/PaletteDetailDialog';
import { Toasts, type ToastItem, type ToastTone } from './components/Toasts';
import {
  DEFAULT_PALETTE_ID,
  PALETTES,
  findCuratedPalette,
  type CuratedPalette,
} from './data/palettes';
import { useTheme } from './hooks/useTheme';
import {
  FAMILY_IDS,
  FAMILY_META,
  isFamilyId,
  normalizeHex,
  paletteKey,
  type FamilyId,
} from './lib/color';
import {
  generatePalette,
  MOOD_LABELS,
  type GeneratorMood,
} from './lib/generator';
import {
  buildShareUrl,
  copyText,
  parseSharedColors,
} from './lib/share';
import type {
  CurrentPalette,
  PaletteDetail,
  PaletteSource,
  SavedPalette,
} from './types';

const CURRENT_KEY = 'chroma:current:v1';
const SAVED_KEY = 'chroma:saved:v1';
const SOURCES: PaletteSource[] = ['curated', 'generator', 'image', 'shared'];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isPaletteSource(value: unknown): value is PaletteSource {
  return typeof value === 'string' && (SOURCES as string[]).includes(value);
}

function asHexColors(value: unknown): string[] | null {
  if (!Array.isArray(value) || value.length < 3 || value.length > 8) return null;
  const normalized = value.map((item) => (typeof item === 'string' ? normalizeHex(item) : null));
  if (normalized.some((item) => item === null)) return null;
  return normalized as string[];
}

function defaultCurrent(): CurrentPalette {
  const curated = findCuratedPalette(DEFAULT_PALETTE_ID) ?? PALETTES[0];
  return {
    id: `curated-${curated.id}`,
    name: curated.name,
    colors: [...curated.colors],
    source: 'curated',
  };
}

function readInitialCurrent(): CurrentPalette {
  const shared = parseSharedColors(window.location.search);
  if (shared) {
    return {
      id: `shared-${shared.join('').replace(/#/g, '').slice(0, 16)}`,
      name: '공유된 팔레트',
      colors: shared,
      source: 'shared',
    };
  }

  try {
    const raw = localStorage.getItem(CURRENT_KEY);
    if (raw) {
      const data: unknown = JSON.parse(raw);
      if (isRecord(data)) {
        const colors = asHexColors(data.colors);
        if (
          colors &&
          typeof data.id === 'string' &&
          typeof data.name === 'string' &&
          isPaletteSource(data.source)
        ) {
          return { id: data.id, name: data.name, colors, source: data.source };
        }
      }
    }
  } catch {
    // Ignore malformed storage and fall back to the curated starter palette.
  }

  return defaultCurrent();
}

function readSaved(): SavedPalette[] {
  try {
    const raw = localStorage.getItem(SAVED_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const items: SavedPalette[] = [];
    for (const entry of parsed) {
      if (!isRecord(entry)) continue;
      const colors = asHexColors(entry.colors);
      if (
        !colors ||
        typeof entry.id !== 'string' ||
        typeof entry.name !== 'string' ||
        !isPaletteSource(entry.source) ||
        typeof entry.savedAt !== 'number'
      ) {
        continue;
      }
      items.push({
        id: entry.id,
        name: entry.name,
        colors,
        source: entry.source,
        savedAt: entry.savedAt,
      });
    }
    return items.slice(0, 100);
  } catch {
    return [];
  }
}

function readInitialFamily(): FamilyFilter {
  const params = new URLSearchParams(window.location.search);
  const raw = params.get('family') ?? params.get('color');
  if (!raw) return 'all';
  const key = raw.trim().toLowerCase();
  if (isFamilyId(key)) return key;
  const byLabel = FAMILY_IDS.find(
    (id) => FAMILY_META[id].label === raw.trim() || FAMILY_META[id].en === key,
  );
  return (byLabel as FamilyId | undefined) ?? 'all';
}

function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function scrollBehavior(): ScrollBehavior {
  return prefersReducedMotion() ? 'auto' : 'smooth';
}

function scrollToTop() {
  window.scrollTo({ top: 0, behavior: scrollBehavior() });
}

function scrollToSection(id: string) {
  if (id === 'studio') {
    scrollToTop();
    return;
  }
  document.getElementById(id)?.scrollIntoView({ behavior: scrollBehavior(), block: 'start' });
}

export default function App() {
  const { theme, toggleTheme } = useTheme();

  const [current, setCurrent] = useState<CurrentPalette>(readInitialCurrent);
  const [locks, setLocks] = useState<boolean[]>(() => new Array(current.colors.length).fill(false));
  const [mood, setMood] = useState<GeneratorMood>('auto');
  const [saved, setSaved] = useState<SavedPalette[]>(readSaved);
  const [detailPalette, setDetailPalette] = useState<PaletteDetail | null>(null);
  const [collectionOpen, setCollectionOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [activeSection, setActiveSection] = useState('studio');

  const initialFamilyRef = useRef<FamilyFilter>(readInitialFamily());
  const toastSeqRef = useRef(0);
  const generateRef = useRef<() => void>(() => {});
  const copyAllRef = useRef<() => void>(() => {});

  /* ---------------------------------------------------------------------- */
  /* Toasts                                                                  */
  /* ---------------------------------------------------------------------- */

  const pushToast = useCallback((message: string, tone: ToastTone = 'default') => {
    toastSeqRef.current += 1;
    const id = toastSeqRef.current;
    setToasts((previous) => [...previous.slice(-2), { id, message, tone }]);
    window.setTimeout(() => {
      setToasts((previous) => previous.filter((toast) => toast.id !== id));
    }, 2800);
  }, []);

  /* ---------------------------------------------------------------------- */
  /* Persistence & URL state                                                 */
  /* ---------------------------------------------------------------------- */

  useEffect(() => {
    try {
      localStorage.setItem(CURRENT_KEY, JSON.stringify(current));
    } catch {
      // Storage can be disabled; the app remains fully usable.
    }

    const url = new URL(window.location.href);
    url.searchParams.set(
      'p',
      current.colors.map((color) => color.replace('#', '')).join('-'),
    );
    url.searchParams.delete('palette');
    window.history.replaceState(null, '', url);
  }, [current]);

  useEffect(() => {
    try {
      localStorage.setItem(SAVED_KEY, JSON.stringify(saved));
    } catch {
      // Ignore quota / privacy-mode errors.
    }
  }, [saved]);

  const savedKeys = useMemo(
    () => new Set(saved.map((palette) => paletteKey(palette.colors))),
    [saved],
  );

  /* ---------------------------------------------------------------------- */
  /* Clipboard & sharing                                                     */
  /* ---------------------------------------------------------------------- */

  const copy = useCallback(
    async (text: string, message: string) => {
      const ok = await copyText(text);
      if (ok) pushToast(message, 'success');
      else pushToast('클립보드에 복사하지 못했어요. 직접 선택해 복사해 주세요.', 'error');
    },
    [pushToast],
  );

  const shareColours = useCallback(
    async (name: string, colors: string[]) => {
      const url = buildShareUrl(colors);
      const coarsePointer = window.matchMedia('(pointer: coarse)').matches;
      if (coarsePointer && typeof navigator.share === 'function') {
        try {
          await navigator.share({
            title: `${name} — CHROMA`,
            text: 'CHROMA에서 발견한 컬러 팔레트를 확인해 보세요.',
            url,
          });
          return;
        } catch (error) {
          if (error instanceof DOMException && error.name === 'AbortError') return;
        }
      }
      void copy(url, '공유 링크를 복사했어요.');
    },
    [copy],
  );

  /* ---------------------------------------------------------------------- */
  /* Generator                                                               */
  /* ---------------------------------------------------------------------- */

  const applyCurrent = useCallback((palette: CurrentPalette) => {
    setCurrent({ ...palette, colors: [...palette.colors] });
    setLocks(new Array(palette.colors.length).fill(false));
  }, []);

  const handleGenerate = useCallback(
    (moodOverride?: GeneratorMood) => {
      const nextMood = moodOverride ?? mood;
      if (moodOverride) setMood(moodOverride);

      const previous: string[] = [];
      for (let i = 0; i < 5; i += 1) previous.push(current.colors[i] ?? '');
      const previousLocks = Array.from({ length: 5 }, (_, index) => Boolean(locks[index]));

      if (previousLocks.every(Boolean)) {
        pushToast('모든 색이 잠겨 있어요. 하나 이상 잠금을 풀어주세요.', 'default');
        return;
      }

      const generated = generatePalette({
        mood: nextMood,
        previous,
        locked: previousLocks,
      });
      const moodLabel =
        generated.mood === 'auto'
          ? `자동 · ${MOOD_LABELS[generated.resolvedMood]}`
          : MOOD_LABELS[generated.mood];

      setCurrent({
        id: `gen-${Date.now()}`,
        name: `${moodLabel} 팔레트`,
        colors: generated.colors,
        source: 'generator',
      });
      setLocks(previousLocks);
    },
    [current.colors, locks, mood, pushToast],
  );

  const handleSelectMood = useCallback(
    (nextMood: GeneratorMood) => {
      handleGenerate(nextMood);
    },
    [handleGenerate],
  );

  generateRef.current = () => handleGenerate();

  const copyAll = useCallback(() => {
    void copy(current.colors.join(', '), `${current.colors.length}가지 HEX 코드를 복사했어요.`);
  }, [copy, current.colors]);

  copyAllRef.current = copyAll;

  const handleToggleLock = useCallback(
    (index: number) => {
      const hex = current.colors[index];
      if (!hex) return;
      const nextLocked = !locks[index];
      setLocks((previous) => {
        const next = Array.from({ length: current.colors.length }, (_, i) =>
          Boolean(previous[i]),
        );
        next[index] = nextLocked;
        return next;
      });
      pushToast(
        nextLocked
          ? `${hex} 잠금 — 다음 생성에도 유지돼요.`
          : `${hex} 잠금을 풀었어요.`,
        'default',
      );
    },
    [current.colors, locks, pushToast],
  );

  /* ---------------------------------------------------------------------- */
  /* Collection                                                              */
  /* ---------------------------------------------------------------------- */

  const toggleSaveByKey = useCallback(
    (palette: { id?: string; name: string; colors: string[]; source: PaletteSource }) => {
      const key = paletteKey(palette.colors);
      const existing = saved.find((item) => paletteKey(item.colors) === key);
      if (existing) {
        setSaved((previous) => previous.filter((item) => item.id !== existing.id));
        pushToast('컬렉션에서 삭제했어요.', 'default');
        return;
      }
      const item: SavedPalette = {
        id: palette.id ?? `${palette.source}-${Date.now()}`,
        name: palette.name,
        colors: [...palette.colors],
        source: palette.source,
        savedAt: Date.now(),
      };
      setSaved((previous) => [item, ...previous].slice(0, 100));
      pushToast('컬렉션에 저장했어요.', 'success');
    },
    [pushToast, saved],
  );

  const handleToggleSaveCurrent = useCallback(() => {
    toggleSaveByKey({
      id: current.id,
      name: current.name,
      colors: current.colors,
      source: current.source,
    });
  }, [current, toggleSaveByKey]);

  const handleToggleSaveCurated = useCallback(
    (palette: CuratedPalette) => {
      toggleSaveByKey({
        id: `curated-${palette.id}`,
        name: palette.name,
        colors: palette.colors,
        source: 'curated',
      });
    },
    [toggleSaveByKey],
  );

  const handleToggleSaveExtracted = useCallback(
    (name: string, colors: string[]) => {
      toggleSaveByKey({
        id: `extract-${colors.join('').replace(/#/g, '').slice(0, 18)}`,
        name,
        colors,
        source: 'image',
      });
    },
    [toggleSaveByKey],
  );

  const handleRemoveSaved = useCallback(
    (id: string) => {
      setSaved((previous) => previous.filter((item) => item.id !== id));
      pushToast('컬렉션에서 삭제했어요.', 'default');
    },
    [pushToast],
  );

  const handleClearSaved = useCallback(() => {
    setSaved([]);
    pushToast('컬렉션을 비웠어요.', 'default');
  }, [pushToast]);

  const handleOpenSaved = useCallback(
    (palette: SavedPalette) => {
      setCollectionOpen(false);
      applyCurrent({
        id: palette.id,
        name: palette.name,
        colors: palette.colors,
        source: palette.source,
      });
      window.setTimeout(scrollToTop, 90);
      pushToast(`‘${palette.name}’ 팔레트를 열었어요.`, 'success');
    },
    [applyCurrent, pushToast],
  );

  const handleExploreFromCollection = useCallback(() => {
    setCollectionOpen(false);
    window.setTimeout(() => scrollToSection('explore'), 90);
  }, []);

  /* ---------------------------------------------------------------------- */
  /* Explore & detail dialog                                                 */
  /* ---------------------------------------------------------------------- */

  const handleOpenPalette = useCallback((palette: CuratedPalette) => {
    setDetailPalette({
      id: palette.id,
      name: palette.name,
      colors: [...palette.colors],
      tags: [...palette.tags],
      likes: palette.likes,
      source: 'curated',
    });
  }, []);

  const handleApplyDetail = useCallback(
    (palette: PaletteDetail) => {
      setDetailPalette(null);
      applyCurrent({
        id: palette.source === 'curated' ? `curated-${palette.id}` : `applied-${Date.now()}`,
        name: palette.name,
        colors: palette.colors,
        source: palette.source === 'curated' ? 'curated' : 'shared',
      });
      window.setTimeout(scrollToTop, 90);
      pushToast('스튜디오에 팔레트를 적용했어요.', 'success');
    },
    [applyCurrent, pushToast],
  );

  const handleToggleSaveDetail = useCallback(
    (palette: PaletteDetail) => {
      toggleSaveByKey({
        id:
          palette.source === 'curated'
            ? `curated-${palette.id}`
            : `custom-${Date.now()}`,
        name: palette.name,
        colors: palette.colors,
        source: palette.source === 'curated' ? 'curated' : 'shared',
      });
    },
    [toggleSaveByKey],
  );

  const handleShareDetail = useCallback(
    (palette: PaletteDetail) => {
      void shareColours(palette.name, palette.colors);
    },
    [shareColours],
  );

  const handleFamilyChange = useCallback((family: FamilyFilter) => {
    const url = new URL(window.location.href);
    url.searchParams.delete('color');
    if (family === 'all') url.searchParams.delete('family');
    else url.searchParams.set('family', family);
    window.history.replaceState(null, '', url);
  }, []);

  /* ---------------------------------------------------------------------- */
  /* Image extractor                                                         */
  /* ---------------------------------------------------------------------- */

  const handleApplyExtracted = useCallback(
    (name: string, colors: string[]) => {
      applyCurrent({
        id: `extract-${Date.now()}`,
        name,
        colors,
        source: 'image',
      });
      scrollToTop();
      pushToast('추출한 팔레트를 스튜디오에 적용했어요.', 'success');
    },
    [applyCurrent, pushToast],
  );

  /* ---------------------------------------------------------------------- */
  /* Global shortcuts & scroll spy                                           */
  /* ---------------------------------------------------------------------- */

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
      if (document.querySelector('dialog[open]')) return;
      const target = event.target as HTMLElement | null;
      if (target) {
        if (target.isContentEditable) return;
        const tag = target.tagName;
        if (['INPUT', 'TEXTAREA', 'SELECT'].includes(tag)) return;
        // Preserve native Space/Enter activation for keyboard users, but let
        // Space generate a palette after a pointer click left focus on a control.
        if (['BUTTON', 'A', 'SUMMARY'].includes(tag) || target.closest('button, a, summary')) {
          let keyboardFocused = false;
          try {
            keyboardFocused = target.matches(':focus-visible');
          } catch {
            keyboardFocused = true;
          }
          if (keyboardFocused) return;
        }
      }

      if (event.code === 'Space') {
        event.preventDefault();
        generateRef.current();
      } else if (event.key.toLowerCase() === 'c') {
        event.preventDefault();
        copyAllRef.current();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    const sections = ['studio', 'explore', 'extract']
      .map((id) => document.getElementById(id))
      .filter((element): element is HTMLElement => Boolean(element));

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setActiveSection(entry.target.id);
        }
      },
      { rootMargin: '-38% 0px -55% 0px', threshold: 0 },
    );
    sections.forEach((section) => observer.observe(section));
    return () => observer.disconnect();
  }, []);

  const isCurrentSaved = savedKeys.has(paletteKey(current.colors));
  const isDetailSaved = detailPalette
    ? savedKeys.has(paletteKey(detailPalette.colors))
    : false;

  return (
    <div className="app">
      <a className="skip-link" href="#main">
        본문으로 바로가기
      </a>

      <Header
        theme={theme}
        onToggleTheme={toggleTheme}
        savedCount={saved.length}
        onOpenCollection={() => setCollectionOpen(true)}
        activeSection={activeSection}
      />

      <main id="main">
        <Hero
          current={current}
          locks={locks}
          mood={mood}
          isCurrentSaved={isCurrentSaved}
          onGenerate={() => handleGenerate()}
          onSelectMood={handleSelectMood}
          onToggleLock={handleToggleLock}
          onCopy={(text, message) => void copy(text, message)}
          onSaveCurrent={handleToggleSaveCurrent}
          onShareCurrent={() => void shareColours(current.name, current.colors)}
        />

        <Explore
          initialFamily={initialFamilyRef.current}
          savedKeys={savedKeys}
          onFamilyChange={handleFamilyChange}
          onOpenPalette={handleOpenPalette}
          onToggleSave={handleToggleSaveCurated}
        />

        <ImageExtractor
          savedKeys={savedKeys}
          onApplyExtracted={handleApplyExtracted}
          onToggleSaveExtracted={handleToggleSaveExtracted}
          onCopy={(text, message) => void copy(text, message)}
          onNotify={(message, tone) => pushToast(message, tone ?? 'default')}
        />
      </main>

      <Footer />

      <MobileNav activeSection={activeSection} />

      <CollectionDialog
        open={collectionOpen}
        saved={saved}
        onClose={() => setCollectionOpen(false)}
        onOpenPalette={handleOpenSaved}
        onRemove={handleRemoveSaved}
        onClear={handleClearSaved}
        onExplore={handleExploreFromCollection}
      />

      <PaletteDetailDialog
        palette={detailPalette}
        saved={isDetailSaved}
        onClose={() => setDetailPalette(null)}
        onApply={handleApplyDetail}
        onToggleSave={handleToggleSaveDetail}
        onShare={handleShareDetail}
        onCopy={(text, message) => void copy(text, message)}
        onNotify={(message, tone) => pushToast(message, tone ?? 'default')}
      />

      <Toasts toasts={toasts} />
    </div>
  );
}
