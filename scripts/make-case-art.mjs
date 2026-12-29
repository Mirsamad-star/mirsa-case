// Builds the 10 case pictures used by the site: frontend/public/cases/case-<n>.svg
// The look follows the case colours in backend/server/constants.js (CASE_DEFS order).
// Usage: node scripts/make-case-art.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'frontend/public/cases');
fs.mkdirSync(outDir, { recursive: true });

// slug, base colour, glow colour (identical order to CASE_DEFS)
const CASES = [
  ['starter', '#3b4252', '#7dd3fc'],
  ['bronze', '#8a4b2a', '#f59e0b'],
  ['silver', '#9aa5b1', '#e2e8f0'],
  ['gold', '#9c7a1c', '#ffd700'],
  ['elite', '#22304a', '#38bdf8'],
  ['premium', '#4c1d95', '#c084fc'],
  ['legendary', '#7f1d1d', '#f97316'],
  ['knife', '#1b1b22', '#ef4444'],
  ['glove', '#0b4a38', '#34d399'],
  ['exclusive', '#1a1a1a', '#ffd700'],
];

function hexToRgb(hex) {
  const h = hex.replace('#', '');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}
function mix(hex, target, amount) {
  const [r1, g1, b1] = hexToRgb(hex);
  const [r2, g2, b2] = target;
  const r = Math.round(r1 + (r2 - r1) * amount);
  const g = Math.round(g1 + (g2 - g1) * amount);
  const b = Math.round(b1 + (b2 - b1) * amount);
  return `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}
const light = (hex, a) => mix(hex, [255, 255, 255], a);
const dark = (hex, a) => mix(hex, [0, 0, 0], a);

function svg(slug, base, glow) {
  const b = base;
  const bHi = light(b, 0.3);
  const bLo = dark(b, 0.62);
  const bMid = dark(b, 0.2);
  const gLo = dark(glow, 0.15);
  const gHi = light(glow, 0.55);
  const id = slug;

  // Box geometry (three-quarter view).
  const F = { x1: 168, x2: 632, y1: 312, y2: 452 }; // front face
  const D = { x: 74, y: 78 }; // depth offset (to the right and up)

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 620" width="800" height="620" role="img">
  <defs>
    <linearGradient id="${id}-body" x1="0" y1="0" x2="0.85" y2="1">
      <stop offset="0" stop-color="${bHi}"/>
      <stop offset="0.28" stop-color="${b}"/>
      <stop offset="0.62" stop-color="${bMid}"/>
      <stop offset="1" stop-color="${bLo}"/>
    </linearGradient>
    <linearGradient id="${id}-top" x1="0.1" y1="0" x2="0.7" y2="1">
      <stop offset="0" stop-color="${light(b, 0.4)}"/>
      <stop offset="0.45" stop-color="${light(b, 0.1)}"/>
      <stop offset="1" stop-color="${bMid}"/>
    </linearGradient>
    <linearGradient id="${id}-side" x1="0" y1="0" x2="1" y2="0.6">
      <stop offset="0" stop-color="${dark(b, 0.35)}"/>
      <stop offset="1" stop-color="${dark(b, 0.72)}"/>
    </linearGradient>
    <linearGradient id="${id}-gold" x1="0" y1="0" x2="0.4" y2="1">
      <stop offset="0" stop-color="#fff3c4"/>
      <stop offset="0.35" stop-color="#f7cf4d"/>
      <stop offset="0.7" stop-color="#b8860b"/>
      <stop offset="1" stop-color="#8a6508"/>
    </linearGradient>
    <linearGradient id="${id}-glow" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${gHi}"/>
      <stop offset="0.55" stop-color="${glow}"/>
      <stop offset="1" stop-color="${gLo}"/>
    </linearGradient>
    <radialGradient id="${id}-aura" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0" stop-color="${glow}" stop-opacity="0.55"/>
      <stop offset="0.55" stop-color="${glow}" stop-opacity="0.16"/>
      <stop offset="1" stop-color="${glow}" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="${id}-floor" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0" stop-color="#000000" stop-opacity="0.75"/>
      <stop offset="1" stop-color="#000000" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="${id}-shine" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#ffffff" stop-opacity="0.2"/>
      <stop offset="0.4" stop-color="#ffffff" stop-opacity="0.03"/>
      <stop offset="1" stop-color="#ffffff" stop-opacity="0"/>
    </linearGradient>
    <clipPath id="${id}-frontclip">
      <rect x="${F.x1}" y="${F.y1}" width="${F.x2 - F.x1}" height="${F.y2 - F.y1}" rx="16"/>
    </clipPath>
  </defs>

  <ellipse cx="400" cy="300" rx="330" ry="250" fill="url(#${id}-aura)"/>
  <ellipse cx="400" cy="500" rx="250" ry="52" fill="url(#${id}-floor)"/>

  <!-- body -->
  <polygon points="${F.x1},${F.y1} ${F.x1 + D.x},${F.y1 - D.y} ${F.x2 + D.x},${F.y1 - D.y} ${F.x2},${F.y1}" fill="url(#${id}-top)"/>
  <polygon points="${F.x2},${F.y1} ${F.x2 + D.x},${F.y1 - D.y} ${F.x2 + D.x},${F.y2 - D.y} ${F.x2},${F.y2}" fill="url(#${id}-side)"/>
  <rect x="${F.x1}" y="${F.y1}" width="${F.x2 - F.x1}" height="${F.y2 - F.y1}" rx="16" fill="url(#${id}-body)"/>

  <!-- front detailing -->
  <g clip-path="url(#${id}-frontclip)">
    <rect x="${F.x1}" y="${F.y1}" width="${F.x2 - F.x1}" height="20" fill="#ffffff" opacity="0.08"/>
    <rect x="${F.x1}" y="${F.y1 + 126}" width="${F.x2 - F.x1}" height="7" fill="#000000" opacity="0.55"/>
    <rect x="${F.x1}" y="${F.y1 + 133}" width="${F.x2 - F.x1}" height="3" fill="url(#${id}-gold)" opacity="0.85"/>
    ${[0, 1, 2, 3, 4, 5].map((i) => {
      const x = F.x1 + 46 + i * 74;
      return `<rect x="${x}" y="${F.y1 + 26}" width="6" height="${112}" rx="3" fill="#000000" opacity="0.28"/>
      <rect x="${x + 6}" y="${F.y1 + 26}" width="2" height="${112}" fill="#ffffff" opacity="0.14"/>`;
    }).join('\n    ')}
    <path d="M${F.x1} ${F.y2 - 54} L${F.x2} ${F.y2 - 70} L${F.x2} ${F.y2} L${F.x1} ${F.y2} Z" fill="#000000" opacity="0.3"/>
    <polygon points="${F.x1},${F.y1} ${F.x1 + 300},${F.y1} ${F.x1 + 120},${F.y2} ${F.x1},${F.y2}" fill="url(#${id}-shine)"/>
  </g>
  <rect x="${F.x1}" y="${F.y1}" width="${F.x2 - F.x1}" height="${F.y2 - F.y1}" rx="16" fill="none" stroke="#000000" stroke-opacity="0.5" stroke-width="2"/>

  <!-- corner guards (thin L brackets) -->
  ${[[F.x1 + 2, F.y1 + 2, 1, 1], [F.x2 - 2, F.y1 + 2, -1, 1], [F.x1 + 2, F.y2 - 2, 1, -1], [F.x2 - 2, F.y2 - 2, -1, -1]].map(([x, y, sx, sy]) => (
    `<path d="M${x} ${y + sy * 30} L${x} ${y + sy * 8} Q${x} ${y} ${x + sx * 8} ${y} L${x + sx * 30} ${y} l0 ${sy * 8} L${x + sx * 9} ${y + sy * 8} L${x + sx * 9} ${y + sy * 30} z" fill="url(#${id}-gold)" opacity="0.95"/>`
  )).join('\n  ')}

  <!-- gold trims -->
  <polygon points="${F.x1},${F.y1} ${F.x1 + D.x},${F.y1 - D.y} ${F.x2 + D.x},${F.y1 - D.y} ${F.x2},${F.y1} ${F.x2},${F.y1 + 10} ${F.x2 + D.x},${F.y1 - D.y + 10} ${F.x1 + D.x},${F.y1 - D.y + 10} ${F.x1},${F.y1 + 10}" fill="url(#${id}-gold)" opacity="0.92"/>
  <rect x="${F.x2}" y="${F.y1}" width="${D.x}" height="10" fill="url(#${id}-gold)" opacity="0.6" transform="skewY(-46.6) translate(0 ${F.y1 * 1})" style="display:none"/>
  <rect x="${F.x1 + 12}" y="${F.y2 - 9}" width="${F.x2 - F.x1 - 24}" height="7" rx="3.5" fill="url(#${id}-gold)" opacity="0.75"/>

  <!-- handle -->
  <rect x="352" y="${F.y1 - D.y - 22}" width="96" height="26" rx="13" fill="url(#${id}-gold)"/>
  <rect x="352" y="${F.y1 - D.y - 22}" width="96" height="10" rx="5" fill="#ffffff" opacity="0.28"/>
  <rect x="318" y="${F.y1 - D.y - 4}" width="164" height="12" rx="6" fill="${dark(b, 0.5)}"/>
  <rect x="318" y="${F.y1 - D.y - 4}" width="164" height="4" rx="2" fill="#ffffff" opacity="0.16"/>

  <!-- lock plate -->
  <rect x="340" y="${F.y1 + 46}" width="120" height="86" rx="18" fill="url(#${id}-gold)"/>
  <rect x="348" y="${F.y1 + 54}" width="104" height="70" rx="14" fill="${dark(b, 0.72)}"/>
  <rect x="348" y="${F.y1 + 54}" width="104" height="70" rx="14" fill="none" stroke="url(#${id}-gold)" stroke-width="2"/>
  <g transform="translate(400 ${F.y1 + 89})">
    <circle r="34" fill="${glow}" opacity="0.28"/>
    <path d="M0 -30 L26 0 L0 30 L-26 0 Z" fill="url(#${id}-glow)"/>
    <path d="M0 -30 L26 0 L0 30 Z" fill="#ffffff" opacity="0.22"/>
    <circle r="30" fill="none" stroke="${light(glow, 0.6)}" stroke-width="1.6" opacity="0.8"/>
  </g>
  <rect x="386" y="${F.y1 + 118}" width="28" height="8" rx="4" fill="url(#${id}-gold)"/>

  <!-- top face details -->
  <polygon points="${F.x1 + 26},${F.y1 - 12} ${F.x1 + D.x + 22},${F.y1 - D.y + 10} ${F.x2 + D.x - 24},${F.y1 - D.y + 10} ${F.x2 - 26},${F.y1 - 12}" fill="none" stroke="#ffffff" stroke-width="1.5" opacity="0.14"/>
  <polygon points="${F.x1 + 6},${F.y1 - 6} ${F.x2 - 6},${F.y1 - 6} ${F.x2 + 30},${F.y1 - D.y + 26} ${F.x1 + 40},${F.y1 - D.y + 26}" fill="#ffffff" opacity="0.05"/>

  <!-- side vents -->
  <g opacity="0.5">
    <rect x="${F.x2 + 22}" y="${F.y1 - 30}" width="30" height="5" rx="2.5" fill="#000000"/>
    <rect x="${F.x2 + 22}" y="${F.y1 - 18}" width="30" height="5" rx="2.5" fill="#000000"/>
    <rect x="${F.x2 + 22}" y="${F.y1 - 6}" width="30" height="5" rx="2.5" fill="#000000"/>
  </g>

  <!-- feet -->
  <rect x="${F.x1 + 22}" y="${F.y2 - 6}" width="46" height="14" rx="7" fill="#0b0d12"/>
  <rect x="${F.x2 - 68}" y="${F.y2 - 6}" width="46" height="14" rx="7" fill="#0b0d12"/>

  <!-- glow rim -->
  <rect x="${F.x1}" y="${F.y1}" width="${F.x2 - F.x1}" height="${F.y2 - F.y1}" rx="16" fill="none" stroke="${glow}" stroke-width="2" opacity="0.4"/>
</svg>
`;
}

for (let i = 0; i < CASES.length; i++) {
  const [slug, base, glow] = CASES[i];
  fs.writeFileSync(path.join(outDir, `case-${i + 1}.svg`), svg(slug, base, glow));
}
console.log(`wrote ${CASES.length} case pictures to frontend/public/cases`);
