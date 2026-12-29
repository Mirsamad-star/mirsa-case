import arenaBg from '../assets/ad-banners/arena.webp';
import goldBg from '../assets/ad-banners/gold.webp';
import { formatPrize, type AdCurrency, type AdPrize } from './advertisements';

export type BannerFormat = 'desktop' | 'mobile';
export type BannerStyle = 'arena' | 'gold' | 'neon';
export type BannerThemeKey = 'violet' | 'magenta' | 'ice' | 'gold';

export interface BannerRenderOptions {
  format: BannerFormat;
  style: BannerStyle;
  theme: BannerThemeKey;
  headline: string;
  prizes: AdPrize[];
  currency: AdCurrency;
  badgeText: string;
  placeLabels: Record<1 | 2 | 3, string>;
  variant: number;
}

export const BANNER_DIMENSIONS: Record<BannerFormat, { width: number; height: number }> = {
  desktop: { width: 1920, height: 1080 },
  mobile: { width: 1080, height: 1350 },
};

export const BANNER_STYLE_KEYS: BannerStyle[] = ['arena', 'gold', 'neon'];
export const BANNER_THEME_KEYS: BannerThemeKey[] = ['violet', 'magenta', 'ice', 'gold'];
export const BANNER_THEME_SWATCH: Record<BannerThemeKey, { from: string; to: string }> = {
  violet: { from: '#c084fc', to: '#d946ef' },
  magenta: { from: '#fb7185', to: '#c026d3' },
  ice: { from: '#38bdf8', to: '#6366f1' },
  gold: { from: '#fde68a', to: '#f59e0b' },
};

interface ThemePalette {
  accent: string;
  accentRgb: string;
  accent2: string;
  glowA: string;
  glowB: string;
  gold: string;
}

const THEMES: Record<BannerThemeKey, ThemePalette> = {
  violet: { accent: '#c084fc', accentRgb: '192,132,252', accent2: '#f0abfc', glowA: '168,85,247', glowB: '217,70,239', gold: '#f7cf4d' },
  magenta: { accent: '#fb7185', accentRgb: '251,113,133', accent2: '#f9a8d4', glowA: '236,72,153', glowB: '192,38,211', gold: '#ffd166' },
  ice: { accent: '#38bdf8', accentRgb: '56,189,248', accent2: '#a5b4fc', glowA: '14,165,233', glowB: '99,102,241', gold: '#f7cf4d' },
  gold: { accent: '#fbbf24', accentRgb: '251,191,36', accent2: '#fde68a', glowA: '245,158,11', glowB: '168,85,247', gold: '#ffe08a' },
};

const BG_SRC: Partial<Record<BannerStyle, string>> = { arena: arenaBg, gold: goldBg };
export const BANNER_STYLE_PREVIEW: Partial<Record<BannerStyle, string>> = BG_SRC;
const FONT_DISPLAY = '"Orbitron", "Rajdhani", sans-serif';
const FONT_TECH = '"Rajdhani", "Inter", sans-serif';
const FONT_SANS = '"Inter", sans-serif';

const RANKS: Record<1 | 2 | 3, { light: string; base: string; dark: string; rgb: string; text: string }> = {
  1: { light: '#fff3bf', base: '#f7cf4d', dark: '#a16207', rgb: '247,207,77', text: '#ffe08a' },
  2: { light: '#ffffff', base: '#cbd5e1', dark: '#64748b', rgb: '203,213,225', text: '#e8eef7' },
  3: { light: '#ffd7b0', base: '#fb923c', dark: '#9a3412', rgb: '251,146,60', text: '#fdba74' },
};

const rgba = (rgb: string, alpha: number) => `rgba(${rgb},${alpha})`;

