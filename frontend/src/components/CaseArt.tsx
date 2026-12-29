import { useEffect, useState } from 'react';
import fallbackImages from '../lib/caseImages.json';
import { RARITY_HEX } from '../lib/constants';
import type { Rarity } from '../types';

// Real case pictures ship with the site (frontend/public/cases/case-<n>.webp). An admin
// upload (data/uploads/case-<id>.jpg) wins over it. The SVG and remote fallbacks keep a
// card filled even when a file is missing.
const CASE_ART_COUNT = 10;

export function CaseArt({ className, uid = 'c' }: { base: string; glow: string; className?: string; uid?: string }) {
  const id = Number(uid.split('-')[1]) || 1;
  const [step, setStep] = useState(0);
  useEffect(() => { setStep(0); }, [id]);

  const artId = ((id - 1) % CASE_ART_COUNT) + 1;
  const sources = [
    `/uploads/case-${id}.jpg`,
    `/cases/case-${artId}.webp`,
    `/cases/case-${artId}.svg`,
    fallbackImages[(id - 1) % fallbackImages.length],
  ];
  const src = sources[Math.min(step, sources.length - 1)];

  return (
    <img
      src={src}
      alt=""
      draggable={false}
      loading="eager"
      decoding="async"
      onError={() => setStep((s) => (s < sources.length - 1 ? s + 1 : s))}
      className={`${className || ''} object-contain drop-shadow-2xl`}
    />
  );
}

export function rarityHex(r: Rarity | string): string {
  return RARITY_HEX[r as Rarity] || '#888';
}
