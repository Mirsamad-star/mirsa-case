import type { TKey } from '../i18n';

type T = (key: TKey, vars?: Record<string, string | number>) => string;

let translator: T | null = null;

export function registerTranslator(t: T) {
  translator = t;
}

function safeT(t: T, key: string, vars?: Record<string, string | number>) {
  const out = t(key as TKey, vars);
  return out === key ? '' : out;
}

// Turns a notification ({type, data}) into localized text using the given translator.
export function notificationText(t: T, n: { type: string; data?: Record<string, any> }): string {
  const d = n.data || {};
  if (n.type === 'achievement') {
    return t('notif.achievement', { name: safeT(t, `ach.${d.code}.name`) || d.code, xp: d.xp ?? 0 });
  }
  if (n.type === 'rare_pull') {
    return t('notif.rare_pull', {
      itemName: d.itemName || '', rarity: safeT(t, `rarity.${d.rarity}`) || d.rarity || '', value: d.value ?? 0,
    });
  }
  if (n.type === 'admin_balance') {
    const amount = (Number(d.amount) > 0 ? '+' : '') + String(d.amount ?? 0);
    return `${t('notif.admin_balance', { amount })}${d.note ? ` (${d.note})` : ''}`;
  }
  const text = safeT(t, `notif.${n.type}`, d);
  return text || safeT(t, 'notif.emptyHint');
}

// Uses the active UI translator (registered by I18nProvider). Falls back to a generic string.
export function notifText(n: { type: string; data?: Record<string, any> }): string {
  if (!translator) return '';
  return notificationText(translator, n);
}
