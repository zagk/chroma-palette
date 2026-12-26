import { useEffect, useState, type MouseEvent } from 'react';
import { Bookmark, Moon, Sun } from 'lucide-react';
import type { Theme } from '../hooks/useTheme';

interface HeaderProps {
  theme: Theme;
  onToggleTheme: (origin?: { x: number; y: number }) => void;
  savedCount: number;
  onOpenCollection: () => void;
  activeSection: string;
}

const NAV_ITEMS = [
  { id: 'studio', label: '스튜디오' },
  { id: 'explore', label: '팔레트 탐색' },
  { id: 'extract', label: '이미지 추출' },
];

export function BrandMark({ size = 32 }: { size?: number }) {
  return (
    <svg
      className="brand-mark"
      width={size}
      height={size}
      viewBox="0 0 32 32"
      role="img"
      aria-label="CHROMA 로고"
    >
      <rect width="32" height="32" rx="10" fill="currentColor" />
      <circle cx="12" cy="12" r="5.2" fill="#FF4D6D" />
      <circle cx="20" cy="12" r="5.2" fill="#FFB703" />
      <circle cx="12" cy="20" r="5.2" fill="#00D4B8" />
      <circle cx="20" cy="20" r="5.2" fill="#8B6CFF" />
    </svg>
  );
}

export function Header({
  theme,
  onToggleTheme,
  savedCount,
  onOpenCollection,
  activeSection,
}: HeaderProps) {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 16);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const handleTheme = (event: MouseEvent<HTMLButtonElement>) => {
    onToggleTheme({ x: event.clientX, y: event.clientY });
  };

  return (
    <header className={`site-header${scrolled ? ' is-scrolled' : ''}`}>
      <div className="container site-header__inner">
        <a className="brand" href="#studio" aria-label="CHROMA 스튜디오 홈">
          <BrandMark />
          <span className="brand__word">
            chroma<span className="brand__dot">.</span>
          </span>
        </a>

        <nav className="primary-nav" aria-label="주요 섹션">
          {NAV_ITEMS.map((item) => {
            const active = activeSection === item.id;
            return (
              <a
                key={item.id}
                className={`primary-nav__link${active ? ' is-active' : ''}`}
                href={`#${item.id}`}
                aria-current={active ? 'location' : undefined}
              >
                {item.label}
              </a>
            );
          })}
        </nav>

        <div className="header-actions">
          <button
            type="button"
            className="icon-button header-icon"
            onClick={handleTheme}
            aria-label={theme === 'dark' ? '라이트 모드로 전환' : '다크 모드로 전환'}
            title={theme === 'dark' ? '라이트 모드' : '다크 모드'}
          >
            {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
          </button>

          <button
            type="button"
            className="collection-button"
            onClick={onOpenCollection}
            aria-label={`내 컬렉션 열기, 저장한 팔레트 ${savedCount}개`}
          >
            <Bookmark size={17} />
            <span className="collection-button__label">컬렉션</span>
            <span className={`collection-button__count${savedCount > 0 ? ' has-items' : ''}`}>
              {savedCount}
            </span>
          </button>
        </div>
      </div>
    </header>
  );
}
