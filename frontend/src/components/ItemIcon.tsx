import { useState } from 'react';
import type { Category, Item } from '../types';
import { RARITY_HEX } from '../lib/constants';

type ArtItem = Pick<Item, 'category' | 'color' | 'rarity'> & { id?: number; imageUrl?: string | null };

// Original procedural SVG artwork for every item category. No external images are used.
function shapes(category: Category, body: string, metal: string, accent: string) {
  const edge = { stroke: accent, strokeWidth: 1.2, opacity: 0.85 } as const;
  switch (category) {
    case 'rifle':
      return (
        <g>
          <polygon points="14,34 34,29 41,36 38,48 20,48" fill={body} />
          <rect x="38" y="27" width="66" height="13" rx="3" fill={body} />
          <rect x="74" y="25" width="26" height="16" rx="4" fill={metal} opacity="0.85" />
          <rect x="102" y="31" width="42" height="5" rx="2" fill={metal} />
          <rect x="141" y="28" width="7" height="10" rx="2" fill={body} />
          <polygon points="58,40 74,40 69,60 53,60" fill={metal} opacity="0.9" />
          <polygon points="42,40 52,40 47,57 37,57" fill={body} />
          <rect x="52" y="19" width="20" height="5" rx="1.5" fill={metal} />
          <rect x="82" y="30" width="14" height="2.5" rx="1" fill={accent} {...edge} />
          <circle cx="61" cy="21.5" r="1.6" fill={accent} />
        </g>
      );
    case 'pistol':
      return (
        <g>
          <rect x="40" y="23" width="76" height="15" rx="3.5" fill={body} />
          <rect x="114" y="26" width="10" height="9" rx="2" fill={metal} />
          <path d="M54 38 L86 38 L79 65 L52 65 Z" fill={body} />
          <path d="M62 40 Q70 52 82 40" fill="none" stroke={accent} strokeWidth="2" strokeLinecap="round" />
          <rect x="66" y="42" width="3" height="7" rx="1" fill={accent} />
          <rect x="95" y="27" width="3" height="7" rx="1" fill={metal} opacity="0.7" />
          <rect x="101" y="27" width="3" height="7" rx="1" fill={metal} opacity="0.7" />
          <rect x="107" y="27" width="3" height="7" rx="1" fill={metal} opacity="0.7" />
          <rect x="48" y="26" width="30" height="2.5" rx="1" fill={accent} {...edge} />
        </g>
      );
    case 'sniper':
      return (
        <g>
          <polygon points="12,27 44,30 44,42 32,45 26,51 12,51" fill={body} />
          <rect x="44" y="28" width="64" height="11" rx="3" fill={body} />
          <rect x="106" y="31" width="50" height="4.5" rx="2" fill={metal} />
          <rect x="86" y="25" width="22" height="15" rx="4" fill={metal} opacity="0.85" />
          <rect x="56" y="17" width="36" height="8" rx="4" fill={metal} />
          <circle cx="56" cy="21" r="5" fill={body} stroke={accent} strokeWidth="1.2" />
          <circle cx="92" cy="21" r="3.4" fill={accent} opacity="0.8" />
          <rect x="68" y="39" width="12" height="11" rx="2" fill={metal} opacity="0.9" />
          <path d="M116 36 L108 60 M116 36 L124 60" stroke={body} strokeWidth="2.4" strokeLinecap="round" />
          <rect x="58" y="25" width="5" height="5" rx="1" fill={body} />
        </g>
      );
    case 'smg':
      return (
        <g>
          <rect x="26" y="30" width="24" height="6" rx="2" fill={metal} />
          <rect x="46" y="25" width="68" height="17" rx="4.5" fill={body} />
          <rect x="112" y="29" width="24" height="7" rx="2.5" fill={metal} />
          <rect x="134" y="27" width="6" height="11" rx="2" fill={body} />
          <rect x="62" y="42" width="11" height="25" rx="2.5" fill={metal} opacity="0.92" />
          <path d="M86 42 L98 42 L94 61 L82 61 Z" fill={body} />
          <rect x="52" y="29" width="26" height="2.5" rx="1" fill={accent} {...edge} />
          <circle cx="100" cy="33" r="2" fill={accent} />
          <rect x="80" y="20" width="22" height="4" rx="1.5" fill={metal} />
        </g>
      );
    case 'shotgun':
      return (
        <g>
          <polygon points="14,25 52,28 52,42 36,46 30,54 14,54" fill={body} />
          <rect x="52" y="28" width="58" height="11" rx="3" fill={body} />
          <rect x="108" y="26" width="44" height="5" rx="2" fill={metal} />
          <rect x="108" y="33" width="44" height="5" rx="2" fill={metal} opacity="0.8" />
          <rect x="92" y="39" width="30" height="8" rx="3.5" fill={metal} opacity="0.9" />
          <rect x="70" y="30" width="12" height="2.5" rx="1" fill={accent} {...edge} />
          <path d="M60 39 Q64 46 72 41" fill="none" stroke={accent} strokeWidth="1.8" strokeLinecap="round" />
        </g>
      );
    case 'knife':
      return (
        <g>
          <path d="M42 43 L120 18 Q136 24 124 33 L64 53 Z" fill={metal} />
          <path d="M46 42 L120 21" stroke="#ffffff" strokeOpacity="0.55" strokeWidth="1.4" fill="none" />
          <path d="M64 53 L124 33" stroke={accent} strokeWidth="1.4" fill="none" opacity="0.9" />
          <rect x="36" y="37" width="7" height="20" rx="2.5" fill={accent} opacity="0.85" />
          <path d="M12 54 L36 41 L40 58 L20 66 Z" fill={body} />
          <circle cx="24" cy="55" r="2" fill={accent} />
          <circle cx="31" cy="50" r="2" fill={accent} />
        </g>
      );
    case 'glove':
      return (
        <g>
          <rect x="56" y="9" width="10" height="24" rx="5" fill={body} />
          <rect x="68" y="7" width="10" height="26" rx="5" fill={body} />
          <rect x="80" y="8" width="10" height="25" rx="5" fill={body} />
          <rect x="92" y="12" width="10" height="21" rx="5" fill={body} />
          <rect x="48" y="26" width="58" height="30" rx="14" fill={body} />
          <rect x="100" y="28" width="24" height="13" rx="6.5" fill={metal} transform="rotate(22 100 28)" />
          <rect x="54" y="50" width="46" height="14" rx="5" fill={metal} opacity="0.85" />
          <path d="M60 36 Q78 42 98 34" fill="none" stroke={accent} strokeWidth="2" strokeLinecap="round" opacity="0.9" />
          <path d="M60 45 Q78 50 98 43" fill="none" stroke={accent} strokeWidth="1.4" strokeLinecap="round" opacity="0.6" />
        </g>
      );
    case 'sticker':
      return (
        <g>
          <polygon points="80,8 106,22 106,50 80,64 54,50 54,22" fill={body} />
          <polygon points="80,14 100,25 100,47 80,58 60,47 60,25" fill="none" stroke={accent} strokeWidth="1.6" opacity="0.9" />
          <polygon points="80,21 85,32 97,33 88,41 91,53 80,47 69,53 72,41 63,33 75,32" fill={metal} />
          <circle cx="80" cy="36" r="20" fill="none" stroke="#ffffff" strokeOpacity="0.25" />
        </g>
      );
    case 'collectible':
      return (
        <g>
          <path d="M58 12 H102 V32 Q102 48 80 51 Q58 48 58 32 Z" fill={metal} />
          <path d="M58 18 Q40 18 42 32 Q45 42 60 40" fill="none" stroke={body} strokeWidth="4" strokeLinecap="round" />
          <path d="M102 18 Q120 18 118 32 Q115 42 100 40" fill="none" stroke={body} strokeWidth="4" strokeLinecap="round" />
          <rect x="75" y="51" width="10" height="9" fill={body} />
          <rect x="62" y="60" width="36" height="7" rx="2.5" fill={body} />
          <polygon points="80,22 83,29 90,30 84,35 86,42 80,38 74,42 76,35 70,30 77,29" fill={accent} opacity="0.9" />
        </g>
      );
    default:
      return (
        <g>
          <path d="M38 20 L110 14 L122 48 L50 56 Z" fill={body} />
          <circle cx="53" cy="30" r="4.5" fill="#0b0e14" stroke={metal} strokeWidth="1.6" />
          <rect x="68" y="27" width="36" height="4" rx="2" fill={accent} opacity="0.9" transform="rotate(-4 68 27)" />
          <rect x="68" y="36" width="26" height="3" rx="1.5" fill="#ffffff" opacity="0.4" transform="rotate(-4 68 36)" />
          <path d="M53 25 Q36 10 26 20 Q36 26 50 34" fill="none" stroke={metal} strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="24" cy="20" r="4" fill="none" stroke={accent} strokeWidth="2" />
        </g>
      );
  }
}

