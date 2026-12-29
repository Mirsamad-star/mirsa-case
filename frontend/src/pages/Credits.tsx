import { Link } from 'react-router-dom';
import { useApp } from '../store/app';

export function CreditsPage() {
  const user = useApp((s) => s.user);
  return (
    <section className="mx-auto max-w-lg px-4 py-12 text-center">
      <h1 className="text-2xl font-bold text-white">Virtual balans</h1>
      {user ? (
        <p className="mt-6 text-5xl font-extrabold tabular-nums text-gold-200">{user.credits.toLocaleString()} CR</p>
      ) : (
        <p className="mt-6 text-slate-300">Balansni ko‘rish uchun <Link to="/login" className="underline">hisobga kiring</Link>.</p>
      )}
      <p className="mt-6 text-slate-300">Virtual balans bo‘yicha yordam olish uchun Telegram orqali bog‘laning.</p>
      <a href="https://t.me/mirzaliyevvvs" target="_blank" rel="noopener noreferrer"
        className="mt-6 inline-block rounded-xl bg-gold-400 px-6 py-3 font-bold text-black hover:bg-gold-300">
        Telegram orqali bog‘lanish
      </a>
      <p className="mt-6 text-sm text-slate-500">CR haqiqiy pul emas va yechib olinmaydi.</p>
    </section>
  );
}
