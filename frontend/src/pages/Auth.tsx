import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowRight, CheckCircle2, KeyRound, MailCheck, ShieldCheck, Sparkles } from 'lucide-react';
import { useT } from '../i18n';
import { useApp } from '../store/app';
import { authApi } from '../lib/authApi';
import { useErr } from '../lib/useError';
import { ApiError } from '../lib/api';
import { Button, Field } from '../components/ui';
import { Logo, LangSelect } from '../components/Layout';
import { CaseArt } from '../components/CaseArt';

function AuthShell({ title, subtitle, children, footer }: { title: string; subtitle: string; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="app-bg relative flex min-h-screen flex-col">
      <div className="pointer-events-none absolute inset-0 grid-overlay" />
      <header className="relative z-10 flex items-center justify-between px-5 py-4 sm:px-8">
        <Logo />
        <LangSelect compact />
      </header>
      <main className="relative z-10 flex flex-1 items-center justify-center px-4 py-8">
        <div className="grid w-full max-w-5xl overflow-hidden rounded-3xl border border-white/[0.08] bg-ink-900/70 shadow-2xl backdrop-blur-xl lg:grid-cols-[1fr_1fr]">
          <div className="relative hidden flex-col justify-between overflow-hidden p-8 lg:flex" style={{ background: 'linear-gradient(160deg,#1a1405,#0b0d13 60%)' }}>
            <div className="pointer-events-none absolute -left-16 -top-20 h-72 w-72 rounded-full bg-gold-400/25 blur-[90px]" />
            <div className="relative">
              <span className="chip border-gold-400/30 bg-gold-400/10 text-gold-200"><Sparkles size={12} />{useT().t('app.tagline')}</span>
              <h2 className="mt-6 font-display text-3xl font-black leading-tight text-white">MIRSA<span className="gold-text"> CASE</span></h2>
              <p className="mt-3 max-w-xs text-sm leading-relaxed text-slate-400">{useT().t('home.heroSubtitle')}</p>
            </div>
            <CaseArt base="#1d2230" glow="#f7cf4d" uid="auth" className="relative my-4 h-56 w-full animate-float" />
            <div className="relative space-y-2.5 text-sm text-slate-300">
              {[useT().t('home.statItems'), useT().t('home.how4t'), useT().t('home.heroBadge')].map((x) => (
                <div key={x} className="flex items-center gap-2"><CheckCircle2 size={15} className="text-gold-300" />{x}</div>
              ))}
            </div>
          </div>
          <div className="p-6 sm:p-9">
            <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }}>
              <h1 className="font-display text-2xl font-extrabold text-white">{title}</h1>
              <p className="mt-1.5 text-sm text-slate-400">{subtitle}</p>
              <div className="mt-6">{children}</div>
              {footer && <div className="mt-6 border-t border-white/[0.07] pt-5 text-sm text-slate-400">{footer}</div>}
            </motion.div>
          </div>
        </div>
      </main>
    </div>
  );
}

export function LoginPage() {
  const { t } = useT();
  const errText = useErr();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const setUser = useApp((s) => s.setUser);
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await authApi.login(identifier.trim(), password);
      setUser(res.user);
      const next = params.get('next');
      // Admins go straight to the admin panel after login.
      navigate(next && next.startsWith('/') ? next : res.user.isAdmin ? '/admin' : '/dashboard', { replace: true });
    } catch (err) {
      if (err instanceof ApiError && err.code === 'ACCOUNT_SUSPENDED') {
        setError(`${t('errors.ACCOUNT_SUSPENDED')} ${err.data?.reason ? `(${err.data.reason})` : ''}`);
      } else setError(errText(err));
    } finally { setLoading(false); }
  }

  return (
    <AuthShell title={t('auth.loginTitle')} subtitle={t('auth.loginSubtitle')}
      footer={<>{t('auth.noAccount')} <Link to="/register" className="font-semibold text-gold-300 hover:underline">{t('auth.createAccount')}</Link></>}>
      <form onSubmit={submit} className="space-y-4">
        <Field label={t('auth.identifier')}>
          <input className="input" value={identifier} onChange={(e) => setIdentifier(e.target.value)} autoComplete="username" placeholder="Email yoki login" required />
        </Field>
        <Field label={t('auth.password')}>
          <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" placeholder="••••••••" required />
        </Field>
        {error && <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">{error}</p>}
        <Button type="submit" variant="gold" className="w-full" size="lg" loading={loading}>{loading ? t('auth.signingIn') : t('auth.signIn')}</Button>
        <div className="text-center"><Link to="/forgot" className="text-xs font-semibold text-slate-400 hover:text-gold-300">{t('auth.forgotPassword')}</Link></div>
        <p className="text-center text-[11px] leading-relaxed text-slate-500">{t('auth.adminHint')}</p>
      </form>
    </AuthShell>
  );
}