function hashString(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed: number) {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function roundRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function fillRound(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, fill: string | CanvasGradient) {
  roundRectPath(ctx, x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
}

function strokeRound(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, stroke: string | CanvasGradient, lineWidth = 2) {
  roundRectPath(ctx, x, y, w, h, r);
  ctx.strokeStyle = stroke;
  ctx.lineWidth = lineWidth;
  ctx.stroke();
}

function measureSpaced(ctx: CanvasRenderingContext2D, text: string, spacing: number): number {
  let total = 0;
  for (const ch of text) total += ctx.measureText(ch).width + spacing;
  return Math.max(0, total - spacing);
}

function drawSpaced(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, spacing: number, align: 'left' | 'center' | 'right' = 'left') {
  const total = measureSpaced(ctx, text, spacing);
  let cx = align === 'center' ? x - total / 2 : align === 'right' ? x - total : x;
  const prevAlign = ctx.textAlign;
  ctx.textAlign = 'left';
  for (const ch of text) {
    ctx.fillText(ch, cx, y);
    cx += ctx.measureText(ch).width + spacing;
  }
  ctx.textAlign = prevAlign;
  return total;
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (!line || ctx.measureText(candidate).width <= maxWidth) {
      line = candidate;
    } else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function fitHeadline(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number, startSize: number, minSize: number) {
  let size = startSize;
  let lines: string[] = [];
  for (; size >= minSize; size -= 2) {
    ctx.font = `900 ${size}px ${FONT_DISPLAY}`;
    lines = wrapText(ctx, text, maxWidth);
    if (lines.length <= maxLines) break;
  }
  const finalSize = Math.max(minSize, size);
  ctx.font = `900 ${finalSize}px ${FONT_DISPLAY}`;
  if (lines.length > maxLines) {
    lines = lines.slice(0, maxLines);
    const last = lines[maxLines - 1];
    let trimmed = last;
    while (trimmed.length > 1 && ctx.measureText(`${trimmed}…`).width > maxWidth) trimmed = trimmed.slice(0, -1);
    lines[maxLines - 1] = `${trimmed}…`;
  }
  return { size: finalSize, lines };
}

const imageCache = new Map<string, Promise<HTMLImageElement>>();

function loadImage(src: string): Promise<HTMLImageElement> {
  const cached = imageCache.get(src);
  if (cached) return cached;
  const promise = new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('BANNER_BACKGROUND_LOAD_FAILED'));
    img.src = src;
  });
  imageCache.set(src, promise);
  return promise;
}

async function ensureFonts() {
  if (typeof document === 'undefined' || !('fonts' in document)) return;
  try {
    await Promise.all([
      document.fonts.load(`900 104px Orbitron`),
      document.fonts.load(`700 48px Rajdhani`),
      document.fonts.load(`800 28px Inter`),
    ]);
    await document.fonts.ready;
  } catch { /* fall back to system fonts */ }
}

function coverImage(ctx: CanvasRenderingContext2D, img: HTMLImageElement, W: number, H: number, focusX: number, focusY = 0.5) {
  const scale = Math.max(W / img.width, H / img.height);
  const sw = W / scale;
  const sh = H / scale;
  const sx = Math.max(0, Math.min(img.width - sw, (img.width - sw) * focusX));
  const sy = Math.max(0, Math.min(img.height - sh, (img.height - sh) * focusY));
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, W, H);
}

