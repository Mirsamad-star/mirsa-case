import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { BadgeCheck, Bell, Check, Gamepad2, Globe, Lock, LogOut, Palette, RefreshCw, Save, ShieldCheck, Volume2, VolumeX } from 'lucide-react';
import clsx from 'clsx';
import { useT, LANGS } from '../i18n';
import { useApp } from '../store/app';
import { authApi } from '../lib/authApi';
import { useErr } from '../lib/useError';
import { AVATARS, AVATAR_BGS, AVATAR_BG_STYLE, AVATAR_GLYPH } from '../lib/constants';
import { fmtDate } from '../lib/format';
import type { Quality } from '../types';
import { Avatar, Button, Card, Field, PageHeader, SectionTitle } from '../components/ui';

export function SettingsPage() {
  const { t, lang, setLang } = useT();
  const errText = useErr();
  const user = useApp((s) => s.user)!;
  const setUser = useApp((s) => s.setUser);
  const toast = useApp((s) => s.toast);
  const openTutorial = useApp((s) => s.openTutorial);
  const logout = useApp((s) => s.logout);
  const navigate = useNavigate();

  const [profile, setProfile] = useState({ avatar: user.avatar, avatarBg: user.avatarBg, bio: user.bio });
  const [busy, setBusy] = useState('');
  const [pw, setPw] = useState({ current: '', next: '', confirm: '' });
  const [pwError, setPwError] = useState('');
  const [verifyToken, setVerifyToken] = useState('');

  async function savePrefs(patch: Partial<{ quality: Quality; sound: boolean }>) {
    try {
      const res = await authApi.updateProfile(patch);
      setUser(res.user);
    } catch (e) { toast(errText(e), 'error'); }
  }
  async function saveProfile() {
    setBusy('profile');
    try {
      const res = await authApi.updateProfile(profile);
      setUser(res.user);
      toast(t('settings.profileSaved'), 'success');
    } catch (e) { toast(errText(e), 'error'); } finally { setBusy(''); }
  }
  async function changePassword(e: React.FormEvent) {
    e.preventDefault();
    setPwError('');
    if (pw.next !== pw.confirm) { setPwError(t('auth.passwordsMismatch')); return; }
    setBusy('pw');
    try {
      await authApi.changePassword(pw.current, pw.next);
      toast(t('settings.passwordUpdated'), 'success');
      setPw({ current: '', next: '', confirm: '' });
    } catch (err) { setPwError(errText(err)); } finally { setBusy(''); }
  }
  async function resendVerification() {
    setBusy('verify');
    try {
      const res = await authApi.resendVerification();
      if (res.devVerifyToken) {
        setVerifyToken(res.devVerifyToken);
        await authApi.verifyEmail(res.devVerifyToken).catch(() => {});
        const me = await authApi.me();
        if (me.user) setUser(me.user);
        toast(t('auth.verifyDone'), 'success');
      } else toast(t('auth.devTokenNote'), 'info');
    } catch (err) { toast(errText(err), 'error'); } finally { setBusy(''); }
  }

  return (
    <div>
      <PageHeader title={t('settings.title')} subtitle={t('settings.subtitle')} icon={<Gamepad2 size={20} />} />
      <div className="grid gap-5 lg:grid-cols-2">
        {/* Preferences */}
        <Card className="p-5 sm:p-6">
          <SectionTitle title={<span className="flex items-center gap-2"><Palette size={18} className="text-gold-300" />{t('settings.preferences')}</span>} />
          <div className="space-y-5">
            <div>
              <span className="label flex items-center gap-1.5"><Globe size={13} className="text-gold-300" />{t('settings.language')}</span>
              <div className="grid grid-cols-3 gap-2">
                {LANGS.map((l) => (
                  <button key={l.code} onClick={() => setLang(l.code)}
                    className={clsx('rounded-xl border px-3 py-2.5 text-sm font-bold transition', lang === l.code ? 'border-gold-400/60 bg-gold-400/12 text-gold-200' : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/25')}>
                    {l.label}
                  </button>
                ))}
              </div>
              <p className="mt-1.5 text-xs text-slate-500">{t('settings.languageHint')}</p>
            </div>

            <div>
              <span className="label">{t('settings.quality')}</span>
              <div className="grid grid-cols-3 gap-2">
                {(['low', 'medium', 'high'] as Quality[]).map((q) => (
                  <button key={q} onClick={() => savePrefs({ quality: q })}
                    className={clsx('rounded-xl border px-3 py-2.5 text-sm font-bold transition', user.quality === q ? 'border-gold-400/60 bg-gold-400/12 text-gold-200' : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/25')}>
                    {t(`settings.quality${q === 'low' ? 'Low' : q === 'medium' ? 'Medium' : 'High'}` as any)}
                  </button>
                ))}
              </div>
              <p className="mt-1.5 text-xs text-slate-500">{t('settings.qualityHint')}</p>
            </div>

            <div className="flex items-center justify-between rounded-xl border border-white/[0.07] bg-white/[0.02] px-3.5 py-3">
              <span className="flex items-center gap-2 text-sm font-semibold text-slate-200">{user.sound ? <Volume2 size={17} className="text-gold-300" /> : <VolumeX size={17} className="text-slate-500" />}{t('settings.sound')}</span>
              <button onClick={() => savePrefs({ sound: !user.sound })}
                className={clsx('relative h-7 w-12 rounded-full transition', user.sound ? 'bg-gold-400' : 'bg-white/15')} aria-label="toggle sound">
                <span className={clsx('absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all', user.sound ? 'left-6' : 'left-1')} />
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={openTutorial} icon={<RefreshCw size={14} />}>{t('settings.tutorial')}</Button>
              {user.isAdmin && <Link to="/admin"><Button variant="outline" size="sm" icon={<ShieldCheck size={14} />}>{t('settings.adminLink')}</Button></Link>}
            </div>
          </div>
        </Card>

        {/* Profile */}
        <Card className="p-5 sm:p-6">
          <SectionTitle title={t('settings.profile')} />
          <div className="space-y-4">
            <div className="flex items-center gap-4 rounded-xl border border-white/[0.07] bg-white/[0.02] p-3.5">
              <Avatar username={user.username} avatar={profile.avatar} avatarBg={profile.avatarBg} size={58} online />
              <div className="min-w-0">
                <div className="font-display text-base font-bold text-white">{user.username}</div>
                <div className="text-xs text-slate-400">{t('common.level')} {user.level} · {t('auth.memberSince')} {fmtDate(user.createdAt, lang)}</div>
                <div className="mt-1 line-clamp-2 text-xs text-slate-500">{profile.bio || '—'}</div>
              </div>
            </div>
            <div>
              <span className="label">{t('profile.avatar')}</span>
              <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
                {AVATARS.map((a) => (
                  <button key={a} onClick={() => setProfile({ ...profile, avatar: a })}
                    className={clsx('flex h-11 items-center justify-center rounded-xl text-xl ring-1 transition', profile.avatar === a ? 'bg-gold-400/15 ring-gold-400' : 'bg-white/[0.03] ring-white/10 hover:ring-white/30')}>
                    {AVATAR_GLYPH[a]}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <span className="label">{t('profile.avatarBg')}</span>
              <div className="flex flex-wrap gap-2">
                {AVATAR_BGS.map((bg) => (
                  <button key={bg} onClick={() => setProfile({ ...profile, avatarBg: bg })}
                    className={clsx('flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition', profile.avatarBg === bg ? 'border-gold-400 text-gold-200' : 'border-white/10 text-slate-300 hover:border-white/25')}>
                    <span className="h-5 w-5 rounded-full" style={{ background: AVATAR_BG_STYLE[bg] }} />{t(`settings.bg.${bg}` as any)}
                  </button>
                ))}
              </div>
            </div>
            <Field label={t('settings.bio')}>
              <textarea className="input" maxLength={200} placeholder={t('settings.bioPlaceholder')} value={profile.bio} onChange={(e) => setProfile({ ...profile, bio: e.target.value })} />
            </Field>
            <Button variant="gold" loading={busy === 'profile'} onClick={saveProfile} icon={<Save size={15} />}>{t('settings.saveProfile')}</Button>
          </div>
        </Card>

        {/* Security */}
        <Card className="p-5 sm:p-6">
          <SectionTitle title={<span className="flex items-center gap-2"><Lock size={18} className="text-gold-300" />{t('settings.account')}</span>} />
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.07] bg-white/[0.02] px-3.5 py-3">
              <div className="min-w-0">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">{t('settings.email')}</div>
                <div className="truncate text-sm font-semibold text-white">{user.email}</div>
              </div>
              {user.emailVerified
                ? <span className="chip border-emerald-400/30 text-emerald-300"><BadgeCheck size={13} />{t('settings.emailVerified')}</span>
                : <Button size="xs" variant="outline" loading={busy === 'verify'} onClick={resendVerification}>{t('auth.verifyNow')}</Button>}
            </div>
            {!user.emailVerified && <p className="text-[11px] leading-relaxed text-slate-500">{t('auth.devTokenNote')}</p>}
            {verifyToken && <p className="break-all rounded-lg border border-white/10 bg-black/30 px-3 py-2 font-mono text-[10px] text-slate-500">{verifyToken}</p>}
            <form onSubmit={changePassword} className="space-y-3">
              <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-400"><ShieldCheck size={13} className="text-gold-300" />{t('settings.changePassword')}</p>
              <Field label={t('settings.currentPassword')}>
                <input className="input" type="password" autoComplete="current-password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} required />
              </Field>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label={t('settings.newPassword')} hint={t('auth.passwordHint')}>
                  <input className="input" type="password" autoComplete="new-password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} minLength={8} required />
                </Field>
                <Field label={t('auth.confirmPassword')}>
                  <input className="input" type="password" autoComplete="new-password" value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} minLength={8} required />
                </Field>
              </div>
              {pwError && <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">{pwError}</p>}
              <Button type="submit" variant="outline" loading={busy === 'pw'}>{t('settings.updatePassword')}</Button>
            </form>
          </div>
        </Card>

        {/* Session */}
        <Card className="p-5 sm:p-6">
          <SectionTitle title={<span className="flex items-center gap-2"><Bell size={18} className="text-gold-300" />{t('nav.settings')}</span>} />
          <div className="space-y-3 text-sm text-slate-300">
            <div className="flex items-center justify-between rounded-xl border border-white/[0.07] bg-white/[0.02] px-3.5 py-3">
              <span>{t('auth.memberSince')}</span><b className="text-white">{fmtDate(user.createdAt, lang)}</b>
            </div>
            <div className="flex items-center justify-between rounded-xl border border-white/[0.07] bg-white/[0.02] px-3.5 py-3">
              <span>{t('common.level')}</span><b className="text-white">{user.level}</b>
            </div>
            <div className="flex items-center justify-between rounded-xl border border-white/[0.07] bg-white/[0.02] px-3.5 py-3">
              <span>{t('nav.dashboard')}</span><b className="text-white">{user.xp} XP</b>
            </div>
            <Button variant="danger" className="w-full" icon={<LogOut size={15} />} onClick={async () => { await logout(); navigate('/'); }}>{t('settings.logout')}</Button>
          </div>
        </Card>
      </div>
    </div>
  );
}

void Check;