export function ItemArt({ item, className }: { item: ArtItem; className?: string }) {
  // Catalog image (admin upload or licensed https URL). If it fails to load we fall back to the original SVG art.
  const [imgFailed, setImgFailed] = useState(false);
  if (item.imageUrl && !imgFailed) {
    return (
      <img
        src={item.imageUrl}
        alt=""
        loading="eager"
        decoding="async"
        draggable={false}
        onError={() => setImgFailed(true)}
        className={`${className || ''} object-contain`}
        style={{ filter: 'drop-shadow(0 6px 12px rgba(0,0,0,0.55))' }}
      />
    );
  }
  const accent = RARITY_HEX[item.rarity] || '#ffd700';
  const uid = `art${item.id ?? 0}${item.category}`;
  const metal = `url(#${uid}-metal)`;
  return (
    <svg viewBox="0 0 160 72" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-metal`} x1="0" y1="0" x2="0.3" y2="1">
          <stop offset="0" stopColor="#f8fafc" stopOpacity="0.95" />
          <stop offset="0.45" stopColor={item.color} />
          <stop offset="1" stopColor="#0b0e14" />
        </linearGradient>
        <linearGradient id={`${uid}-body`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={item.color} />
          <stop offset="0.55" stopColor="#dbe3ee" stopOpacity="0.92" />
          <stop offset="1" stopColor="#11151d" />
        </linearGradient>
        <radialGradient id={`${uid}-glow`}>
          <stop offset="0" stopColor={item.color} stopOpacity="0.5" />
          <stop offset="1" stopColor={item.color} stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="80" cy="38" rx="68" ry="28" fill={`url(#${uid}-glow)`} />
      {shapes(item.category, `url(#${uid}-body)`, metal, accent)}
    </svg>
  );
}