export function RegisterPage() {
  const { t } = useT();
  const errText = useErr();
  const navigate = useNavigate();
  const setUser = useApp((s) => s.setUser);
  const toast = useApp((s) => s.toast);
  const [form, setForm] = useState({ username: '', email: '', password: '', confirm: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [devToken, setDevToken] = useState('');

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError('');
    if (form.password !== form.confirm) { setError(t('auth.passwordsMismatch')); return; }
    setLoading(true);
    try {
      const res = await authApi.register(form.username.trim(), form.email.trim(), form.password);
      setUser(res.user);
      toast(t('notif.welcome', { credits: res.user.credits }), 'gold');
      if (res.devVerifyToken) {
        setDevToken(res.devVerifyToken);
        setTimeout(() => navigate('/dashboard', { replace: true }), 1800);
      } else {
        navigate('/dashboard', { replace: true });
      }
    } catch (err) {
      setError(errText(err));
    } finally { setLoading(false); }
  }

  if (devToken) {
    return (
      <AuthShell title={t('auth.verifyTitle')} subtitle={t('auth.verifyText')}>
        <p className="text-sm text-slate-300">{t('auth.devTokenNote')}</p>
        <Link to={`/verify?token=${devToken}`} className="mt-4 block">
          <Button variant="gold" className="w-full">{t('auth.verifyNow')}<ArrowRight size={16} /></Button>
        </Link>
        <div className="mt-3 text-center"><Link to="/dashboard" className="text-xs text-slate-400 hover:text-gold-300">{t('nav.dashboard')}</Link></div>
      </AuthShell>
    );
  }

  return (
    <AuthShell title={t('auth.registerTitle')} subtitle={t('auth.registerSubtitle')}
      footer={<>{t('auth.haveAccount')} <Link to="/login" className="font-semibold text-gold-300 hover:underline">{t('auth.signIn')}</Link></>}>
      <form onSubmit={submit} className="space-y-4">
        <Field label={t('auth.username')} hint={t('auth.usernameHint')}>
          <input className="input" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} autoComplete="username" placeholder="mirsa_player" minLength={3} maxLength={20} pattern="[A-Za-z0-9_]+" required />
        </Field>
        <Field label={t('auth.email')}>
          <input className="input" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} autoComplete="email" placeholder="you@example.com" required />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('auth.password')} hint={t('auth.passwordHint')}>
            <input className="input" type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} autoComplete="new-password" minLength={8} required />
          </Field>
          <Field label={t('auth.confirmPassword')}>
            <input className="input" type="password" value={form.confirm} onChange={(e) => setForm({ ...form, confirm: e.target.value })} autoComplete="new-password" minLength={8} required />
          </Field>
        </div>
        {error && <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">{error}</p>}
        <Button type="submit" variant="gold" className="w-full" size="lg" loading={loading}>{loading ? t('auth.creating') : t('auth.createAccount')}</Button>
      </form>
    </AuthShell>
  );
}

