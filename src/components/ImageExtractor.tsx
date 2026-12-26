import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type DragEvent,
  type MouseEvent,
  type PointerEvent,
  type ChangeEvent,
} from 'react';
import {
  Blend,
  Bookmark,
  BookmarkCheck,
  Copy,
  Cpu,
  FileImage,
  ImagePlus,
  LoaderCircle,
  Pipette,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  TriangleAlert,
  WandSparkles,
  X,
} from 'lucide-react';
import { hexToRgb, paletteKey, readableInk, rgbToHex } from '../lib/color';
import {
  MAX_EXTRACT_COLORS,
  MIN_EXTRACT_COLORS,
  type ExtractRequest,
  type ExtractResponse,
  type ExtractedColor,
  type PickedColor,
} from '../lib/extract.types';

interface SourceImage {
  name: string;
  label: string;
  width: number;
  height: number;
  fileSize: number | null;
  canvas: HTMLCanvasElement;
  isSample: boolean;
}

interface Sample {
  id: string;
  label: string;
  file: string;
}

const SAMPLES: Sample[] = [
  { id: 'dune', label: '사막의 오후', file: 'dune.svg' },
  { id: 'botanical', label: '보태니컬', file: 'botanical.svg' },
  { id: 'neon', label: '네온 시티', file: 'neon.svg' },
];

const COUNT_OPTIONS = Array.from(
  { length: MAX_EXTRACT_COLORS - MIN_EXTRACT_COLORS + 1 },
  (_, index) => MIN_EXTRACT_COLORS + index,
);
const MAX_FILE_BYTES = 25 * 1024 * 1024;
const MAX_SOURCE_SIDE = 1600;
const LOUPE_SIZE = 124;
const LOUPE_SPAN = 10;

function sampleSrc(file: string): string {
  return `${import.meta.env.BASE_URL}samples/${file}`;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function stripExtension(name: string): string {
  return name.replace(/\.[^./\\]+$/, '');
}

function truncate(value: string, max: number): string {
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.decoding = 'async';
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('image-load-failed'));
    image.src = src;
  });
}

