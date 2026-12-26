import { useState, type CSSProperties } from 'react';
import {
  BadgeCheck,
  Bookmark,
  BookmarkCheck,
  Braces,
  Code2,
  Copy,
  Download,
  Heart,
  ImageDown,
  LoaderCircle,
  Paintbrush,
  Share2,
  WandSparkles,
  X,
} from 'lucide-react';
import { bestTextOn, formatHsl, formatRgb, readableInk } from '../lib/color';
import {
  downloadPalettePng,
  toCssVariables,
  toPaletteJson,
  toTailwindTheme,
} from '../lib/share';
import type { PaletteDetail } from '../types';
import { Modal } from './Modal';

interface PaletteDetailDialogProps {
  palette: PaletteDetail | null;
  saved: boolean;
  onClose: () => void;
  onApply: (palette: PaletteDetail) => void;
  onToggleSave: (palette: PaletteDetail) => void;
  onShare: (palette: PaletteDetail) => void;
  onCopy: (text: string, message: string) => void;
  onNotify: (message: string, tone?: 'default' | 'success' | 'error') => void;
}

const numberFormatter = new Intl.NumberFormat('ko-KR');

function gradeClass(grade: string): string {
  return grade.toLowerCase().replace(/\s+/g, '-');
}

export function PaletteDetailDialog({
  palette,
  saved,
  onClose,
  onApply,
  onToggleSave,
  onShare,
  onCopy,
  onNotify,
}: PaletteDetailDialogProps) {
  const [exporting, setExporting] = useState(false);

  const handlePng = async () => {
    if (!palette || exporting) return;
    setExporting(true);
    try {
      await downloadPalettePng({
        name: palette.name,
        colors: palette.colors,
        tags: palette.tags,
      });
      onNotify('PNG 이미지를 저장했어요.', 'success');
    } catch {
      onNotify('PNG를 만들지 못했어요. 다시 시도해 주세요.', 'error');
    } finally {
      setExporting(false);
    }
  };

  return (
    <Modal
      open={Boolean(palette)}
      onClose={onClose}
      className="detail-dialog"
      labelledBy="detail-title"
    >
      {palette && (
        <div className="detail">
          <header className="detail__header">
            <div className="detail__heading">
              <p className="detail__kicker">
                {palette.source === 'curated' ? 'CURATED PALETTE' : 'MY PALETTE'}
                <span aria-hidden="true">·</span>
                {palette.colors.length} COLORS
                {typeof palette.likes === 'number' && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="detail__likes">
                      <Heart size={12} aria-hidden="true" />
                      {numberFormatter.format(palette.likes)}
                    </span>
                  </>
                )}
              </p>
              <h2 id="detail-title" className="detail__title">
                {palette.name}
              </h2>
              {palette.tags.length > 0 && (
                <div className="detail__tags">
                  {palette.tags.map((tag) => (
                    <span key={tag}>#{tag}</span>
                  ))}
                </div>
              )}
            </div>
            <button type="button" className="icon-button modal-close" onClick={onClose} aria-label="닫기">
              <X size={20} />
            </button>
          </header>

          <div
            className={`detail__strip${palette.colors.length > 5 ? ' is-dense' : ''}`}
            role="group"
            aria-label="팔레트 색상 — 클릭해서 HEX 복사"
          >
            {palette.colors.map((hex, index) => (
              <button
                key={`${index}-${hex}`}
                type="button"
                className="detail__band"
                style={{ backgroundColor: hex, color: readableInk(hex) }}
                aria-label={`${hex} 복사`}
                title="클릭해서 복사"
                onClick={() => onCopy(hex, `${hex} 복사됨`)}
              >
                <span className="detail__band-index">{String(index + 1).padStart(2, '0')}</span>
                <span className="detail__band-hex">{hex}</span>
              </button>
            ))}
          </div>

          <div className="detail__grid">
            <section className="detail__colors" aria-label="색상 코드와 명도 대비">
              <h3 className="detail__section-title">
                COLOR VALUES <span>클릭해서 복사</span>
              </h3>
              <ul className="color-list">
                {palette.colors.map((hex, index) => {
                  const link = bestTextOn(hex, palette.colors);
                  return (
                    <li key={`${index}-${hex}`} className="color-row">
                      <button
                        type="button"
                        className="color-row__chip"
                        style={{ backgroundColor: hex, color: readableInk(hex) }}
                        onClick={() => onCopy(hex, `${hex} 복사됨`)}
                        aria-label={`${hex} 복사`}
                        title="클릭해서 복사"
                      >
                        {String(index + 1).padStart(2, '0')}
                      </button>

                      <div className="color-row__values">
                        <div className="color-row__hex-line">
                          <strong>{hex}</strong>
                          <button
                            type="button"
                            className="mini-copy"
                            onClick={() => onCopy(hex, `${hex} 복사됨`)}
                            aria-label={`${hex} 복사`}
                          >
                            <Copy size={13} />
                          </button>
                        </div>
                        <span>RGB {formatRgb(hex)}</span>
                        <span>HSL {formatHsl(hex)}</span>
                      </div>

                      <div
                        className="color-row__a11y"
                        title="이 색을 배경으로 할 때 가장 잘 읽히는 텍스트 색과 WCAG 대비율"
                      >
                        <span
                          className="a11y-tile"
                          style={{ backgroundColor: hex, color: link.color } as CSSProperties}
                          aria-hidden="true"
                        >
                          Aa
                        </span>
                        <span className="a11y-meta">
                          <strong>{link.ratio.toFixed(1)}:1</strong>
                          <em className={`grade grade--${gradeClass(link.grade)}`}>
                            {link.grade}
                          </em>
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ul>
              <p className="detail__a11y-note">
                <BadgeCheck size={15} aria-hidden="true" />
                <span>
                  각 색 위에서 가장 대비가 높은 텍스트 색(팔레트 색 포함)을 골라 WCAG 등급을
                  표시했어요. AA는 4.5:1, AAA는 7:1 이상이에요.
                </span>
              </p>
            </section>

            <aside className="detail__side">
              <div className="detail__actions">
                <button
                  type="button"
                  className="btn btn--primary btn--full"
                  onClick={() => onApply(palette)}
                >
                  <WandSparkles size={17} strokeWidth={2.2} />
                  이 팔레트로 놀기
                </button>
                <div className="detail__action-row">
                  <button
                    type="button"
                    className={`btn btn--soft${saved ? ' is-active' : ''}`}
                    onClick={() => onToggleSave(palette)}
                    aria-pressed={saved}
                  >
                    {saved ? (
                      <BookmarkCheck size={16} strokeWidth={2.2} />
                    ) : (
                      <Bookmark size={16} strokeWidth={2.2} />
                    )}
                    {saved ? '저장됨' : '컬렉션 저장'}
                  </button>
                  <button
                    type="button"
                    className="btn btn--soft"
                    onClick={() => onShare(palette)}
                  >
                    <Share2 size={16} strokeWidth={2.2} />
                    공유
                  </button>
                </div>
              </div>

              <div className="detail__export">
                <h3 className="detail__section-title">
                  EXPORT <span>복사 또는 저장</span>
                </h3>
                <div className="export-grid">
                  <button
                    type="button"
                    className="export-card"
                    onClick={() =>
                      onCopy(toCssVariables(palette.colors), 'CSS 변수를 복사했어요.')
                    }
                  >
                    <span className="export-card__icon">
                      <Code2 size={17} />
                    </span>
                    <span className="export-card__text">
                      <strong>CSS 변수</strong>
                      <em>:root --palette-*</em>
                    </span>
                    <Copy size={14} className="export-card__trail" aria-hidden="true" />
                  </button>

                  <button
                    type="button"
                    className="export-card"
                    onClick={() =>
                      onCopy(toTailwindTheme(palette.colors), 'Tailwind v4 테마를 복사했어요.')
                    }
                  >
                    <span className="export-card__icon">
                      <Paintbrush size={17} />
                    </span>
                    <span className="export-card__text">
                      <strong>Tailwind v4</strong>
                      <em>@theme --color-palette-*</em>
                    </span>
                    <Copy size={14} className="export-card__trail" aria-hidden="true" />
                  </button>

                  <button
                    type="button"
                    className="export-card"
                    onClick={() =>
                      onCopy(toPaletteJson(palette.name, palette.colors), 'JSON을 복사했어요.')
                    }
                  >
                    <span className="export-card__icon">
                      <Braces size={17} />
                    </span>
                    <span className="export-card__text">
                      <strong>JSON</strong>
                      <em>name · colors · count</em>
                    </span>
                    <Copy size={14} className="export-card__trail" aria-hidden="true" />
                  </button>

                  <button
                    type="button"
                    className="export-card"
                    onClick={handlePng}
                    disabled={exporting}
                  >
                    <span className="export-card__icon">
                      {exporting ? (
                        <LoaderCircle size={17} className="spin" />
                      ) : (
                        <ImageDown size={17} />
                      )}
                    </span>
                    <span className="export-card__text">
                      <strong>{exporting ? '만드는 중…' : 'PNG 이미지'}</strong>
                      <em>1600 × 1000 다운로드</em>
                    </span>
                    <Download size={14} className="export-card__trail" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </aside>
          </div>
        </div>
      )}
    </Modal>
  );
}
