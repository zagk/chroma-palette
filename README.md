# CHROMA — Color Palette Studio

> 색을 갖고, _play_ 할 시간.

Three.js로 살아 움직이는 컬러 팔레트 스튜디오입니다. 61가지 큐레이션 팔레트 탐색, 잠금이 가능한 팔레트 생성기, 이미지에서 색을 뽑아내는 추출기, 컬렉션과 다양한 내보내기 기능을 한 페이지에 담았습니다.

**Live demo → [zagk.github.io/chroma-palette](https://zagk.github.io/chroma-palette/)**

![CHROMA 미리보기](docs/preview.png)

## 주요 기능

### 1. Studio — 3D 라이브 팔레트 스튜디오

- 현재 팔레트 5가지 색이 **Three.js**로 만든 3D 링 조형물에 실시간 반영됩니다. 드래그하거나 캔버스에 포커스한 뒤 방향키로 회전할 수 있어요.
- **OKLCH 기반 생성기**: 자동 · 파스텔 · 비비드 · 어스 · 레트로 · 모노 · 네온 7가지 무드. 색을 잠그면 다음 생성에서도 그대로 유지됩니다.
- 색상 클릭으로 HEX 복사, Space로 새 팔레트 생성, C로 전체 HEX 복사.
- 3D 렌더링이 불가능한 환경에서는 CSS 폴백 조형물로 자동 전환됩니다.

### 2. Explore — 61가지 큐레이션 팔레트

- 분위기 태그와 색상 패밀리(레드 · 오렌지 · 옐로우 · 그린 · 민트 · 블루 · 퍼플 · 핑크 · 브라운 · 뉴트럴)로 필터링.
- 이름 · 태그 · HEX 코드 검색, 인기순 · 최신순 · 이름순 · 랜덤 정렬, 더 보기 페이지네이션.
- 카드의 색을 클릭하면 상세 모달에서 HEX/RGB/HSL, **WCAG 명도 대비 등급(AA/AAA)**, 내보내기를 확인할 수 있습니다.
- 내보내기: CSS 변수, **Tailwind v4 `@theme`**, JSON 복사, **1600×1000 PNG** 다운로드.

### 3. Extract — 이미지 컬러 추출기

- 이미지를 드래그 앤 드롭하거나 파일 선택으로 업로드 (PNG, JPG, WebP, GIF, SVG · 최대 25MB).
- **OKLab 공간 K-Means++** 클러스터링으로 3–8가지 대표색 추출. 색상 수 조절과 생동감 부스트 지원.
- **Web Worker + OffscreenCanvas**에서 분석해 메인 스레드를 막지 않습니다. 이미지는 서버로 전송되지 않고 브라우저 안에서만 처리됩니다.
- 이미지 위를 움직이면 **스포이드 돋보기**가 나타나고, 클릭한 픽셀 색을 최대 8개까지 픽으로 모을 수 있습니다.
- 바로 내장 샘플 3종(사막의 오후 · 보태니컬 · 네온 시티)으로 체험할 수 있으며, 추출 결과는 스튜디오로 보내거나 컬렉션에 저장할 수 있습니다.

### 4. Collection & 공유

- 마음에 드는 팔레트를 저장하면 `localStorage`에 보관됩니다. 컬렉션 드로어에서 열기 · 삭제 · 비우기가 가능합니다.
- 현재 팔레트는 URL `?p=` 파라미터에 자동 동기화되어, 링크를 복사해 공유하면 같은 팔레트로 바로 열립니다. 모바일에서는 Web Share API를 사용합니다.

### 5. 최신 웹 기술 & 디테일

- **React 19 + TypeScript + Vite 8**
- **Three.js** — `MeshPhysicalMaterial`(클리어코트 · 아이리디센스), PMREM 룸 환경, 실시간 컬러 트윈, 포인터 드래그 회전
- **Web Worker + OffscreenCanvas + OKLab K-Means++** 이미지 분석
- **View Transitions API** — 테마 전환 시 클릭 지점에서 퍼지는 원형 리빌
- **Native `<dialog>`** — 포커스 트랩 · ESC 닫기 · 백드롭 클릭, 모바일 바텀 시트
- **Popover API** — 토스트가 `<dialog>`보다 위(top layer)에 표시
- **PWA** — 매니페스트, 아이콘, 서비스 워커 기반 오프라인 앱 셸
- OKLCH 색 공간 변환 · 게임트 매핑 · WCAG 대비 계산
- 자체 호스팅 웹폰트(Pretendard Variable, Instrument Serif, JetBrains Mono)
- 다크/라이트 테마, 반응형 레이아웃, 모바일 하단 내비게이션, `prefers-reduced-motion` 대응

## 키보드 단축키

| 키 | 동작 |
| --- | --- |
| `Space` | 새 팔레트 생성 (잠긴 색은 유지) |
| `C` | 현재 팔레트의 전체 HEX 코드 복사 |
| `Esc` | 열린 모달/드로어 닫기 |
| `←` `→` `↑` `↓` | 3D 캔버스에 포커스가 있을 때 조형물 회전 |

입력창에 포커스가 있거나 모달이 열려 있을 때, 또는 키보드로 버튼에 포커스한 상태에서는 기본 동작을 방해하지 않습니다.

## URL 파라미터

```
https://zagk.github.io/chroma-palette/?p=0B132B-FF4D6D-FFB703-00E5C0-F7F3E8
https://zagk.github.io/chroma-palette/?family=brown
https://zagk.github.io/chroma-palette/?family=brown&p=FFE5D9-FFCAD4-F4ACB7-D88C9A-9D8189
```

- `p` (또는 `palette`): 3–8개의 HEX 색상(대시 또는 쉼표 구분).
- `family` (또는 `color`): `red`, `orange`, `yellow`, `green`, `teal`, `blue`, `purple`, `pink`, `brown`, `neutral`. 한글 라벨(`브라운`)도 지원합니다.
- `?family=brown`은 [coolors.co/colors/brown](https://coolors.co/colors/brown)처럼 색상 패밀리별 탐색 페이지로 바로 연결되는 딥링크 역할을 합니다.

## 기술 스택

| 영역 | 사용 기술 |
| --- | --- |
| UI | React 19, TypeScript 7, Lucide icons |
| 빌드 | Vite 8, GitHub Actions, GitHub Pages |
| 3D | Three.js 0.188 (`WebGLRenderer`, `MeshPhysicalMaterial`, `PMREMGenerator`, `RoomEnvironment`, `Timer`) |
| 컬러 사이언스 | OKLab / OKLCH 변환, chroma 기반 게임트 매핑, WCAG 상대 휘도 |
| 이미지 분석 | Web Worker, OffscreenCanvas, K-Means++ (OKLab), 결정적 시드 |
| 스타일 | 모던 CSS (custom properties, `color-mix()`, `:has()`, containerless 반응형, `@keyframes`), 자체 호스팅 폰트 |
| 테스트 | Vitest (35개 단위 테스트) |

## 시작하기

필요 환경: **Node.js 22.12+**, npm

```bash
npm install
npm run dev       # http://127.0.0.1:5173
npm test          # 단위 테스트 (Vitest, 35개)
npm run build     # 타입 체크 + 프로덕션 빌드 (dist/)
npm run preview   # 빌드 결과 로컬 미리보기

# 선택: 로컬 Chrome/Edge가 설치되어 있다면 E2E 스모크 테스트 (22개 체크)
npm run test:e2e -- http://127.0.0.1:4173/
```

> `BROWSER_PATH` 환경변수로 Chrome/Edge 실행 파일 경로를 지정할 수 있습니다. E2E는 데스크톱·모바일 뷰포트, 팔레트 생성/잠금, 검색/필터, 모달, 이미지 추출, 클립보드, PNG 다운로드, 테마 전환, 딥링크를 실제 브라우저에서 검증합니다.

### GitHub Pages 배포

`.github/workflows/deploy.yml`이 `main` 브랜치 푸시마다 테스트 · 빌드 후 GitHub Pages에 자동 배포합니다.

1. 저장소 **Settings → Pages → Build and deployment → Source**를 **GitHub Actions**로 설정합니다.
2. `main`에 푸시하면 워크플로가 `VITE_BASE=/<저장소 이름>/`으로 빌드해 서브패스에서도 에셋 · PWA · 서비스 워커가 정상 동작합니다.
3. 저장소 이름을 바꾸면 워크플로가 자동으로 새 경로를 사용합니다. `index.html`의 canonical / OG URL만 새 주소에 맞게 수정하세요.

로컬에서 서브패스 빌드를 확인하려면:

```bash
# macOS / Linux / Git Bash
VITE_BASE=/chroma-palette/ npm run build
# Windows PowerShell
$env:VITE_BASE='/chroma-palette/'; npm run build

# dist/를 /chroma-palette/ 경로에 마운트해 정적 서빙
```

> 참고: `vite preview`는 `base`가 설정된 빌드에서 서브패스 에셋을 루트에서 서빙하므로, 서브패스 동작은 GitHub Pages 또는 정적 서버 마운트로 확인하는 것이 정확합니다.

## 프로젝트 구조

```
chroma-palette/
├─ .github/workflows/deploy.yml   # GitHub Pages 배포
├─ public/
│  ├─ icons/                      # PWA 아이콘 (192/512/maskable/apple)
│  ├─ samples/                    # 내장 샘플 이미지 3종 (SVG)
│  ├─ favicon.svg · manifest.webmanifest · sw.js
│  ├─ og-image.png                # Open Graph 이미지 (1200×630)
│  └─ robots.txt · sitemap.xml
├─ scripts/
│  ├─ e2e-check.mjs               # 선택 E2E 스모크 테스트 (Playwright Core)
│  └─ generate-icons.mjs          # PWA 아이콘 PNG 생성 (sharp)
├─ src/
│  ├─ components/                 # Header, Hero, ChromaScene, Explore, ImageExtractor, dialogs …
│  ├─ data/palettes.ts            # 큐레이션 팔레트 61종
│  ├─ hooks/useTheme.ts           # 테마 + View Transition 리빌
│  ├─ lib/
│  │  ├─ color.ts                 # sRGB/HSL/OKLab/OKLCH, 대비, 색상 패밀리
│  │  ├─ generator.ts             # OKLCH 무드별 팔레트 생성 + 잠금 병합
│  │  ├─ kmeans.ts                # OKLab K-Means++ 추출
│  │  └─ share.ts                 # 클립보드, URL, CSS/Tailwind/JSON/PNG 내보내기
│  ├─ workers/extract.worker.ts   # OffscreenCanvas + K-Means++ Worker
│  ├─ styles/                     # base · header-hero · explore · extract · overlays · footer
│  └─ App.tsx                     # 상태 · 단축키 · 컬렉션 · 라우팅 없는 URL 상태
└─ index.html                     # 메타 태그, JSON-LD, 테마 FOUC 방지 스크립트
```

## 알아두면 좋은 점

- **큐레이션 팔레트는 모두 이 프로젝트를 위해 새로 조합한 오리지널 팔레트**입니다. Color Hunt, COLOURlovers, Coolors는 기능과 경험의 참고 자료로만 사용했습니다.
- 이미지에 실제 색이 적으면(예: 단색 로고) 요청한 색상 수보다 적게 반환될 수 있습니다. 비슷한 클러스터를 병합하기 때문입니다.
- 컬렉션과 최근 팔레트는 브라우저 `localStorage`에만 저장됩니다. 기기를 바꾸면 공유 링크(`?p=`)로 팔레트를 옮길 수 있습니다.
- 오프라인 앱 셸은 첫 방문 후 서비스 워커가 준비되면 동작합니다. 오프라인 상태에서는 웹폰트가 시스템 폰트로 대체될 수 있습니다.
- 클립보드 복사는 HTTPS 또는 `localhost`에서 가장 안정적으로 동작하며, 그 외 환경에서는 레거시 복사 방식으로 폴백합니다.

## 라이선스

[MIT](LICENSE) © 2026 zagk
