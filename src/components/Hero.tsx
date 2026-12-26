import type { CSSProperties, MouseEvent } from 'react';
import {
  ArrowDown,
  Bookmark,
  BookmarkCheck,
  Copy,
  Dices,
  Link2,
  Lock,
  LockOpen,
  MousePointer2,
  Pipette,
} from 'lucide-react';
import { PALETTES } from '../data/palettes';
import { readableInk } from '../lib/color';
import {
  GENERATOR_MOODS,
  type GeneratorMood,
} from '../lib/generator';
import type { CurrentPalette } from '../types';
import { ChromaScene } from './ChromaScene';

interface HeroProps {
  current: CurrentPalette;
  locks: boolean[];
  mood: GeneratorMood;
  isCurrentSaved: boolean;
  onGenerate: () => void;
  onSelectMood: (mood: GeneratorMood) => void;
  onToggleLock: (index: number) => void;
  onCopy: (text: string, message: string) => void;
  onSaveCurrent: () => void;
  onShareCurrent: () => void;
}

function cycle(colors: string[], index: number): string {
  return colors[index % colors.length];
}

export function Hero({
  current,
  locks,
  mood,
  isCurrentSaved,
  onGenerate,
  onSelectMood,
  onToggleLock,
  onCopy,
  onSaveCurrent,
  onShareCurrent,
}: HeroProps) {
  const { colors } = current;
  const c0 = cycle(colors, 0);
  const c1 = cycle(colors, 1);
  const c2 = cycle(colors, 2);
  const c3 = cycle(colors, 3);
  const c4 = cycle(colors, 4);
  const tagA = c1;
  const tagB = c2;

  const visualVars = {
    '--c0': c0,
    '--c1': c1,
    '--c2': c2,
    '--c3': c3,
    '--c4': c4,
  } as CSSProperties;

  const handleGenerateClick = (event: MouseEvent<HTMLButtonElement>) => {
    onGenerate();
    if (event.detail > 0) event.currentTarget.blur();
  };

  return (
    <section id="studio" className="hero" aria-labelledby="hero-title">
      <div className="hero__grid-bg" aria-hidden="true" />
      <div className="container">
        <div className="hero__grid">
          <div className="hero__copy">
            <p className="eyebrow">
              <span className="eyebrow__spark" aria-hidden="true" />
              INTERACTIVE COLOR STUDIO
              <span className="eyebrow__sep" aria-hidden="true" />
              3D LIVE
            </p>

            <h1 id="hero-title" className="hero__title">
              색을 갖고,
              <br />
              <span className="hero__title-line">
                <em className="hero-serif">play</em>할 시간.
                <svg
                  className="hero__spark"
                  viewBox="0 0 48 48"
                  aria-hidden="true"
                  focusable="false"
                >
                  <path
                    d="M24 2c1.6 12.8 8.9 20.2 22 22-13.1 1.8-20.4 9.2-22 22-1.6-12.8-8.9-20.2-22-22C15.1 22.2 22.4 14.8 24 2Z"
                    fill="currentColor"
                  />
                </svg>
              </span>
            </h1>

            <p className="hero__lead">
              마음에 드는 색은 잠그고, 스페이스바로 새로운 조합을 만나보세요.
              이미지에서 색을 뽑아 나만의 팔레트로 만들 수도 있어요.
            </p>

            <div className="hero__actions">
              <button
                type="button"
                className="btn btn--primary btn--lg"
                onClick={handleGenerateClick}
              >
                <Dices size={19} strokeWidth={2.3} />
                팔레트 생성
                <kbd className="btn__kbd">Space</kbd>
              </button>
              <a className="btn btn--ghost btn--lg" href="#extract">
                <Pipette size={18} strokeWidth={2.2} />
                이미지에서 색 뽑기
                <ArrowDown size={16} className="btn__trailing-icon" />
              </a>
            </div>

            <dl className="hero__proof" aria-label="CHROMA 주요 특징">
              <div>
                <dt>큐레이션 팔레트</dt>
                <dd>{PALETTES.length}</dd>
              </div>
              <div>
                <dt>컬러 엔진</dt>
                <dd>OKLCH</dd>
              </div>
              <div>
                <dt>라이브 프리뷰</dt>
                <dd>WebGL</dd>
              </div>
            </dl>
          </div>

          <div className="hero__visual" style={visualVars}>
            <div className="hero__halo" aria-hidden="true" />
            <div className="hero__disc" aria-hidden="true" />
            <ChromaScene colors={colors} />
            <div
              className="visual-tag visual-tag--a"
              style={{ backgroundColor: tagA, color: readableInk(tagA) }}
              aria-hidden="true"
            >
              <span>01</span>
              {tagA}
            </div>
            <div
              className="visual-tag visual-tag--b"
              style={{ backgroundColor: tagB, color: readableInk(tagB) }}
              aria-hidden="true"
            >
              <span>03</span>
              {tagB}
            </div>
            <div className="visual-hint">
              <MousePointer2 size={13} />
              드래그해서 돌려보기
            </div>
          </div>
        </div>

        <div className="studio-dock" aria-label="현재 팔레트">
          <div className="studio-dock__head">
            <div className="studio-dock__title">
              <span className="studio-dock__kicker">
                NOW PLAYING <span aria-hidden="true">·</span> {colors.length} COLORS
              </span>
              <h2>{current.name}</h2>
            </div>

            <div className="mood-chips" role="group" aria-label="팔레트 무드 선택">
              {GENERATOR_MOODS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`mood-chip${mood === item.id ? ' is-active' : ''}`}
                  aria-pressed={mood === item.id}
                  title={item.hint}
                  onClick={(event) => {
                    onSelectMood(item.id);
                    if (event.detail > 0) event.currentTarget.blur();
                  }}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div
            className={`dock-swatches${colors.length > 5 ? ' is-scroll' : ''}`}
            style={{ '--count': colors.length } as CSSProperties}
          >
            {colors.map((hex, index) => {
              const locked = Boolean(locks[index]);
              const ink = readableInk(hex);
              return (
                <div
                  key={`${index}-${hex}`}
                  className={`swatch${locked ? ' is-locked' : ''}`}
                  style={
                    {
                      '--swatch-bg': hex,
                      '--swatch-ink': ink,
                    } as CSSProperties
                  }
                >
                  <button
                    type="button"
                    className="swatch__main"
                    aria-label={`${hex} 클립보드에 복사`}
                    onClick={(event) => {
                      onCopy(hex, `${hex} 복사됨`);
                      if (event.detail > 0) event.currentTarget.blur();
                    }}
                  >
                    <span className="swatch__index">{String(index + 1).padStart(2, '0')}</span>
                    <span className="swatch__hex">
                      {hex}
                      <Copy size={13} strokeWidth={2.2} aria-hidden="true" />
                    </span>
                  </button>
                  <button
                    type="button"
                    className="swatch__lock"
                    aria-pressed={locked}
                    aria-label={locked ? `${hex} 잠금 해제` : `${hex} 잠금`}
                    title={locked ? '잠금 해제' : '이 색 잠그기'}
                    onClick={(event) => {
                      onToggleLock(index);
                      if (event.detail > 0) event.currentTarget.blur();
                    }}
                  >
                    {locked ? (
                      <Lock size={13} strokeWidth={2.5} aria-hidden="true" />
                    ) : (
                      <LockOpen size={13} strokeWidth={2.2} aria-hidden="true" />
                    )}
                    {locked && <span>잠김</span>}
                  </button>
                </div>
              );
            })}
          </div>

          <div className="studio-dock__foot">
            <p className="studio-dock__hint">
              <kbd>Space</kbd> 새 팔레트
              <span aria-hidden="true">·</span>
              색을 클릭해 복사
              <span aria-hidden="true">·</span>
              <Lock size={11} aria-hidden="true" /> 잠그면 유지
            </p>
            <div className="studio-dock__actions">
              <button
                type="button"
                className={`dock-action${isCurrentSaved ? ' is-saved' : ''}`}
                onClick={onSaveCurrent}
                aria-pressed={isCurrentSaved}
              >
                {isCurrentSaved ? (
                  <BookmarkCheck size={16} strokeWidth={2.2} />
                ) : (
                  <Bookmark size={16} strokeWidth={2.2} />
                )}
                {isCurrentSaved ? '저장됨' : '컬렉션 저장'}
              </button>
              <button type="button" className="dock-action" onClick={onShareCurrent}>
                <Link2 size={16} strokeWidth={2.2} />
                링크 복사
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
