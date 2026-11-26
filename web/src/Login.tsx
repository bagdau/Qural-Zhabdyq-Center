import { useState, type FormEvent } from 'react';
import { api, type User } from './api';
import { langs, useI18n, type Lang } from './i18n';
import { Select } from './ui';
import { ThemeToggle } from './theme';
import './login-recovery.css';

type Step = 'login' | 'email' | 'code' | 'password';

export function Login({ onSignedIn, externalError = '' }: { onSignedIn: (user: User) => Promise<void>; externalError?: string }) {
  const { t, lang, setLang } = useI18n();
  const [step, setStep] = useState<Step>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [repeatPassword, setRepeatPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const changeStep = (next: Step) => { if (busy) return; setError(''); setNotice(''); setStep(next); };
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); if (busy) return;
    if (step === 'password' && newPassword !== repeatPassword) { setError(t('recovery.mismatch')); return; }
    setBusy(true); setError(''); setNotice('');
    try {
      if (step === 'login') {
        const session = await api<{ user: User }>('auth/login', { method: 'POST', body: JSON.stringify({ email: email.trim(), password }) });
        await onSignedIn(session.user); setPassword('');
      } else if (step === 'email') {
        await api('auth/recovery/request', { method: 'POST', body: JSON.stringify({ email: email.trim() }) });
        setStep('code'); setNotice(t('recovery.codeSent'));
      } else if (step === 'code') {
        await api('auth/recovery/verify', { method: 'POST', body: JSON.stringify({ email: email.trim(), code: code.trim() }) });
        setStep('password'); setNotice(t('recovery.codeAccepted'));
      } else {
        const result = await api<{ user?: User }>('auth/recovery/password', { method: 'POST', body: JSON.stringify({ password: newPassword }) });
        setNewPassword(''); setRepeatPassword(''); setCode(''); setPassword('');
        if (result.user) await onSignedIn(result.user);
        else { setStep('login'); setNotice(t('recovery.changed')); }
      }
    } catch (cause) { setError((cause as Error).message); }
    finally { setBusy(false); }
  };
  const title = step === 'login' ? t('login.title') : step === 'email' ? t('recovery.title') : step === 'code' ? t('recovery.codeTitle') : t('recovery.passwordTitle');
  return <main className="center login-bg login-recovery"><div className="login-lang"><ThemeToggle/><Select className="lang-select" label={t('language')} value={lang} options={langs.map(item => ({ value: item.code, label: item.name }))} onChange={next => setLang(next as Lang)}/></div><div className="login-wrap"><div className="login-brand"><span className="logo" aria-hidden="true"><svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M3 5h18v4H3zM5 9v10h14V9M10 13h4"/></svg></span><strong>Qural-Zhabdyq Center</strong><span className="chip off">{t('brand.sub')}</span></div>
      <form className="panel login recovery-card" onSubmit={submit}><div className="recovery-heading"><h1>{title}</h1>{step !== 'login' && <span className="recovery-step">{t('recovery.step', { n: step === 'email' ? 1 : step === 'code' ? 2 : 3 })}</span>}</div><p className="muted">{step === 'login' ? t('login.lead') : t(`recovery.lead.${step}`)}</p>
        {notice && <p role="status" className="message">{notice}</p>}{(error || externalError) && <p role="alert" className="error">{error || externalError}</p>}
        {(step === 'login' || step === 'email' || step === 'code') && <label>{t('login.email')}<input type="email" value={email} onChange={event => setEmail(event.target.value)} required autoComplete="username" placeholder="name@univ.edu.kz" disabled={busy} autoFocus={step === 'email'}/></label>}
        {step === 'login' && <><label>{t('login.password')}<input type="password" value={password} onChange={event => setPassword(event.target.value)} required autoComplete="current-password" disabled={busy}/></label><button className="primary wide" type="submit" disabled={busy}>{busy ? t('recovery.wait') : t('login.submit')}</button><button type="button" className="ghost recovery-link" onClick={() => changeStep('email')} disabled={busy}>{t('recovery.forgot')}</button></>}
        {step === 'email' && <button className="primary wide" type="submit" disabled={busy}>{busy ? t('recovery.wait') : t('recovery.sendCode')}</button>}
        {step === 'code' && <><label>{t('recovery.code')}<input type="text" inputMode="numeric" pattern="[0-9]{6,8}" minLength={6} maxLength={8} value={code} onChange={event => setCode(event.target.value.replace(/\D/g, '').slice(0, 8))} autoComplete="one-time-code" required disabled={busy} autoFocus/></label><button className="primary wide" type="submit" disabled={busy}>{busy ? t('recovery.wait') : t('recovery.verify')}</button><button type="button" className="ghost recovery-link" onClick={() => changeStep('email')} disabled={busy}>{t('recovery.sendAgain')}</button></>}
        {step === 'password' && <><label>{t('recovery.newPassword')}<input type="password" value={newPassword} onChange={event => setNewPassword(event.target.value)} minLength={8} maxLength={128} autoComplete="new-password" required disabled={busy} autoFocus/></label><label>{t('recovery.repeatPassword')}<input type="password" value={repeatPassword} onChange={event => setRepeatPassword(event.target.value)} minLength={8} maxLength={128} autoComplete="new-password" required disabled={busy}/></label><button className="primary wide" type="submit" disabled={busy}>{busy ? t('recovery.wait') : t('recovery.change')}</button></>}
        {step !== 'login' && <button type="button" className="ghost recovery-link" onClick={() => changeStep('login')} disabled={busy}>{t('recovery.backLogin')}</button>}
      </form><p className="login-foot">{t('login.foot')}</p></div></main>;
}