function drawSparks(ctx: CanvasRenderingContext2D, W: number, H: number, rng: () => number, theme: ThemePalette, count: number, topOnly = false) {
  ctx.save();
  for (let i = 0; i < count; i += 1) {
    const x = rng() * W;
    const y = rng() * (topOnly ? H * 0.55 : H);
    const r = 1.5 + rng() * 4.5;
    const alpha = 0.18 + rng() * 0.65;
    const gold = rng() > 0.5;
    ctx.fillStyle = gold ? `rgba(255,214,120,${alpha})` : rgba(theme.accentRgb, alpha);
    ctx.shadowColor = gold ? 'rgba(255,196,84,0.9)' : rgba(theme.glowB, 0.9);
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    if (gold && r > 4.2) {
      ctx.globalAlpha = alpha;
      ctx.fillStyle = '#fff6d8';
      ctx.beginPath();
      ctx.moveTo(x, y - r * 2.6);
      ctx.lineTo(x + r * 0.45, y);
      ctx.lineTo(x, y + r * 2.6);
      ctx.lineTo(x - r * 0.45, y);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }
  ctx.restore();
}

function drawVectorTrophy(ctx: CanvasRenderingContext2D, cx: number, cy: number, scale: number, theme: ThemePalette) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);

  const halo = ctx.createRadialGradient(0, 0, 20, 0, 0, 300);
  halo.addColorStop(0, 'rgba(247,207,77,0.32)');
  halo.addColorStop(0.45, rgba(theme.glowA, 0.26));
  halo.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(-320, -320, 640, 680);

  const gold = ctx.createLinearGradient(-130, -180, 130, 200);
  gold.addColorStop(0, '#fff6cf');
  gold.addColorStop(0.22, '#ffdc6e');
  gold.addColorStop(0.52, '#f0a51a');
  gold.addColorStop(0.78, '#b56d0c');
  gold.addColorStop(1, '#693205');
  const goldLight = ctx.createLinearGradient(-130, -180, 130, -100);
  goldLight.addColorStop(0, '#fff9df');
  goldLight.addColorStop(0.55, '#ffe083');
  goldLight.addColorStop(1, '#e3a023');

  // shadow below
  const floorShadow = ctx.createRadialGradient(0, 226, 0, 0, 226, 170);
  floorShadow.addColorStop(0, 'rgba(0,0,0,0.65)');
  floorShadow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = floorShadow;
  ctx.fillRect(-200, 190, 400, 90);

  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // handles
  ctx.strokeStyle = gold;
  ctx.lineWidth = 24;
  ctx.shadowColor = 'rgba(255,196,84,0.55)';
  ctx.shadowBlur = 26;
  ctx.beginPath();
  ctx.moveTo(-112, -140);
  ctx.bezierCurveTo(-220, -146, -216, -42, -120, -18);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(112, -140);
  ctx.bezierCurveTo(220, -146, 216, -42, 120, -18);
  ctx.stroke();
  ctx.shadowBlur = 0;

  // stem and base
  fillRound(ctx, -17, 48, 34, 84, 12, gold);
  fillRound(ctx, -58, 126, 116, 34, 14, gold);
  fillRound(ctx, -92, 154, 184, 46, 18, gold);
  ctx.fillStyle = 'rgba(255,247,214,0.55)';
  fillRound(ctx, -74, 160, 148, 9, 4.5, 'rgba(255,247,214,0.55)');

  // cup body
  ctx.beginPath();
  ctx.moveTo(-124, -172);
  ctx.lineTo(124, -172);
  ctx.bezierCurveTo(122, -58, 80, 34, 0, 58);
  ctx.bezierCurveTo(-80, 34, -122, -58, -124, -172);
  ctx.closePath();
  ctx.fillStyle = gold;
  ctx.shadowColor = 'rgba(255,196,84,0.6)';
  ctx.shadowBlur = 40;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(255,244,196,0.82)';
  ctx.lineWidth = 4;
  ctx.stroke();

  // cup highlight
  ctx.beginPath();
  ctx.moveTo(-96, -158);
  ctx.bezierCurveTo(-88, -64, -58, 4, -18, 34);
  ctx.bezierCurveTo(-54, -8, -72, -76, -74, -158);
  ctx.closePath();
  ctx.fillStyle = 'rgba(255,250,230,0.35)';
  ctx.fill();

  // rim
  ctx.beginPath();
  ctx.ellipse(0, -172, 124, 19, 0, 0, Math.PI * 2);
  ctx.fillStyle = goldLight;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,246,205,0.9)';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(0, -170, 98, 11, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(92,44,4,0.55)';
  ctx.fill();

  // sparkle star
  const sx = 150;
  const sy = -212;
  ctx.fillStyle = '#fff8dd';
  ctx.shadowColor = 'rgba(255,220,120,0.95)';
  ctx.shadowBlur = 26;
  ctx.beginPath();
  ctx.moveTo(sx, sy - 30);
  ctx.quadraticCurveTo(sx + 4, sy - 4, sx + 30, sy);
  ctx.quadraticCurveTo(sx + 4, sy + 4, sx, sy + 30);
  ctx.quadraticCurveTo(sx - 4, sy + 4, sx - 30, sy);
  ctx.quadraticCurveTo(sx - 4, sy - 4, sx, sy - 30);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

