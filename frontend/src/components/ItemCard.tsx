import type { ReactNode } from 'react';
import clsx from 'clsx';
import { Star } from 'lucide-react';
import type { Item } from '../types';
import { RARITY_HEX } from '../lib/constants';
import { useT } from '../i18n';
import { conditionKey, num } from '../lib/format';
import { ItemArt } from './ItemIcon';

export function splitName(name: string): [string, string] {
  const idx = name.indexOf('|');
  if (idx === -1) return [name, ''];
  return [name.slice(0, idx).trim(), name.slice(idx + 1).trim()];
}

// Item card used in inventory, market, bot, trade pickers and item pools.
export function ItemCard({ item, onClick, footer, topLeft, topRight, selected, className, dimmed, compact }: {
  item: Item;
  onClick?: () => void;
  footer?: ReactNode;
  topLeft?: ReactNode;
  topRight?: ReactNode;
  selected?: boolean;
  className?: string;
  dimmed?: boolean;
  compact?: boolean;
}) {
  const { t } = useT();
  const color = RARITY_HEX[item.rarity] || '#888';
  const [weapon, skin] = splitName(item.name);
  const Tag: any = onClick ? 'button' : 'div';
  return (
    <Tag
      onClick={onClick}
      type={onClick ? 'button' : undefined}
      className={clsx(
        'group relative flex w-full flex-col overflow-hidden rounded-2xl border text-left transition-all duration-200',
        onClick && 'cursor-pointer hover:-translate-y-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-gold-400/60',
        selected && 'ring-2 ring-gold-400',
        dimmed && 'opacity-50',
        className,
      )}
      style={{
        borderColor: selected ? '#f7cf4d' : `${color}38`,
        background: `linear-gradient(180deg, ${color}1c 0%, rgba(11,13,19,0.94) 52%, rgba(8,10,14,0.98) 100%)`,
        boxShadow: `inset 0 1px 0 rgba(255,255,255,0.05), 0 14px 34px -22px ${color}`,
      }}
    >
      <div className="relative flex items-center justify-center px-3 pb-1 pt-4" style={{ minHeight: compact ? 76 : 104 }}>
        <div className="pointer-events-none absolute inset-x-6 top-4 h-16 rounded-full opacity-40 blur-2xl transition-opacity group-hover:opacity-70" style={{ background: item.color }} />
        <ItemArt item={item} className={clsx('relative w-full drop-shadow-[0_10px_18px_rgba(0,0,0,0.55)] transition-transform duration-300 group-hover:scale-[1.06]', compact ? 'max-h-[70px]' : 'max-h-[96px]')} />
        {topLeft && <div className="absolute left-2 top-2 z-10">{topLeft}</div>}
        {topRight && <div className="absolute right-2 top-2 z-10">{topRight}</div>}
      </div>
      <div className="px-3 pb-3 pt-1">
        <div className="truncate text-[11px] font-medium uppercase tracking-wider text-slate-400">{weapon}</div>
        <div className="truncate font-tech text-[15px] font-bold leading-tight" style={{ color: item.color }} title={item.name}>{skin || weapon}</div>
        <div className="mt-1.5 flex items-center justify-between gap-2">
          <span className="truncate text-[11px] font-semibold" style={{ color }}>{t(`rarity.${item.rarity}` as any)}</span>
          <span className="shrink-0 font-tech text-xs font-bold text-slate-200">{num(item.baseValue)} <span className="text-[9px] text-slate-500">CR</span></span>
        </div>
        <div className="mt-1 truncate text-[10px] text-slate-500">{t(`condition.${conditionKey(item.quality)}` as any)}</div>
        {footer && <div className="mt-2.5">{footer}</div>}
      </div>
      <div className="rarity-bar" style={{ background: `linear-gradient(90deg, transparent, ${color}, transparent)` }} />
    </Tag>
  );
}

export function FavStar({ active, onClick }: { active: boolean; onClick?: (e: React.MouseEvent) => void }) {
  return (
    <button
      type="button"
      onClick={(e) => { e.stopPropagation(); onClick?.(e); }}
      className={clsx('rounded-lg border p-1.5 backdrop-blur transition', active ? 'border-gold-400/60 bg-gold-400/20 text-gold-300' : 'border-white/10 bg-black/40 text-slate-400 hover:text-gold-300')}
      aria-label="favorite"
    >
      <Star size={13} fill={active ? 'currentColor' : 'none'} />
    </button>
  );
}
