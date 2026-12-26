import { readableInk } from './color';

/* -------------------------------------------------------------------------- */
/* Clipboard                                                                  */
/* -------------------------------------------------------------------------- */

export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to the legacy path (permissions / embedded browsers).
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    textarea.style.pointerEvents = 'none';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    textarea.remove();
    return ok;
  } catch {
    return false;
  }
}

/* -------------------------------------------------------------------------- */
/* Share URL                                                                  */
/* -------------------------------------------------------------------------- */

export function buildShareUrl(colors: string[]): string {
  const url = new URL(window.location.href);
  url.hash = '';
  url.search = '';
  url.searchParams.set('p', colors.map((color) => color.replace('#', '').toUpperCase()).join('-'));
  return url.toString();
}

export function parseSharedColors(search: string): string[] | null {
  const params = new URLSearchParams(search);
  const raw = params.get('p') ?? params.get('palette');
  if (!raw) return null;
  const parts = raw.split(/[-,]/);
  if (parts.length < 3 || parts.length > 8) return null;
  const colors: string[] = [];
  for (const part of parts) {
    const value = part.trim().replace(/^#/, '');
    if (!/^[0-9a-fA-F]{6}$/.test(value)) return null;
    colors.push(`#${value.toUpperCase()}`);
  }
  return colors;
}

export function buildUrlWithPalette(colors: string[]): string {
  const url = new URL(window.location.href);
  url.searchParams.set('p', colors.map((color) => color.replace('#', '').toUpperCase()).join('-'));
  return url.toString();
}

/* -------------------------------------------------------------------------- */
/* Export formats                                                             */
/* -------------------------------------------------------------------------- */

export function toCssVariables(colors: string[]): string {
  const lines = colors.map((color, index) => `  --palette-${index + 1}: ${color};`);
  return `:root {\n${lines.join('\n')}\n}`;
}

export function toTailwindTheme(colors: string[]): string {
  const lines = colors.map((color, index) => `  --color-palette-${index + 1}: ${color};`);
  return `@theme {\n${lines.join('\n')}\n}`;
}

export function toPaletteJson(name: string, colors: string[]): string {
  return JSON.stringify(
    {
      name,
      colors,
      count: colors.length,
      exportedAt: new Date().toISOString(),
      generator: 'CHROMA — https://zagk.github.io/chroma-palette/',
    },
    null,
    2,
  );
}

function safeFileName(input: string): string {
  const cleaned = input
    .trim()
    .replace(/[\\/:*?"<>|]+/g, '')
    .replace(/\s+/g, '-')
    .slice(0, 48);
  return cleaned || 'palette';
}

/* -------------------------------------------------------------------------- */
/* PNG export (Canvas 2D)                                                     */
/* -------------------------------------------------------------------------- */

export interface PngExportOptions {
  name: string;
  colors: string[];
  tags?: string[];
}

export async function downloadPalettePng({ name, colors, tags = [] }: PngExportOptions): Promise<void> {
  const width = 1600;
  const height = 1000;
  const bandHeight = 720;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('PNG를 만들 수 없어요.');

  try {
    await document.fonts.ready;
  } catch {
    // Fonts are optional for export.
  }

  const sans = '"Pretendard Variable", Pretendard, "Noto Sans KR", "Apple SD Gothic Neo", sans-serif';
  const mono = '"JetBrains Mono Variable", "JetBrains Mono", ui-monospace, monospace';

  // Footer
  ctx.fillStyle = '#0D0C11';
  ctx.fillRect(0, 0, width, height);

  // Color bands
  const count = colors.length;
  const bandWidth = width / count;
  colors.forEach((color, index) => {
    const x = index * bandWidth;
    const y0 = 0;
    ctx.fillStyle = color;
    ctx.fillRect(Math.floor(x), y0, Math.ceil(bandWidth) + 1, bandHeight);

    const ink = readableInk(color);
    ctx.fillStyle = ink;
    ctx.globalAlpha = 0.72;

    // Index
    ctx.font = `500 22px ${mono}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(String(index + 1).padStart(2, '0'), x + 34, 36);

    // Hex (vertical on narrow bands, horizontal otherwise)
    ctx.globalAlpha = 0.95;
    ctx.textBaseline = 'bottom';
    if (bandWidth < 240) {
      ctx.save();
      ctx.translate(x + 46, bandHeight - 36);
      ctx.rotate(-Math.PI / 2);
      ctx.font = `600 ${bandWidth < 210 ? 23 : 27}px ${mono}`;
      ctx.fillText(color, 0, 0);
      ctx.restore();
    } else {
      ctx.font = `600 ${bandWidth < 300 ? 28 : 34}px ${mono}`;
      ctx.fillText(color, x + 34, bandHeight - 34);
    }
    ctx.globalAlpha = 1;
  });

  // Subtle separation line between bands and footer
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.fillRect(0, bandHeight, width, 1);

  // Meta
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#F6F1E7';
  ctx.font = `800 66px ${sans}`;
  let title = name;
  if (ctx.measureText(title).width > 1040) {
    while (title.length > 1 && ctx.measureText(`${title}…`).width > 1040) title = title.slice(0, -1);
    title = `${title}…`;
  }
  ctx.fillText(title, 64, 840);

  ctx.fillStyle = 'rgba(246,241,231,0.58)';
  ctx.font = `500 26px ${sans}`;
  const tagLine = tags.length > 0 ? tags.map((tag) => `#${tag}`).join('   ') : `${count} color palette`;
  ctx.fillText(tagLine, 66, 898);

  // Brand block
  ctx.textAlign = 'right';
  ctx.fillStyle = '#F6F1E7';
  ctx.font = `700 42px ${mono}`;
  ctx.fillText('CHROMA', width - 64, 836);
  ctx.fillStyle = 'rgba(246,241,231,0.5)';
  ctx.font = `500 19px ${mono}`;
  ctx.fillText('COLOR STUDIO', width - 64, 874);

  // Little palette dots
  const dotSize = 18;
  const gap = 12;
  const totalDots = colors.length * dotSize + (colors.length - 1) * gap;
  colors.forEach((color, index) => {
    const cx = width - 64 - totalDots + index * (dotSize + gap);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(cx + dotSize / 2, 912, dotSize / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 1;
    ctx.stroke();
  });

  // Thin bottom accent strip
  colors.forEach((color, index) => {
    const segment = width / colors.length;
    ctx.fillStyle = color;
    ctx.fillRect(index * segment, height - 8, Math.ceil(segment) + 1, 8);
  });

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('PNG를 만들 수 없어요.');

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `chroma-${safeFileName(name)}.png`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}
