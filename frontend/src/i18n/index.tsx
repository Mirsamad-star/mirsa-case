import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import uz from './uz';
import ru from './ru';
import en from './en';
import type { Dict, Lang } from './types';
import { registerTranslator } from '../lib/notifyText';

export type { Lang };
export type TKey = keyof Dict;
type TVars = Record<string, string | number>;

const dicts: Record<Lang, Dict> = { uz, ru, en };
export const LANGS: { code: Lang; label: string; short: string }[] = [
  { code: 'uz', label: "O'zbekcha", short: 'UZ' },
  { code: 'ru', label: 'Русский', short: 'RU' },
  { code: 'en', label: 'English', short: 'EN' },
];

interface I18nCtx {
  lang: Lang;
  setLang: (l: Lang) => void;
  t: (key: TKey, vars?: TVars) => string;
}

const Ctx = createContext<I18nCtx>({ lang: 'uz', setLang: () => {}, t: (k) => k });
const STORAGE_KEY = 'mirsa_lang';

function detectLang(): Lang {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === 'uz' || stored === 'ru' || stored === 'en') return stored;
  } catch { /* ignore */ }
  return 'uz';
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(detectLang);

  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    try { localStorage.setItem(STORAGE_KEY, l); } catch { /* ignore */ }
  }, []);

  const t = useCallback((key: TKey, vars?: TVars) => {
    const dict = dicts[lang] as Record<string, string>;
    let s = dict[key] ?? (uz as Record<string, string>)[key] ?? String(key);
    if (vars) {
      for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v));
    }
    return s;
  }, [lang]);

  useEffect(() => {
    document.documentElement.lang = lang;
    registerTranslator(t);
  }, [lang, t]);

  const value = useMemo(() => ({ lang, setLang, t }), [lang, setLang, t]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useT() {
  return useContext(Ctx);
}
