import { ArrowUpRight, Bookmark, LayoutGrid, Trash2, X } from 'lucide-react';
import type { PaletteSource, SavedPalette } from '../types';
import { Modal } from './Modal';

interface CollectionDialogProps {
  open: boolean;
  saved: SavedPalette[];
  onClose: () => void;
  onOpenPalette: (palette: SavedPalette) => void;
  onRemove: (id: string) => void;
  onClear: () => void;
  onExplore: () => void;
}

const SOURCE_LABELS: Record<PaletteSource, string> = {
  curated: '큐레이션',
  generator: '직접 생성',
  image: '이미지 추출',
  shared: '공유된 팔레트',
};

export function CollectionDialog({
  open,
  saved,
  onClose,
  onOpenPalette,
  onRemove,
  onClear,
  onExplore,
}: CollectionDialogProps) {
  return (
    <Modal open={open} onClose={onClose} className="drawer-dialog" labelledBy="collection-title">
      <div className="drawer">
        <header className="drawer__head">
          <div>
            <p className="drawer__kicker">YOUR COLLECTION</p>
            <h2 id="collection-title" className="drawer__title">
              내 컬렉션
              <span className="drawer__count">{saved.length}</span>
            </h2>
          </div>
          <button type="button" className="icon-button modal-close" onClick={onClose} aria-label="닫기">
            <X size={20} />
          </button>
        </header>

        <div className="drawer__body">
          {saved.length === 0 ? (
            <div className="collection-empty">
              <div className="collection-empty__art" aria-hidden="true">
                <Bookmark size={28} />
              </div>
              <h3>아직 저장한 팔레트가 없어요.</h3>
              <p>
                마음에 드는 팔레트의 북마크를 눌러 모아보세요. 직접 만든 팔레트와 이미지에서
                뽑은 팔레트도 이곳에 저장할 수 있어요.
              </p>
              <button type="button" className="btn btn--primary" onClick={onExplore}>
                <LayoutGrid size={16} />
                팔레트 둘러보기
              </button>
            </div>
          ) : (
            <>
              <p className="drawer__lead">
                저장한 팔레트는 이 브라우저에만 보관돼요. 눌러서 스튜디오로 바로 가져올 수 있어요.
              </p>
              <ul className="saved-list">
                {saved.map((palette) => (
                  <li key={palette.id} className="saved-item">
                    <button
                      type="button"
                      className="saved-item__open"
                      onClick={() => onOpenPalette(palette)}
                      aria-label={`${palette.name} 스튜디오에서 열기`}
                    >
                      <span className="saved-item__strip" aria-hidden="true">
                        {palette.colors.map((hex, index) => (
                          <span key={`${index}-${hex}`} style={{ backgroundColor: hex }} />
                        ))}
                      </span>
                      <span className="saved-item__meta">
                        <strong>{palette.name}</strong>
                        <span>
                          {SOURCE_LABELS[palette.source]} · {palette.colors.length} colors
                        </span>
                      </span>
                      <ArrowUpRight size={17} className="saved-item__go" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="saved-item__remove"
                      onClick={() => onRemove(palette.id)}
                      aria-label={`${palette.name} 컬렉션에서 삭제`}
                      title="삭제"
                    >
                      <Trash2 size={15} />
                    </button>
                  </li>
                ))}
              </ul>
              <button type="button" className="text-button drawer__clear" onClick={onClear}>
                <Trash2 size={14} />
                컬렉션 비우기
              </button>
            </>
          )}
        </div>

        {saved.length > 0 && (
          <footer className="drawer__foot">
            <button type="button" className="btn btn--outline btn--full" onClick={onExplore}>
              <LayoutGrid size={16} />
              팔레트 더 둘러보기
            </button>
          </footer>
        )}
      </div>
    </Modal>
  );
}
