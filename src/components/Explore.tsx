import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import {
  Bookmark,
  BookmarkCheck,
  ChevronDown,
  Heart,
  Plus,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import { PALETTES, type CuratedPalette } from '../data/palettes';
import {
  FAMILY_IDS,
  FAMILY_META,
  familiesOfColors,
  paletteKey,
  readableInk,
  type FamilyId,
} from '../lib/color';
import type { SortId } from '../types';

export type FamilyFilter = FamilyId | 'all';

interface EnrichedPalette extends CuratedPalette {
  families: FamilyId[];
  haystack: string;
}

const ENRICHED: EnrichedPalette[] = PALETTES.map((palette) => {
  const families = familiesOfColors(palette.colors);
  const haystack = [
    palette.name,
    palette.tags.join(' '),
    palette.colors.join(' '),
    ...families.flatMap((family) => [FAMILY_META[family].label, FAMILY_META[family].en]),
  ]
    .join(' ')
    .toLowerCase();
  return { ...palette, families, haystack };
});

const PAGE_SIZE = 12;
const numberFormatter = new Intl.NumberFormat('ko-KR');

function hashString(value: string): number {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

interface ExploreProps {
  initialFamily: FamilyFilter;
  savedKeys: Set<string>;
  onFamilyChange: (family: FamilyFilter) => void;
  onOpenPalette: (palette: CuratedPalette) => void;
  onToggleSave: (palette: CuratedPalette) => void;
}

const SORT_OPTIONS: { id: SortId; label: string }[] = [
  { id: 'popular', label: '인기순' },
  { id: 'newest', label: '최신순' },
  { id: 'name', label: '이름순' },
  { id: 'random', label: '랜덤' },
];

export function Explore({
  initialFamily,
  savedKeys,
  onFamilyChange,
  onOpenPalette,
  onToggleSave,
}: ExploreProps) {
  const [family, setFamily] = useState<FamilyFilter>(initialFamily);
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<SortId>('popular');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [shuffleSeed, setShuffleSeed] = useState(1);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [query, family, sort, shuffleSeed]);

  const handleFamily = (next: FamilyFilter) => {
    setFamily(next);
    onFamilyChange(next);
  };

  const handleSort = (next: SortId) => {
    if (next === 'random') setShuffleSeed((seed) => seed + 1);
    setSort(next);
  };

  const resetFilters = () => {
    setQuery('');
    setSort('popular');
    if (family !== 'all') handleFamily('all');
  };

  const filtered = useMemo(() => {
    const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const list = ENRICHED.filter((palette) => {
      if (family !== 'all' && !palette.families.includes(family)) return false;
      return tokens.every((token) => palette.haystack.includes(token));
    });

    const sorted = [...list];
    switch (sort) {
      case 'popular':
        sorted.sort((a, b) => b.likes - a.likes || a.name.localeCompare(b.name, 'ko'));
        break;
      case 'newest':
        sorted.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        break;
      case 'name':
        sorted.sort((a, b) => a.name.localeCompare(b.name, 'ko'));
        break;
      case 'random':
        sorted.sort(
          (a, b) =>
            hashString(`${a.id}:${shuffleSeed}`) - hashString(`${b.id}:${shuffleSeed}`),
        );
        break;
    }
    return sorted;
  }, [family, query, sort, shuffleSeed]);

  const visible = filtered.slice(0, visibleCount);
  const hasActiveFilters = family !== 'all' || query.trim() !== '' || sort !== 'popular';
  const familyLabel = family === 'all' ? '' : FAMILY_META[family].label;

  return (
    <section id="explore" className="section explore" aria-labelledby="explore-title">
      <div className="container">
        <header className="section-head">
          <div className="section-head__main">
            <p className="eyebrow">
              <span className="eyebrow__spark eyebrow__spark--warm" aria-hidden="true" />
              CURATED PALETTES
            </p>
            <h2 id="explore-title" className="section-title">
              지금 끌리는 색,
              <br />
              <em className="serif">{ENRICHED.length}</em>가지 무드.
            </h2>
          </div>
          <div className="section-head__aside">
            <p>
              분위기와 색감으로 골라보세요. 팔레트를 열면 HEX 코드부터 CSS·Tailwind
              내보내기, 가독성 체크까지 한 번에 확인할 수 있어요.
            </p>
            <div className="section-head__palette" aria-hidden="true">
              <span style={{ background: '#FF4D6D' }} />
              <span style={{ background: '#FFB703' }} />
              <span style={{ background: '#00D4B8' }} />
              <span style={{ background: '#8B6CFF' }} />
              <span style={{ background: '#F3EFE7', border: '1px solid rgba(17,17,19,.14)' }} />
            </div>
          </div>
        </header>

        <div className="explore-toolbar">
          <div className="explore-toolbar__top">
            <div className="search-field">
              <Search size={18} aria-hidden="true" />
              <label htmlFor="palette-search" className="sr-only">
                팔레트 검색
              </label>
              <input
                id="palette-search"
                type="search"
                inputMode="search"
                placeholder="이름, 태그, HEX 검색 (예: 브라운, #FF4D6D)"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                autoComplete="off"
                spellCheck={false}
              />
              {query && (
                <button
                  type="button"
                  className="search-field__clear"
                  aria-label="검색어 지우기"
                  onClick={() => setQuery('')}
                >
                  <X size={15} />
                </button>
              )}
            </div>

            <div className="sort-field">
              <label htmlFor="palette-sort" className="sr-only">
                정렬 방식
              </label>
              <select
                id="palette-sort"
                value={sort}
                onChange={(event) => handleSort(event.target.value as SortId)}
              >
                {SORT_OPTIONS.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label}
                  </option>
                ))}
              </select>
              <ChevronDown size={15} aria-hidden="true" />
            </div>
          </div>

          <div className="family-scroll">
            <div className="family-chips" role="group" aria-label="색상 패밀리 필터">
              <button
                type="button"
                className={`family-chip${family === 'all' ? ' is-active' : ''}`}
                aria-pressed={family === 'all'}
                onClick={() => handleFamily('all')}
              >
                전체
              </button>
              {FAMILY_IDS.map((id) => {
                const meta = FAMILY_META[id];
                const active = family === id;
                return (
                  <button
                    key={id}
                    type="button"
                    className={`family-chip${active ? ' is-active' : ''}`}
                    aria-pressed={active}
                    onClick={() => handleFamily(active ? 'all' : id)}
                  >
                    <span
                      className="family-chip__dot"
                      style={{ backgroundColor: meta.swatch }}
                      aria-hidden="true"
                    />
                    {meta.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="explore-meta">
          <p aria-live="polite">
            <strong>{filtered.length}</strong>개의 팔레트
            {familyLabel && <span className="explore-meta__tag">{familyLabel} 무드</span>}
            {query.trim() && (
              <span className="explore-meta__tag">‘{query.trim()}’ 검색</span>
            )}
          </p>
          {hasActiveFilters && (
            <button type="button" className="text-button" onClick={resetFilters}>
              <RotateCcw size={14} aria-hidden="true" />
              필터 초기화
            </button>
          )}
        </div>

        {visible.length > 0 ? (
          <>
            <div className="palette-grid">
              {visible.map((palette, index) => {
                const saved = savedKeys.has(paletteKey(palette.colors));
                return (
                  <article
                    key={palette.id}
                    className="palette-card"
                    style={{ '--d': `${Math.min(index, 8) * 45}ms` } as CSSProperties}
                  >
                    <div className="palette-card__visual">
                      <button
                        type="button"
                        className="palette-card__colors"
                        onClick={() => onOpenPalette(palette)}
                        aria-label={`${palette.name} 팔레트 자세히 보기`}
                      >
                        {palette.colors.map((hex, bandIndex) => (
                          <span
                            key={`${bandIndex}-${hex}`}
                            className="palette-card__band"
                            style={{
                              backgroundColor: hex,
                              color: readableInk(hex),
                            }}
                          >
                            <span className="palette-card__band-hex">{hex}</span>
                          </span>
                        ))}
                      </button>
                      <button
                        type="button"
                        className={`palette-card__save${saved ? ' is-saved' : ''}`}
                        aria-pressed={saved}
                        aria-label={
                          saved
                            ? `${palette.name} 컬렉션에서 삭제`
                            : `${palette.name} 컬렉션에 저장`
                        }
                        title={saved ? '컬렉션에서 삭제' : '컬렉션에 저장'}
                        onClick={() => onToggleSave(palette)}
                      >
                        {saved ? (
                          <BookmarkCheck size={17} strokeWidth={2.3} />
                        ) : (
                          <Bookmark size={17} strokeWidth={2.2} />
                        )}
                      </button>
                    </div>

                    <div className="palette-card__body">
                      <div className="palette-card__info">
                        <button
                          type="button"
                          className="palette-card__title"
                          onClick={() => onOpenPalette(palette)}
                        >
                          {palette.name}
                        </button>
                        <div className="palette-card__tags">
                          {palette.tags.map((tag) => (
                            <span key={tag}>#{tag}</span>
                          ))}
                        </div>
                      </div>
                      <div className="palette-card__likes" aria-label={`좋아요 ${palette.likes}개`}>
                        <Heart size={14} aria-hidden="true" />
                        {numberFormatter.format(palette.likes)}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>

            {visible.length < filtered.length && (
              <div className="explore-more">
                <button
                  type="button"
                  className="btn btn--outline"
                  onClick={() => setVisibleCount((count) => count + PAGE_SIZE)}
                >
                  <Plus size={17} strokeWidth={2.3} />
                  팔레트 더 보기
                  <span className="btn__count">
                    {visible.length} / {filtered.length}
                  </span>
                </button>
              </div>
            )}
          </>
        ) : (
          <div className="explore-empty">
            <div className="explore-empty__art" aria-hidden="true">
              <span style={{ background: '#FF4D6D' }} />
              <span style={{ background: '#FFB703' }} />
              <span style={{ background: '#00D4B8' }} />
              <span style={{ background: '#8B6CFF' }} />
              <div className="explore-empty__lens">
                <Search size={28} />
              </div>
            </div>
            <h3>조건에 맞는 팔레트가 없어요.</h3>
            <p>검색어나 색상 패밀리를 바꿔서 다시 찾아보세요.</p>
            <button type="button" className="btn btn--primary" onClick={resetFilters}>
              <RotateCcw size={16} />
              필터 초기화
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