export function ForgotPage() {
  const { t } = useT();
  const errText = useErr();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [devToken, setDevToken] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(''); setLoading(true);
    try {
      const res = await authApi.forgotPassword(email.trim());
      setSent(true);
      if (res.devToken) setDevToken(res.devToken);
    } catch (err) { setError(errText(err)); } finally { setLoading(false); }
  }

  return (
    <AuthShell title={t('auth.forgotTitle')} subtitle={t('auth.forgotSubtitle')}
      footer={<Link to="/login" className="font-semibold text-gold-300 hover:underline">{t('auth.backToLogin')}</Link>}>
      {sent ? (
        <div className="space-y-3">
          <div className="flex items-start gap-2.5 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3.5 py-3 text-sm text-emerald-200">
            <MailCheck size={18} className="mt-0.5 shrink-0" />{t('auth.forgotSent')}
          </div>
          {devToken && (
            <div className="rounded-xl border border-gold-400/25 bg-gold-400/[0.06] p-3.5 text-sm">
              <p className="text-xs text-slate-400">{t('auth.devResetLink')}</p>
              <Link to={`/reset?token=${devToken}`} className="mt-2 block"><Button variant="gold" className="w-full" icon={<KeyRound size={16} />}>{t('auth.openResetLink')}</Button></Link>
              <p className="mt-2 break-all font-mono text-[10px] text-slate-500">{devToken}</p>
            </div>
          )}
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <Field label={t('auth.email')}>
            <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" required />
          </Field>
          {error && <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">{error}</p>}
          <Button type="submit" variant="gold" className="w-full" loading={loading}>{t('auth.sendReset')}</Button>
        </form>
      )}
    </AuthShell>
  );
}

export function ResetPage() {
  const { t } = useT();
  const errText = useErr();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const toast = useApp((s) => s.toast);
  const [token, setToken] = useState(params.get('token') || '');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError('');
    if (password !== confirm) { setError(t('auth.passwordsMismatch')); return; }
    setLoading(true);
    try {
      await authApi.resetPassword(token.trim(), password);
      toast(t('auth.resetDone'), 'success');
      navigate('/login', { replace: true });
    } catch (err) { setError(errText(err)); } finally { setLoading(false); }
  }

  return (
    <AuthShell title={t('auth.resetTitle')} subtitle={t('auth.resetSubmit')} footer={<Link to="/login" className="font-semibold text-gold-300 hover:underline">{t('auth.backToLogin')}</Link>}>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Token">
          <input className="input font-mono text-xs" value={token} onChange={(e) => setToken(e.target.value)} required />
        </Field>
        <Field label={t('auth.newPassword')} hint={t('auth.passwordHint')}>
          <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" minLength={8} required />
        </Field>
        <Field label={t('auth.confirmPassword')}>
          <input className="input" type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" minLength={8} required />
        </Field>
        {error && <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">{error}</p>}
        <Button type="submit" variant="gold" className="w-full" loading={loading}>{t('auth.resetSubmit')}</Button>
      </form>
    </AuthShell>
  );
}

export function VerifyPage() {
  const { t } = useT();
  const errText = useErr();
  const [params] = useSearchParams();
  const user = useApp((s) => s.user);
  const refreshUser = useApp((s) => s.refreshUser);
  const toast = useApp((s) => s.toast);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const token = params.get('token') || '';

  async function verify() {
    setError(''); setLoading(true);
    try {
      await authApi.verifyEmail(token);
      await refreshUser();
      toast(t('auth.verifyDone'), 'success');
      setDone(true);
    } catch (err) { setError(errText(err)); } finally { setLoading(false); }
  }

  return (
    <AuthShell title={t('auth.verifyTitle')} subtitle={t('auth.verifyText')} footer={<Link to="/dashboard" className="font-semibold text-gold-300 hover:underline">{t('nav.dashboard')}</Link>}>
      {done || user?.emailVerified ? (
        <div className="flex items-center gap-2.5 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3.5 py-3 text-sm text-emerald-200"><ShieldCheck size={18} />{t('auth.verifyDone')}</div>
      ) : !user ? (
        <p className="text-sm text-slate-300">{t('auth.loginRequired')}</p>
      ) : (
        <div className="space-y-3">
          <p className="break-all rounded-lg border border-white/10 bg-black/30 px-3 py-2 font-mono text-[11px] text-slate-400">{token || '—'}</p>
          {error && <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">{error}</p>}
          <Button variant="gold" className="w-full" loading={loading} disabled={!token} onClick={verify}>{t('auth.verifyNow')}</Button>
        </div>
      )}
    </AuthShell>
  );
}