function drawNeonBackdrop(ctx: CanvasRenderingContext2D, W: number, H: number, theme: ThemePalette, rng: () => number, format: BannerFormat) {
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#080414');
  bg.addColorStop(0.52, '#110622');
  bg.addColorStop(1, '#05020b');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  const glowX = W * 0.7;
  const glowY = format === 'mobile' ? H * 0.23 : H * 0.42;
  const glow = ctx.createRadialGradient(glowX, glowY, 0, glowX, glowY, W * 0.5);
  glow.addColorStop(0, rgba(theme.glowB, 0.62));
  glow.addColorStop(0.42, rgba(theme.glowA, 0.28));
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  const side = ctx.createRadialGradient(W * 0.05, H * 0.9, 0, W * 0.05, H * 0.9, W * 0.55);
  side.addColorStop(0, rgba(theme.glowA, 0.22));
  side.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = side;
  ctx.fillRect(0, 0, W, H);

  // perspective neon grid
  const horizon = format === 'mobile' ? H * 0.57 : H * 0.6;
  const vpX = W * 0.68;
  ctx.save();
  for (let i = -16; i <= 16; i += 1) {
    const t = i / 16;
    const g = ctx.createLinearGradient(0, horizon, 0, H);
    g.addColorStop(0, rgba(theme.accentRgb, 0));
    g.addColorStop(0.45, rgba(theme.accentRgb, 0.28));
    g.addColorStop(1, rgba(theme.accentRgb, 0.62));
    ctx.strokeStyle = g;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(vpX + t * W * 0.05, horizon);
    ctx.lineTo(W / 2 + t * W * 1.55, H);
    ctx.stroke();
  }
  for (let k = 1; k <= 13; k += 1) {
    const p = Math.pow(k / 13, 2.15);
    const y = horizon + (H - horizon) * p;
    ctx.strokeStyle = rgba(theme.accentRgb, 0.1 + 0.4 * p);
    ctx.lineWidth = 1.5 + p * 2;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }
  ctx.restore();

  // horizon light strip
  const strip = ctx.createLinearGradient(0, 0, W, 0);
  strip.addColorStop(0, 'rgba(0,0,0,0)');
  strip.addColorStop(0.55, rgba(theme.glowB, 0.85));
  strip.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.save();
  ctx.shadowColor = rgba(theme.glowB, 0.9);
  ctx.shadowBlur = 32;
  ctx.fillStyle = strip;
  ctx.fillRect(0, horizon - 2, W, 4);
  ctx.restore();

  // light beams
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  for (let i = 0; i < 5; i += 1) {
    const bx = W * (0.08 + rng() * 0.84);
    const beam = ctx.createLinearGradient(bx, 0, bx + W * 0.16, H);
    beam.addColorStop(0, rgba(i % 2 ? theme.glowB : theme.glowA, 0.32));
    beam.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(bx, 0);
    ctx.lineTo(bx + W * 0.07, 0);
    ctx.lineTo(bx + W * 0.3, H);
    ctx.lineTo(bx - W * 0.12, H);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // neon rings
  ctx.save();
  ctx.strokeStyle = rgba(theme.accentRgb, 0.22);
  ctx.lineWidth = 3;
  ctx.shadowColor = rgba(theme.glowB, 0.7);
  ctx.shadowBlur = 24;
  ctx.beginPath();
  ctx.ellipse(W * 0.7, H * (format === 'mobile' ? 0.25 : 0.46), W * 0.24, H * (format === 'mobile' ? 0.07 : 0.12), -0.12, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(W * 0.7, H * (format === 'mobile' ? 0.25 : 0.46), W * 0.16, H * (format === 'mobile' ? 0.045 : 0.078), 0.08, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // stylised golden trophy emblem
  const tcx = format === 'mobile' ? W * 0.68 : W * 0.76;
  const tcy = format === 'mobile' ? H * 0.235 : H * 0.43;
  drawVectorTrophy(ctx, tcx, tcy, format === 'mobile' ? 1.32 : 1.48, theme);
}

function drawBackdrop(ctx: CanvasRenderingContext2D, W: number, H: number, opts: BannerRenderOptions, theme: ThemePalette, rng: () => number, img: HTMLImageElement | null) {
  if (img) coverImage(ctx, img, W, H, opts.format === 'mobile' ? 0.96 : 0.5, 0.5);
  else drawNeonBackdrop(ctx, W, H, theme, rng, opts.format);

  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const gx = W * 0.74;
  const gy = H * (opts.format === 'mobile' ? 0.22 : 0.34);
  const g1 = ctx.createRadialGradient(gx, gy, 0, gx, gy, W * 0.52);
  g1.addColorStop(0, rgba(theme.glowB, opts.style === 'neon' ? 0.18 : 0.34));
  g1.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g1;
  ctx.fillRect(0, 0, W, H);
  const g2 = ctx.createRadialGradient(W * 0.08, H * 0.88, 0, W * 0.08, H * 0.88, W * 0.55);
  g2.addColorStop(0, rgba(theme.glowA, opts.style === 'neon' ? 0.14 : 0.28));
  g2.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g2;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();

  drawSparks(ctx, W, H, rng, theme, opts.format === 'mobile' ? 46 : 64, opts.format === 'mobile');
}

function drawBrand(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, theme: ThemePalette, badgeText: string, badgeSize: number, maxBadgeWidth: number) {
  ctx.save();
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.font = `900 ${size}px ${FONT_DISPLAY}`;
  ctx.shadowColor = 'rgba(0,0,0,0.7)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 4;
  const tracking = size * 0.07;
  ctx.fillStyle = '#ffffff';
  const wM = drawSpaced(ctx, 'MIRSA', x, y, tracking);
  ctx.fillStyle = theme.gold;
  drawSpaced(ctx, 'CASE', x + wM + size * 0.3, y, tracking);
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  const badge = badgeText.toUpperCase();
  let bSize = badgeSize;
  ctx.font = `800 ${bSize}px ${FONT_SANS}`;
  const bTracking = bSize * 0.14;
  let textW = measureSpaced(ctx, badge, bTracking);
  const padX = bSize * 0.9;
  const dotW = bSize * 1.1;
  let pillW = textW + padX * 2 + dotW;
  while (pillW > maxBadgeWidth && bSize > 12) {
    bSize -= 1;
    ctx.font = `800 ${bSize}px ${FONT_SANS}`;
    textW = measureSpaced(ctx, badge, bTracking);
    pillW = textW + padX * 2 + dotW;
  }
  const pillH = bSize * 2.35;
  const py = y + size * 1.55;
  ctx.save();
  ctx.shadowColor = rgba(theme.glowA, 0.5);
  ctx.shadowBlur = 28;
  fillRound(ctx, x, py, pillW, pillH, pillH / 2, rgba(theme.glowA, 0.2));
  ctx.restore();
  strokeRound(ctx, x, py, pillW, pillH, pillH / 2, rgba(theme.accentRgb, 0.65), 2);
  ctx.fillStyle = theme.accent;
  ctx.shadowColor = rgba(theme.glowB, 0.95);
  ctx.shadowBlur = 14;
  ctx.beginPath();
  ctx.arc(x + padX + bSize * 0.28, py + pillH / 2, bSize * 0.28, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(248,241,255,0.95)';
  ctx.textBaseline = 'middle';
  ctx.font = `800 ${bSize}px ${FONT_SANS}`;
  drawSpaced(ctx, badge, x + padX + dotW, py + pillH / 2 + 1, bSize * 0.14);
  ctx.restore();
}

function drawHeadlineBlock(ctx: CanvasRenderingContext2D, lines: string[], size: number, x: number, top: number, theme: ThemePalette, mobile: boolean, gradientWidth: number) {
  const lineHeight = size * 1.1;
  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = `900 ${size}px ${FONT_DISPLAY}`;
  const g = ctx.createLinearGradient(x, top, x + gradientWidth, top + lineHeight * Math.max(1, lines.length));
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.55, '#fbf7ff');
  g.addColorStop(1, theme.accent2);
  ctx.fillStyle = g;
  ctx.shadowColor = rgba(theme.glowB, 0.85);
  ctx.shadowBlur = mobile ? 22 : 34;
  ctx.shadowOffsetY = 4;
  lines.forEach((line, i) => ctx.fillText(line, x, top + i * lineHeight));
  ctx.restore();
  return top + lineHeight * lines.length;
}

function drawAccentBar(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, theme: ThemePalette) {
  ctx.save();
  ctx.shadowColor = rgba(theme.glowB, 0.9);
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 3;
  const g = ctx.createLinearGradient(x, y, x + w, y);
  g.addColorStop(0, theme.accent);
  g.addColorStop(0.6, theme.accent2);
  g.addColorStop(1, theme.gold);
  fillRound(ctx, x, y, w, 8, 4, g);
  ctx.restore();
}

function drawPrizeRow(ctx: CanvasRenderingContext2D, prize: AdPrize, x: number, y: number, w: number, h: number, theme: ThemePalette, currency: AdCurrency, label: string) {
  const rank = RANKS[prize.position];
  ctx.save();
  ctx.shadowColor = rgba(theme.glowA, 0.42);
  ctx.shadowBlur = 28;
  ctx.shadowOffsetY = 10;
  const bg = ctx.createLinearGradient(x, y, x + w, y);
  bg.addColorStop(0, rgba(rank.rgb, 0.26));
  bg.addColorStop(0.5, 'rgba(14,8,27,0.88)');
  bg.addColorStop(1, 'rgba(9,4,18,0.82)');
  fillRound(ctx, x, y, w, h, h / 2, bg);
  ctx.restore();

  const border = ctx.createLinearGradient(x, y, x + w, y);
  border.addColorStop(0, rgba(rank.rgb, 0.82));
  border.addColorStop(0.45, rgba(rank.rgb, 0.24));
  border.addColorStop(1, rgba(rank.rgb, 0.52));
  strokeRound(ctx, x, y, w, h, h / 2, border, 2.6);

  // left glow stroke
  ctx.save();
  ctx.fillStyle = rank.base;
  ctx.shadowColor = rank.base;
  ctx.shadowBlur = 20;
  fillRound(ctx, x + 4, y + h * 0.24, 5, h * 0.52, 2.5, rank.base);
  ctx.restore();

  // rank medallion
  const r = h * 0.3;
  const cx = x + h * 0.53;
  const cy = y + h / 2;
  ctx.save();
  ctx.shadowColor = rgba(rank.rgb, 0.9);
  ctx.shadowBlur = 24;
  const cg = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
  cg.addColorStop(0, rank.light);
  cg.addColorStop(0.55, rank.base);
  cg.addColorStop(1, rank.dark);
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = cg;
  ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `900 ${Math.round(r * 1.02)}px ${FONT_DISPLAY}`;
  ctx.fillStyle = '#160c04';
  ctx.fillText(String(prize.position), cx, cy + 1);
  ctx.restore();

  // place label
  ctx.save();
  ctx.textBaseline = 'middle';
  ctx.font = `800 ${Math.round(h * 0.27)}px ${FONT_SANS}`;
  ctx.fillStyle = 'rgba(242,235,255,0.95)';
  drawSpaced(ctx, label.toUpperCase(), x + h * 0.94, cy + 1, h * 0.032);
  ctx.restore();

  // glowing amount
  ctx.save();
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.font = `700 ${Math.round(h * 0.47)}px ${FONT_TECH}`;
  ctx.fillStyle = rank.text;
  ctx.shadowColor = rgba(rank.rgb, 0.85);
  ctx.shadowBlur = 20;
  ctx.fillText(formatPrize(prize.amount, currency), x + w - h * 0.44, cy + 2);
  ctx.restore();
}

function drawPrizeList(ctx: CanvasRenderingContext2D, prizes: AdPrize[], x: number, top: number, rowW: number, rowH: number, gap: number, theme: ThemePalette, currency: AdCurrency, labels: Record<1 | 2 | 3, string>) {
  const active = [...prizes].filter((p) => p.enabled).sort((a, b) => a.position - b.position);
  active.forEach((prize, i) => {
    drawPrizeRow(ctx, prize, x, top + i * (rowH + gap), rowW, rowH, theme, currency, labels[prize.position]);
  });
}

function drawDesktop(ctx: CanvasRenderingContext2D, W: number, H: number, opts: BannerRenderOptions, theme: ThemePalette, rng: () => number, img: HTMLImageElement | null) {
  drawBackdrop(ctx, W, H, opts, theme, rng, img);

  // darken the text side for readability
  const left = ctx.createLinearGradient(0, 0, W * 0.8, 0);
  left.addColorStop(0, 'rgba(3,1,8,0.96)');
  left.addColorStop(0.48, 'rgba(3,1,8,0.8)');
  left.addColorStop(0.82, 'rgba(3,1,8,0.26)');
  left.addColorStop(1, 'rgba(3,1,8,0)');
  ctx.fillStyle = left;
  ctx.fillRect(0, 0, W, H);
  const bottom = ctx.createLinearGradient(0, H * 0.52, 0, H);
  bottom.addColorStop(0, 'rgba(3,1,8,0)');
  bottom.addColorStop(1, 'rgba(3,1,8,0.84)');
  ctx.fillStyle = bottom;
  ctx.fillRect(0, 0, W, H);

  const marginX = 96;
  drawBrand(ctx, marginX, 94, 42, theme, opts.badgeText, 20, 620);

  const headline = opts.headline.trim().toUpperCase();
  const fit = fitHeadline(ctx, headline, 1000, 3, 104, 60);
  const linesH = fit.size * 1.1 * fit.lines.length;
  const headlineTop = 282;
  drawHeadlineBlock(ctx, fit.lines, fit.size, marginX, headlineTop, theme, false, 980);

  const barY = headlineTop + linesH + 26;
  drawAccentBar(ctx, marginX, barY, 156, theme);

  const rowW = 900;
  const rowH = 92;
  const gap = 16;
  const activeCount = opts.prizes.filter((p) => p.enabled).length;
  let rowsTop = barY + 56;
  const rowsEnd = rowsTop + activeCount * rowH + Math.max(0, activeCount - 1) * gap;
  if (rowsEnd > H - 70) rowsTop = Math.max(barY + 40, rowsTop - (rowsEnd - (H - 70)));
  drawPrizeList(ctx, opts.prizes, marginX, rowsTop, rowW, rowH, gap, theme, opts.currency, opts.placeLabels);
}

function drawMobile(ctx: CanvasRenderingContext2D, W: number, H: number, opts: BannerRenderOptions, theme: ThemePalette, rng: () => number, img: HTMLImageElement | null) {
  drawBackdrop(ctx, W, H, opts, theme, rng, img);

  // cinematic dark fade: art stays visible on top, text gets a dark base below
  const shade = ctx.createLinearGradient(0, 0, 0, H);
  shade.addColorStop(0, 'rgba(3,1,8,0.08)');
  shade.addColorStop(0.3, 'rgba(3,1,8,0.3)');
  shade.addColorStop(0.5, 'rgba(3,1,8,0.86)');
  shade.addColorStop(0.68, 'rgba(3,1,8,0.95)');
  shade.addColorStop(1, 'rgba(2,1,6,0.99)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, W, H);
  const left = ctx.createLinearGradient(0, 0, W * 0.75, 0);
  left.addColorStop(0, 'rgba(3,1,8,0.6)');
  left.addColorStop(1, 'rgba(3,1,8,0)');
  ctx.fillStyle = left;
  ctx.fillRect(0, 0, W, H);

  const marginX = 64;
  drawBrand(ctx, marginX, 94, 48, theme, opts.badgeText, 21, 800);

  const rowW = W - marginX * 2;
  const rowH = 104;
  const gap = 18;
  const activeCount = opts.prizes.filter((p) => p.enabled).length;
  const rowsH = activeCount * rowH + Math.max(0, activeCount - 1) * gap;
  const rowsTop = H - 68 - rowsH;

  const headline = opts.headline.trim().toUpperCase();
  const fit = fitHeadline(ctx, headline, rowW, 3, 86, 50);
  const linesH = fit.size * 1.1 * fit.lines.length;
  const headlineBottom = rowsTop - 72;
  const headlineTop = Math.max(248, headlineBottom - linesH);
  drawHeadlineBlock(ctx, fit.lines, fit.size, marginX, headlineTop, theme, true, rowW);

  const barY = headlineTop + linesH + 24;
  drawAccentBar(ctx, marginX, barY, 132, theme);
  drawPrizeList(ctx, opts.prizes, marginX, rowsTop, rowW, rowH, gap, theme, opts.currency, opts.placeLabels);
}

// Renders the complete campaign banner into the given canvas. Artwork comes from the bundled
// premium backgrounds (or the procedural neon scene) and all text is drawn from the live form values.
export async function renderBanner(canvas: HTMLCanvasElement, opts: BannerRenderOptions): Promise<void> {
  const { width: W, height: H } = BANNER_DIMENSIONS[opts.format];
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('CANVAS_UNAVAILABLE');
  await ensureFonts();
  let img: HTMLImageElement | null = null;
  const src = BG_SRC[opts.style];
  if (src) {
    try { img = await loadImage(src); } catch { img = null; }
  }
  const theme = THEMES[opts.theme];
  const seed = hashString(`${opts.style}|${opts.theme}|${opts.headline}|${opts.variant}`) + opts.variant * 7919;
  const rng = mulberry32(seed);
  if (opts.format === 'mobile') drawMobile(ctx, W, H, opts, theme, rng, img);
  else drawDesktop(ctx, W, H, opts, theme, rng, img);
}

export async function composeBannerBlob(opts: BannerRenderOptions): Promise<Blob> {
  const canvas = document.createElement('canvas');
  await renderBanner(canvas, opts);
  return await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('BANNER_ENCODE_FAILED'))), 'image/jpeg', 0.92);
  });
}
