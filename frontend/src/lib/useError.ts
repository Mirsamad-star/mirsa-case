import { useCallback } from 'react';
import { ApiError } from './api';
import { useT, type TKey } from '../i18n';

// Returns a function that turns any API error into a localized message.
export function useErr() {
  const { t } = useT();
  return useCallback((e: unknown): string => {
    const code = e instanceof ApiError ? e.code : 'SERVER_ERROR';
    const key = `errors.${code}` as TKey;
    const msg = t(key);
    return msg === key ? t('errors.SERVER_ERROR') : msg;
  }, [t]);
}
