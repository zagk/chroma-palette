import { BrandMark } from './Header';

function GithubMark({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0 0 16 8c0-4.42-3.58-8-8-8Z" />
    </svg>
  );
}

export function Footer() {
  return (
    <footer className="site-footer">
      <div className="site-footer__watermark" aria-hidden="true">
        chroma.
      </div>
      <div className="container site-footer__inner">
        <div className="site-footer__top">
          <div className="site-footer__brand">
            <a className="brand brand--footer" href="#studio" aria-label="CHROMA 스튜디오 홈">
              <BrandMark size={36} />
              <span className="brand__word">
                chroma<span className="brand__dot">.</span>
              </span>
            </a>
            <p>
              색을 가지고 노는 가장 예쁜 방법.
              <br />
              팔레트 탐색부터 이미지 색 추출까지, 브라우저 안에서.
            </p>
          </div>

          <div className="site-footer__cols">
            <div className="site-footer__col">
              <h3>EXPLORE</h3>
              <a href="#studio">스튜디오</a>
              <a href="#explore">팔레트 탐색</a>
              <a href="#extract">이미지 추출</a>
            </div>
            <div className="site-footer__col">
              <h3>SHORTCUTS</h3>
              <span>
                <kbd>Space</kbd> 새 팔레트
              </span>
              <span>
                <kbd>C</kbd> 전체 HEX 복사
              </span>
              <span>
                <kbd>Esc</kbd> 열린 창 닫기
              </span>
            </div>
            <div className="site-footer__col">
              <h3>PROJECT</h3>
              <a href="https://github.com/zagk/chroma-palette" target="_blank" rel="noreferrer">
                <GithubMark />
                GitHub 소스
              </a>
              <span>React 19 · Three.js</span>
              <span>Vite · GitHub Pages</span>
            </div>
          </div>
        </div>

        <div className="site-footer__bottom">
          <span>© 2026 CHROMA. Made for color lovers.</span>
          <span className="site-footer__tech">
            OKLCH · Web Worker · View Transitions · PWA
          </span>
        </div>
      </div>
    </footer>
  );
}
