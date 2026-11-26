import { useSyncExternalStore } from 'react';
import { useI18n } from './i18n';

export type Theme = 'light' | 'dark';
const storageKey = 'qz-theme';
const listeners = new Set<() => void>();
const media = window.matchMedia('(prefers-color-scheme: dark)');
export const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const stored = (): Theme | null => { const value = localStorage.getItem(storageKey); return value === 'light' || value === 'dark' ? value : null; };
const current = (): Theme => (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');

function paint(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#000000' : '#f5f5f7');
  listeners.forEach(listener => listener());
}

/** Бетті салуға дейін шақырылады: сақталған таңдау немесе жүйелік тема. */
export function initTheme() {
  paint(stored() ?? (media.matches ? 'dark' : 'light'));
  media.addEventListener('change', () => { if (!stored()) paint(media.matches ? 'dark' : 'light'); });
}

type Origin = { x: number; y: number };
export function setTheme(next: Theme, origin?: Origin) {
  localStorage.setItem(storageKey, next);
  if (current() === next) return;
  const root = document.documentElement;
  const doc = document as Document & { startViewTransition?: (callback: () => void) => { ready: Promise<void>; finished: Promise<void> } };
  if (reducedMotion()) { paint(next); return; }
  if (doc.startViewTransition) {
    const x = origin?.x ?? window.innerWidth / 2;
    const y = origin?.y ?? 0;
    const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
    root.dataset.vt = 'theme';
    const transition = doc.startViewTransition(() => paint(next));
    void transition.ready.then(() => {
      root.animate({ clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
        { duration: 650, easing: 'cubic-bezier(.22,1,.36,1)', pseudoElement: '::view-transition-new(root)' });
    }).catch(() => {});
    void transition.finished.finally(() => { delete root.dataset.vt; });
  } else {
    root.classList.add('theming');
    paint(next);
    window.setTimeout(() => root.classList.remove('theming'), 450);
  }
}

const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
export const useTheme = (): Theme => useSyncExternalStore(subscribe, current);

export function ThemeToggle({ className = '' }: { className?: string }) {
  const { t } = useI18n();
  const theme = useTheme();
  const dark = theme === 'dark';
  return <button type="button" className={`theme-toggle ${className}`} aria-label={dark ? t('theme.toLight') : t('theme.toDark')} title={dark ? t('theme.toLight') : t('theme.toDark')}
    onClick={event => { const rect = event.currentTarget.getBoundingClientRect(); setTheme(dark ? 'light' : 'dark', { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }); }}>
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={`theme-icon ${dark ? 'is-dark' : 'is-light'}`}>
      <g className="sun"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/></g>
      <path className="moon" d="M20.2 14.2A8.4 8.4 0 0 1 9.8 3.8a8.4 8.4 0 1 0 10.4 10.4z"/>
    </svg>
  </button>;
}