function sourceFromImage(
  image: HTMLImageElement,
  name: string,
  label: string,
  fileSize: number | null,
  isSample: boolean,
): SourceImage {
  const width = image.naturalWidth || image.width;
  const height = image.naturalHeight || image.height;
  if (!width || !height) throw new Error('image-empty');

  const scale = Math.min(1, MAX_SOURCE_SIDE / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('canvas-unavailable');
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = 'high';
  context.drawImage(image, 0, 0, canvas.width, canvas.height);

  return { name, label, width, height, fileSize, canvas, isSample };
}

interface ImageExtractorProps {
  savedKeys: Set<string>;
  onApplyExtracted: (name: string, colors: string[]) => void;
  onToggleSaveExtracted: (name: string, colors: string[]) => void;
  onCopy: (text: string, message: string) => void;
  onNotify: (message: string, tone?: 'default' | 'success' | 'error') => void;
}

export function ImageExtractor({
  savedKeys,
  onApplyExtracted,
  onToggleSaveExtracted,
  onCopy,
  onNotify,
}: ImageExtractorProps) {
  const [source, setSource] = useState<SourceImage | null>(null);
  const [colors, setColors] = useState<ExtractedColor[]>([]);
  const [extracting, setExtracting] = useState(false);
  const [extractError, setExtractError] = useState<string | null>(null);
  const [k, setK] = useState(5);
  const [boost, setBoost] = useState(false);
  const [picks, setPicks] = useState<PickedColor[]>([]);
  const [loadingSource, setLoadingSource] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [retryKey, setRetryKey] = useState(0);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement>(null);
  const loupeRef = useRef<HTMLDivElement>(null);
  const loupeCanvasRef = useRef<HTMLCanvasElement>(null);
  const loupeHexRef = useRef<HTMLSpanElement>(null);
  const workerRef = useRef<Worker | null>(null);
  const requestSeqRef = useRef(0);
  const loadSeqRef = useRef(0);
  const dragDepthRef = useRef(0);

  /* ---------------------------------------------------------------------- */
  /* Worker: k-means++ runs off the main thread on an OffscreenCanvas       */
  /* ---------------------------------------------------------------------- */

  useEffect(() => {
    const worker = new Worker(new URL('../workers/extract.worker.ts', import.meta.url), {
      type: 'module',
    });
    worker.onmessage = (event: MessageEvent<ExtractResponse>) => {
      const response = event.data;
      if (response.id !== requestSeqRef.current) return;
      setExtracting(false);
      if (response.ok) {
        setColors(response.colors);
        setExtractError(null);
      } else {
        setColors([]);
        setExtractError(response.error);
      }
    };
    worker.onerror = () => {
      if (requestSeqRef.current === 0) return;
      setExtracting(false);
      setExtractError('색 분석 중 문제가 생겼어요. 다시 시도해 주세요.');
    };
    workerRef.current = worker;
    return () => {
      worker.terminate();
      workerRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!source) {
      requestSeqRef.current += 1;
      setColors([]);
      setExtractError(null);
      setExtracting(false);
      return;
    }

    const id = ++requestSeqRef.current;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      const worker = workerRef.current;
      if (!worker || cancelled) return;
      setExtracting(true);
      setExtractError(null);
      try {
        const bitmap = await createImageBitmap(source.canvas);
        if (cancelled) {
          bitmap.close();
          return;
        }
        const request: ExtractRequest = { id, bitmap, k, boost };
        worker.postMessage(request, [bitmap]);
      } catch {
        if (!cancelled && id === requestSeqRef.current) {
          setExtracting(false);
          setExtractError('이미지를 분석할 수 없어요. 다른 이미지로 다시 시도해 주세요.');
        }
      }
    }, 150);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [source, k, boost, retryKey]);

  /* ---------------------------------------------------------------------- */
  /* Preview canvas                                                          */
  /* ---------------------------------------------------------------------- */

  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    const sourceCanvas = source?.canvas ?? null;

    const draw = () => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width < 1 || rect.height < 1) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const width = Math.max(1, Math.round(rect.width * dpr));
      const height = Math.max(1, Math.round(rect.height * dpr));
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      const context = canvas.getContext('2d');
      if (!context) return;
      context.setTransform(1, 0, 0, 1, 0, 0);
      context.clearRect(0, 0, width, height);
      if (!sourceCanvas) return;
      const scale = Math.min(width / sourceCanvas.width, height / sourceCanvas.height);
      const drawWidth = sourceCanvas.width * scale;
      const drawHeight = sourceCanvas.height * scale;
      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = 'high';
      context.drawImage(
        sourceCanvas,
        (width - drawWidth) / 2,
        (height - drawHeight) / 2,
        drawWidth,
        drawHeight,
      );
    };

    draw();
    if (!sourceCanvas) return;
    const observer = new ResizeObserver(draw);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [source]);

  /* ---------------------------------------------------------------------- */
  /* Loading images                                                          */
  /* ---------------------------------------------------------------------- */

  const loadSource = async (
    url: string,
    name: string,
    label: string,
    fileSize: number | null,
    isSample: boolean,
  ) => {
    const token = ++loadSeqRef.current;
    setLoadingSource(true);
    setLoadError(null);
    try {
      const image = await loadImageElement(url);
      if (token !== loadSeqRef.current) return;
      const nextSource = sourceFromImage(image, name, label, fileSize, isSample);
      hideLoupe();
      setSource(nextSource);
      setColors([]);
      setExtractError(null);
      setExtracting(true);
      setPicks([]);
    } catch {
      if (token !== loadSeqRef.current) return;
      const message = '이미지를 불러오지 못했어요. 다른 파일로 다시 시도해 주세요.';
      setLoadError(message);
      setLoadingSource(false);
      onNotify(message, 'error');
    } finally {
      if (token === loadSeqRef.current) setLoadingSource(false);
    }
  };

  const handleFile = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      const message = '이미지 파일만 올릴 수 있어요. (PNG, JPG, WebP, GIF, SVG)';
      setLoadError(message);
      onNotify(message, 'error');
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      const message = '이미지는 25MB 이하만 올릴 수 있어요.';
      setLoadError(message);
      onNotify(message, 'error');
      return;
    }
    const url = URL.createObjectURL(file);
    await loadSource(url, file.name, truncate(file.name, 34), file.size, false);
    URL.revokeObjectURL(url);
  };

  const handleFileInput = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file) void handleFile(file);
  };

  const loadSample = (sample: Sample) => {
    const url = sampleSrc(sample.file);
    void loadSource(url, sample.file, `샘플 ${sample.label}`, null, true);
  };

  const openFilePicker = () => fileInputRef.current?.click();

  /* ---------------------------------------------------------------------- */
  /* Drag & drop                                                             */
  /* ---------------------------------------------------------------------- */

  const handleDragEnter = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    dragDepthRef.current += 1;
    setDragActive(true);
  };

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
  };

  const handleDragLeave = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) setDragActive(false);
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    dragDepthRef.current = 0;
    setDragActive(false);
    const file = event.dataTransfer.files?.[0];
    if (file) void handleFile(file);
  };

  /* ---------------------------------------------------------------------- */
  /* Eyedropper (loupe)                                                      */
  /* ---------------------------------------------------------------------- */

  function mapPointerToSource(clientX: number, clientY: number): { px: number; py: number } | null {
    const canvas = previewCanvasRef.current;
    if (!canvas || !source) return null;
    const src = source.canvas;
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1) return null;
    const scale = Math.min(rect.width / src.width, rect.height / src.height);
    const drawWidth = src.width * scale;
    const drawHeight = src.height * scale;
    const offsetX = (rect.width - drawWidth) / 2;
    const offsetY = (rect.height - drawHeight) / 2;
    const x = clientX - rect.left - offsetX;
    const y = clientY - rect.top - offsetY;
    if (x < 0 || y < 0 || x >= drawWidth || y >= drawHeight) return null;
    return {
      px: Math.min(src.width - 1, Math.floor(x / scale)),
      py: Math.min(src.height - 1, Math.floor(y / scale)),
    };
  }

  function samplePixel(px: number, py: number): { hex: string; r: number; g: number; b: number } | null {
    if (!source) return null;
    const context = source.canvas.getContext('2d', { willReadFrequently: true });
    if (!context) return null;
    const data = context.getImageData(px, py, 1, 1).data;
    const r = data[0];
    const g = data[1];
    const b = data[2];
    return { hex: rgbToHex(r, g, b), r, g, b };
  }

  function hideLoupe() {
    loupeRef.current?.classList.remove('is-visible');
  }

  const handlePreviewPointerMove = (event: PointerEvent<HTMLCanvasElement>) => {
    if (!source || event.pointerType === 'touch') return;
    const point = mapPointerToSource(event.clientX, event.clientY);
    const loupe = loupeRef.current;
    const stage = stageRef.current;
    if (!point || !loupe || !stage) {
      hideLoupe();
      return;
    }

    const sampled = samplePixel(point.px, point.py);
    if (!sampled) return;

    const lensCanvas = loupeCanvasRef.current;
    if (lensCanvas) {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const target = Math.round(LOUPE_SIZE * dpr);
      if (lensCanvas.width !== target || lensCanvas.height !== target) {
        lensCanvas.width = target;
        lensCanvas.height = target;
      }
      const context = lensCanvas.getContext('2d');
      if (context) {
        const src = source.canvas;
        const span = Math.min(LOUPE_SPAN, src.width, src.height);
        const sx = Math.max(0, Math.min(src.width - span, point.px + 0.5 - span / 2));
        const sy = Math.max(0, Math.min(src.height - span, point.py + 0.5 - span / 2));
        context.clearRect(0, 0, target, target);
        context.imageSmoothingEnabled = false;
        context.drawImage(src, sx, sy, span, span, 0, 0, target, target);
      }
    }

    if (loupeHexRef.current) loupeHexRef.current.textContent = sampled.hex;

    const stageRect = stage.getBoundingClientRect();
    let left = event.clientX - stageRect.left + 18;
    let top = event.clientY - stageRect.top - LOUPE_SIZE - 16;
    if (top < 0) top = event.clientY - stageRect.top + 22;
    if (left + LOUPE_SIZE > stageRect.width) {
      left = event.clientX - stageRect.left - LOUPE_SIZE - 18;
    }
    left = Math.max(4, left);
    top = Math.max(4, top);
    loupe.style.left = `${left}px`;
    loupe.style.top = `${top}px`;
    loupe.classList.add('is-visible');
  };

  const handlePreviewClick = (event: MouseEvent<HTMLCanvasElement>) => {
    if (!source) return;
    const point = mapPointerToSource(event.clientX, event.clientY);
    if (!point) return;
    const sampled = samplePixel(point.px, point.py);
    if (!sampled) return;

    const picked: PickedColor = {
      hex: sampled.hex,
      x: source.canvas.width > 1 ? point.px / (source.canvas.width - 1) : 0,
      y: source.canvas.height > 1 ? point.py / (source.canvas.height - 1) : 0,
    };
    if (picks.some((item) => item.hex === picked.hex)) {
      onNotify(`${picked.hex} 색은 이미 뽑았어요.`);
    } else {
      onNotify(`${picked.hex} 색을 뽑았어요.`, 'success');
      setPicks((previous) =>
        [picked, ...previous.filter((item) => item.hex !== picked.hex)].slice(0, 8),
      );
    }
    hideLoupe();
  };

  const handlePreviewPointerLeave = () => hideLoupe();
  const handlePreviewPointerUp = (event: PointerEvent<HTMLCanvasElement>) => {
    if (event.pointerType !== 'mouse') hideLoupe();
  };

  /* ---------------------------------------------------------------------- */
  /* Extraction controls & actions                                           */
  /* ---------------------------------------------------------------------- */

  const extractedHexes = colors.map((color) => color.hex);
  const extractedName = source
    ? truncate(`이미지 추출 · ${stripExtension(source.label.replace(/^샘플\s/, ''))}`, 34)
    : '이미지 추출';
  const extractedSaved = extractedHexes.length > 0 && savedKeys.has(paletteKey(extractedHexes));
  const canUseResult = colors.length > 0 && !extracting && !extractError;

  const changeK = (value: number) => {
    if (value === k) return;
    setK(value);
    setExtractError(null);
    if (source) setExtracting(true);
  };

  const toggleBoost = () => {
    setBoost((value) => !value);
    setExtractError(null);
    if (source) setExtracting(true);
  };

  const retryExtraction = () => {
    setExtractError(null);
    if (source) setExtracting(true);
    setRetryKey((value) => value + 1);
  };

  const handleOpenInStudio = () => {
    if (!canUseResult) return;
    onApplyExtracted(extractedName, extractedHexes);
  };

  const handleSaveExtracted = () => {
    if (!canUseResult) return;
    onToggleSaveExtracted(extractedName, extractedHexes);
  };

  const removePick = (hex: string) => {
    setPicks((previous) => previous.filter((item) => item.hex !== hex));
  };

  return (
    <section id="extract" className="section extract" aria-labelledby="extract-title">
      <div className="container">
        <div
          className={`extract-panel${dragActive ? ' is-dragging' : ''}`}
          onDragEnter={handleDragEnter}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
        >
          <div className="extract-panel__aurora" aria-hidden="true" />

          <header className="extract-head">
            <div className="extract-head__main">
              <p className="eyebrow eyebrow--light">
                <span className="eyebrow__spark" aria-hidden="true" />
                IMAGE COLOR EXTRACTOR
              </p>
              <h2 id="extract-title" className="extract-title">
                이미지 속 색을,
                <br />
                <em className="serif">pick</em>하다.
              </h2>
            </div>
            <div className="extract-head__aside">
              <p>
                사진 한 장을 올리면 눈에 띄는 색을 지각적으로 골라 팔레트로 정리해요. 이미지
                위에서 스포이드처럼 원하는 픽셀 하나를 직접 뽑을 수도 있어요.
              </p>
              <ul className="tech-badges" aria-label="이미지 추출 기술">
                <li>
                  <Cpu size={13} aria-hidden="true" />
                  Web Worker
                </li>
                <li>
                  <Blend size={13} aria-hidden="true" />
                  OKLab K-Means++
                </li>
                <li>
                  <ShieldCheck size={13} aria-hidden="true" />
                  100% 로컬 처리
                </li>
              </ul>
            </div>
          </header>

          <div className="extract-grid">
            <div className="extract-stage" ref={stageRef}>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="sr-only"
                tabIndex={-1}
                aria-label="이미지 파일 선택"
                onChange={handleFileInput}
              />

              {loadError && (
                <div className="extract-alert" role="alert">
                  <TriangleAlert size={15} aria-hidden="true" />
                  <span>{loadError}</span>
                  <button
                    type="button"
                    onClick={() => setLoadError(null)}
                    aria-label="오류 메시지 닫기"
                  >
                    <X size={14} />
                  </button>
                </div>
              )}

              {source ? (
                <>
                  <div className="preview-bar">
                    <div className="preview-bar__file">
                      <FileImage size={15} aria-hidden="true" />
                      <strong title={source.name}>{source.label}</strong>
                      <span>
                        {source.width} × {source.height}
                        {source.fileSize ? ` · ${formatBytes(source.fileSize)}` : ''}
                      </span>
                    </div>
                    <button type="button" className="mini-button mini-button--dark" onClick={openFilePicker}>
                      <ImagePlus size={14} aria-hidden="true" />
                      다른 이미지
                    </button>
                  </div>

                  <div className="extract-preview">
                    <canvas
                      ref={previewCanvasRef}
                      className="extract-preview__canvas"
                      onClick={handlePreviewClick}
                      onPointerMove={handlePreviewPointerMove}
                      onPointerLeave={handlePreviewPointerLeave}
                      onPointerUp={handlePreviewPointerUp}
                      onPointerCancel={handlePreviewPointerLeave}
                      aria-label="불러온 이미지. 마우스를 올리면 돋보기가 나타나고, 클릭하면 그 픽셀의 색을 스포이드로 뽑습니다."
                    />
                    <div className="extract-preview__hint" aria-hidden="true">
                      <Pipette size={13} />
                      클릭해서 색 뽑기
                    </div>
                    {loadingSource && (
                      <div className="extract-preview__loading" role="status">
                        <LoaderCircle size={18} className="spin" aria-hidden="true" />
                        이미지 불러오는 중…
                      </div>
                    )}
                  </div>

                  <div className="sample-row sample-row--compact">
                    <span className="sample-row__label">샘플</span>
                    {SAMPLES.map((sample) => (
                      <button
                        key={sample.id}
                        type="button"
                        className="sample-pill"
                        disabled={loadingSource}
                        onClick={() => loadSample(sample)}
                      >
                        <img src={sampleSrc(sample.file)} alt="" width="28" height="20" />
                        {sample.label}
                      </button>
                    ))}
                  </div>
                </>
              ) : (
                <div
                  className="dropzone"
                  onClick={(event) => {
                    if ((event.target as HTMLElement).closest('button')) return;
                    openFilePicker();
                  }}
                >
                  <div className="dropzone__art" aria-hidden="true">
                    <span className="dropzone__tile dropzone__tile--1">#FF4D6D</span>
                    <span className="dropzone__tile dropzone__tile--2">#FFB703</span>
                    <span className="dropzone__tile dropzone__tile--3">#00D4B8</span>
                    <span className="dropzone__tile dropzone__tile--4">#8B6CFF</span>
                    <span className="dropzone__plus">
                      <ImagePlus size={22} />
                    </span>
                  </div>
                  <h3 className="dropzone__title">
                    {loadingSource ? '이미지를 불러오는 중…' : '이미지를 여기로 끌어다 놓으세요'}
                  </h3>
                  <p className="dropzone__desc">
                    또는 클릭해서 파일 선택 · PNG, JPG, WebP, GIF, SVG · 최대 25MB
                  </p>
                  <button
                    type="button"
                    className="btn btn--light"
                    onClick={openFilePicker}
                    disabled={loadingSource}
                  >
                    {loadingSource ? (
                      <LoaderCircle size={17} className="spin" aria-hidden="true" />
                    ) : (
                      <ImagePlus size={17} aria-hidden="true" />
                    )}
                    이미지 선택
                  </button>

                  <div className="sample-row">
                    <span className="sample-row__label">이미지가 없다면, 샘플로 체험</span>
                    <div className="sample-cards">
                      {SAMPLES.map((sample) => (
                        <button
                          key={sample.id}
                          type="button"
                          className="sample-card"
                          disabled={loadingSource}
                          onClick={() => loadSample(sample)}
                        >
                          <img src={sampleSrc(sample.file)} alt="" width="72" height="46" />
                          <span>{sample.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              <div ref={loupeRef} className="loupe" aria-hidden="true">
                <canvas ref={loupeCanvasRef} className="loupe__canvas" />
                <span className="loupe__cross loupe__cross--h" />
                <span className="loupe__cross loupe__cross--v" />
                <span className="loupe__hex" ref={loupeHexRef}>
                  #000000
                </span>
              </div>
            </div>

            <div className="extract-results">
              <p className="sr-only" role="status">
                {!source
                  ? '이미지를 추가하면 추출된 색이 여기에 표시됩니다.'
                  : extracting
                    ? '이미지에서 색을 분석하는 중입니다.'
                    : extractError
                      ? extractError
                      : `${colors.length}가지 색을 추출했습니다.`}
              </p>

              {!source ? (
                <div className="results-placeholder">
                  <div className="results-placeholder__head">
                    <div>
                      <p className="results-kicker">EXTRACTED PALETTE</p>
                      <h3>추출된 색</h3>
                    </div>
                    <span className="results-placeholder__count">Waiting</span>
                  </div>
                  <div className="placeholder-swatches" aria-hidden="true">
                    {['#FF8A7A', '#FFB703', '#7AD1A8', '#4CC9F0', '#8B6CFF'].map((color) => (
                      <span key={color} style={{ background: color }} />
                    ))}
                  </div>
                  <ul className="placeholder-rows" aria-hidden="true">
                    {[0, 1, 2, 3, 4].map((index) => (
                      <li key={index}>
                        <span style={{ width: `${72 - index * 8}%` }} />
                        <span style={{ width: `${34 + index * 5}%` }} />
                      </li>
                    ))}
                  </ul>
                  <p className="results-placeholder__hint">
                    <Pipette size={15} aria-hidden="true" />
                    이미지를 추가하면 눈에 띄는 색을 분석해 여기에 보여드려요.
                  </p>
                </div>
              ) : (
                <>
                  <div className="results-head">
                    <div>
                      <p className="results-kicker">EXTRACTED PALETTE</p>
                      <h3>
                        추출된 색{' '}
                        <span className="results-head__count">
                          {extracting && colors.length === 0 ? '…' : colors.length}
                        </span>
                      </h3>
                    </div>
                    <div className="results-controls">
                      <div className="count-stepper" role="group" aria-label="추출할 색상 수">
                        {COUNT_OPTIONS.map((value) => (
                          <button
                            key={value}
                            type="button"
                            className={k === value ? 'is-active' : ''}
                            aria-pressed={k === value}
                            aria-label={`${value}가지 색 추출`}
                            onClick={() => changeK(value)}
                          >
                            {value}
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        className={`boost-toggle${boost ? ' is-active' : ''}`}
                        aria-pressed={boost}
                        onClick={toggleBoost}
                      >
                        <Sparkles size={13} aria-hidden="true" />
                        생동감 부스트
                      </button>
                    </div>
                  </div>

                  <div className="results-body">
                    {extractError ? (
                      <div className="extract-error">
                        <span className="extract-error__icon">
                          <TriangleAlert size={20} aria-hidden="true" />
                        </span>
                        <p>{extractError}</p>
                        <button
                          type="button"
                          className="btn btn--outline-light btn--sm"
                          onClick={retryExtraction}
                        >
                          <RotateCcw size={14} aria-hidden="true" />
                          다시 시도
                        </button>
                      </div>
                    ) : (
                      <>
                        <ul
                          className={`extract-color-list${extracting ? ' is-loading' : ''}`}
                          aria-busy={extracting}
                        >
                          {colors.length > 0
                            ? colors.map((color, index) => {
                                const ink = readableInk(color.hex);
                                const percentage = Math.round(color.ratio * 100);
                                return (
                                  <li
                                    key={`${index}-${color.hex}`}
                                    className="extract-color"
                                    style={{ '--i': index } as CSSProperties}
                                  >
                                    <button
                                      type="button"
                                      className="extract-chip"
                                      style={{ backgroundColor: color.hex, color: ink }}
                                      onClick={() => onCopy(color.hex, `${color.hex} 복사됨`)}
                                      aria-label={`${color.hex} 복사`}
                                      title="클릭해서 복사"
                                    >
                                      <span>{String(index + 1).padStart(2, '0')}</span>
                                      <Copy size={12} aria-hidden="true" />
                                    </button>
                                    <div className="extract-color__info">
                                      <strong>{color.hex}</strong>
                                      <span>RGB {color.rgb.join(' ')}</span>
                                    </div>
                                    <div
                                      className="extract-color__share"
                                      title={`전체 픽셀의 약 ${percentage}%`}
                                    >
                                      <span>{percentage}%</span>
                                      <span className="share-bar">
                                        <i
                                          style={{
                                            width: `${Math.max(5, percentage)}%`,
                                            backgroundColor: color.hex,
                                          }}
                                        />
                                      </span>
                                    </div>
                                    <button
                                      type="button"
                                      className="extract-color__copy"
                                      onClick={() => onCopy(color.hex, `${color.hex} 복사됨`)}
                                      aria-label={`${color.hex} 복사`}
                                    >
                                      <Copy size={14} aria-hidden="true" />
                                    </button>
                                  </li>
                                );
                              })
                            : Array.from({ length: k }, (_, index) => (
                                <li
                                  key={`skeleton-${index}`}
                                  className="extract-color extract-color--skeleton"
                                  style={{ '--i': index } as CSSProperties}
                                  aria-hidden="true"
                                >
                                  <span className="skeleton skeleton--chip" />
                                  <div className="extract-color__info">
                                    <span className="skeleton skeleton--line" />
                                    <span className="skeleton skeleton--line skeleton--short" />
                                  </div>
                                </li>
                              ))}
                        </ul>
                        {extracting && colors.length > 0 && (
                          <div className="results-overlay" role="status">
                            <LoaderCircle size={17} className="spin" aria-hidden="true" />
                            색을 다시 고르는 중…
                          </div>
                        )}
                      </>
                    )}
                  </div>

                  <div className="picks-block">
                    <div className="picks-head">
                      <span className="results-kicker">EYEDROPPER PICKS</span>
                      <span className="picks-count">{picks.length} / 8</span>
                    </div>
                    {picks.length > 0 ? (
                      <ul className="pick-list">
                        {picks.map((pick) => {
                          const [r, g, b] = hexToRgb(pick.hex);
                          return (
                            <li key={pick.hex} className="pick-chip">
                              <span
                                className="pick-chip__dot"
                                style={{ backgroundColor: pick.hex }}
                                title={`RGB ${r} ${g} ${b}`}
                                aria-hidden="true"
                              />
                              <button
                                type="button"
                                className="pick-chip__hex"
                                onClick={() => onCopy(pick.hex, `${pick.hex} 복사됨`)}
                                aria-label={`${pick.hex} 복사`}
                              >
                                {pick.hex}
                              </button>
                              <button
                                type="button"
                                className="pick-chip__remove"
                                onClick={() => removePick(pick.hex)}
                                aria-label={`${pick.hex} 픽 삭제`}
                              >
                                <X size={12} aria-hidden="true" />
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    ) : (
                      <p className="picks-empty">
                        <Pipette size={14} aria-hidden="true" />
                        이미지 위를 움직여 마음에 드는 픽셀을 클릭해 보세요.
                      </p>
                    )}
                  </div>

                  <div className="results-actions">
                    <button
                      type="button"
                      className="btn btn--light results-actions__primary"
                      disabled={!canUseResult}
                      onClick={handleOpenInStudio}
                    >
                      <WandSparkles size={17} aria-hidden="true" />
                      스튜디오에서 열기
                    </button>
                    <button
                      type="button"
                      className={`btn btn--outline-light${extractedSaved ? ' is-active' : ''}`}
                      disabled={!canUseResult}
                      aria-pressed={extractedSaved}
                      onClick={handleSaveExtracted}
                    >
                      {extractedSaved ? (
                        <BookmarkCheck size={17} aria-hidden="true" />
                      ) : (
                        <Bookmark size={17} aria-hidden="true" />
                      )}
                      {extractedSaved ? '저장됨' : '컬렉션 저장'}
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>

          {dragActive && (
            <div className="drop-overlay" aria-hidden="true">
              <div className="drop-overlay__card">
                <span className="drop-overlay__icon">
                  <ImagePlus size={26} />
                </span>
                <strong>여기에 놓으면 바로 분석해요</strong>
                <span>PNG, JPG, WebP, GIF, SVG · 최대 25MB</span>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
