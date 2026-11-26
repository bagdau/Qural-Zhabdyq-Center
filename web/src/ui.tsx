import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { useI18n } from './i18n';
import { reducedMotion } from './theme';

/**
 * Элементті жабылғанда бірден жоймай, шығу анимациясын көрсетеді.
 * children — функция: жабылып жатқанда соңғы көрінісі қолданылады.
 */
export function Presence({ show, children, ms = 240 }: { show: boolean; children: () => ReactNode; ms?: number }) {
  const [mounted, setMounted] = useState(show);
  const last = useRef<ReactNode>(null);
  if (show) last.current = children();
  useEffect(() => {
    if (show) { setMounted(true); return; }
    const id = window.setTimeout(() => setMounted(false), reducedMotion() ? 0 : ms);
    return () => window.clearTimeout(id);
  }, [show, ms]);
  if (!show && !mounted) return null;
  return <div className={`presence${show ? '' : ' closing'}`}>{last.current}</div>;
}

/** Қалқымалы панельдің орны: сілтеме элементіне қатысты, экраннан шықпайды. */
export function usePopoverStyle(open: boolean, anchor: RefObject<HTMLElement | null>, minWidth = 0): CSSProperties | null {
  const [style, setStyle] = useState<CSSProperties | null>(null);
  useLayoutEffect(() => {
    if (!open) { setStyle(null); return; }
    const update = () => {
      const el = anchor.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const below = window.innerHeight - rect.bottom - 12;
      const above = rect.top - 12;
      const up = below < 260 && above > below;
      const width = Math.max(rect.width, minWidth);
      setStyle({
        position: 'fixed', zIndex: 80,
        left: Math.max(8, Math.min(rect.left, window.innerWidth - width - 8)),
        ...(up ? { bottom: window.innerHeight - rect.top + 6 } : { top: rect.bottom + 6 }),
        minWidth: width,
        maxHeight: Math.max(180, Math.min(420, up ? above : below)),
        transformOrigin: up ? 'bottom center' : 'top center'
      });
    };
    update();
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => { window.removeEventListener('resize', update); window.removeEventListener('scroll', update, true); };
  }, [open, anchor, minWidth]);
  return style;
}

export function useDismiss(open: boolean, refs: RefObject<HTMLElement | null>[], close: () => void) {
  useEffect(() => {
    if (!open) return;
    const down = (event: PointerEvent) => {
      const target = event.target as Node;
      if (refs.some(ref => ref.current?.contains(target))) return;
      close();
    };
    document.addEventListener('pointerdown', down);
    return () => document.removeEventListener('pointerdown', down);
  }, [open, refs, close]);
}

const Chevron = () => <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M7 9.5l5 5 5-5"/></svg>;
const Tick = () => <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>;
const Arrow = ({ left = false, double = false }: { left?: boolean; double?: boolean }) => <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{left ? (double ? <path d="M12 6l-6 6 6 6M19 6l-6 6 6 6"/> : <path d="M15 5l-7 7 7 7"/>) : (double ? <path d="M12 6l6 6-6 6M5 6l6 6-6 6"/> : <path d="M9 5l7 7-7 7"/>)}</svg>;

export type Option = { value: string; label: string };

/**
 * Қолжетімді таңдау тізімі (WAI-ARIA "select-only combobox" + listbox):
 * пернетақта, экран оқитын бағдарламалар, жоғары контрасты ашық панель.
 */
export function Select({ value, options, onChange, label, className = '' }: { value: string; options: Option[]; onChange: (value: string) => void; label: string; className?: string }) {
  const id = useId();
  const trigger = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const typed = useRef({ text: '', timer: 0 });
  const selected = Math.max(0, options.findIndex(option => option.value === value));
  const style = usePopoverStyle(open, trigger, 200);
  const close = () => setOpen(false);
  useDismiss(open, [trigger, list], close);
  useEffect(() => { if (open) document.getElementById(`${id}-o${active}`)?.scrollIntoView({ block: 'nearest' }); }, [open, active, id, style]);
  const show = () => { setActive(selected); setOpen(true); };
  const choose = (index: number) => { onChange(options[index].value); setOpen(false); trigger.current?.focus(); };
  const move = (next: number) => setActive(Math.max(0, Math.min(options.length - 1, next)));
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const stop = () => { event.preventDefault(); event.stopPropagation(); };
    switch (event.key) {
      case 'ArrowDown': stop(); if (open) move(active + 1); else show(); break;
      case 'ArrowUp': stop(); if (open) move(active - 1); else show(); break;
      case 'Home': if (open) { stop(); move(0); } break;
      case 'End': if (open) { stop(); move(options.length - 1); } break;
      case 'Enter': case ' ': stop(); if (open) choose(active); else show(); break;
      case 'Escape': if (open) { stop(); close(); } break;
      case 'Tab': close(); break;
      default:
        if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
          window.clearTimeout(typed.current.timer);
          typed.current.text += event.key.toLowerCase();
          typed.current.timer = window.setTimeout(() => { typed.current.text = ''; }, 700);
          const from = open ? active : selected;
          const order = [...options.keys()].map(index => (index + from + (typed.current.text.length > 1 ? 0 : 1)) % options.length);
          const hit = order.find(index => options[index].label.toLowerCase().startsWith(typed.current.text));
          if (hit !== undefined) { if (open) setActive(hit); else onChange(options[hit].value); }
        }
    }
  };
  return <div className={`select ${className}`}>
    <div ref={trigger} role="combobox" tabIndex={0} className="sel-btn" aria-label={label} aria-haspopup="listbox" aria-expanded={open} aria-controls={`${id}-list`} aria-activedescendant={open ? `${id}-o${active}` : undefined}
      onClick={() => open ? close() : show()} onKeyDown={onKeyDown}><span className="sel-value">{options[selected]?.label}</span><Chevron/></div>
    {createPortal(<Presence show={open && !!style}>{() =>
      <ul ref={list} id={`${id}-list`} role="listbox" aria-label={label} className="pop listbox" style={style ?? undefined}>
        {options.map((option, index) => <li key={option.value} id={`${id}-o${index}`} role="option" aria-selected={index === selected} aria-posinset={index + 1} aria-setsize={options.length}
          className={`opt${index === active ? ' active' : ''}${index === selected ? ' chosen' : ''}`}
          onPointerDown={event => event.preventDefault()} onClick={() => choose(index)} onPointerMove={() => setActive(index)}>
          <span>{option.label}</span>{index === selected && <Tick/>}</li>)}
      </ul>}</Presence>, document.body)}
  </div>;
}

/* ---------- Күнтізбе ---------- */
const pad = (n: number) => String(n).padStart(2, '0');
export const toIso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const fromIso = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const addMonths = (d: Date, n: number) => {
  const target = new Date(d.getFullYear(), d.getMonth() + n, 1);
  const last = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  return new Date(target.getFullYear(), target.getMonth(), Math.min(d.getDate(), last));
};
const monthIndex = (d: Date) => d.getFullYear() * 12 + d.getMonth();
type Dir = 'next' | 'prev' | 'in' | 'out';

export function DatePicker({ value, onChange, label, min, max }: { value: string; onChange: (value: string) => void; label: string; min?: string; max?: string }) {
  const { t, cal } = useI18n();
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [cursor, setCursor] = useState(() => new Date());
  const [mode, setMode] = useState<'days' | 'months'>('days');
  const [dir, setDir] = useState<Dir>('next');
  const style = usePopoverStyle(open, trigger, 320);
  const close = (refocus = true) => { setOpen(false); if (refocus) trigger.current?.focus(); };
  useDismiss(open, [trigger, dialog], () => setOpen(false));
  const full = { format: cal.full }, short = { format: cal.short }, monthOnly = { format: cal.month }, monthShort = { format: cal.monthShort };
  const monthName = cal.monthYear(cursor);
  const weekdays = Array.from({ length: 7 }, (_, index) => ({ short: cal.weekday(index, 'short'), long: cal.weekday(index, 'long') }));
  const first = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
  const offset = (first.getDay() + 6) % 7;
  const count = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0).getDate();
  const cells: (Date | null)[] = [...Array<null>(offset).fill(null), ...Array.from({ length: count }, (_, index) => new Date(cursor.getFullYear(), cursor.getMonth(), index + 1))];
  while (cells.length % 7) cells.push(null);
  const rows = Array.from({ length: cells.length / 7 }, (_, index) => cells.slice(index * 7, index * 7 + 7));
  const todayIso = toIso(new Date());
  const now = new Date();
  const disabled = (d: Date) => { const key = toIso(d); return Boolean((min && key < min) || (max && key > max)); };
  const go = (next: Date) => { setDir(monthIndex(next) >= monthIndex(cursor) ? 'next' : 'prev'); setCursor(next); };
  const switchMode = (next: 'days' | 'months') => { setDir(next === 'months' ? 'in' : 'out'); setMode(next); };
  const openDialog = () => { setCursor(value ? fromIso(value) : new Date()); setMode('days'); setDir('in'); setOpen(true); };
  useEffect(() => {
    if (!open || !style) return;
    const selector = mode === 'days' ? `[data-iso="${toIso(cursor)}"]` : `[data-month="${cursor.getFullYear()}-${cursor.getMonth()}"]`;
    dialog.current?.querySelector<HTMLElement>(selector)?.focus({ preventScroll: true });
  }, [open, cursor, style, mode]);
  const pick = (d: Date) => { if (disabled(d)) return; onChange(toIso(d)); close(); };
  const onDaysKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const steps: Record<string, () => Date> = {
      ArrowLeft: () => addDays(cursor, -1), ArrowRight: () => addDays(cursor, 1), ArrowUp: () => addDays(cursor, -7), ArrowDown: () => addDays(cursor, 7),
      Home: () => addDays(cursor, -((cursor.getDay() + 6) % 7)), End: () => addDays(cursor, 6 - ((cursor.getDay() + 6) % 7)),
      PageUp: () => addMonths(cursor, event.shiftKey ? -12 : -1), PageDown: () => addMonths(cursor, event.shiftKey ? 12 : 1)
    };
    const step = steps[event.key];
    if (step) { event.preventDefault(); event.stopPropagation(); go(step()); }
  };
  const onMonthsKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const y = cursor.getFullYear();
    const steps: Record<string, () => Date> = {
      ArrowLeft: () => addMonths(cursor, -1), ArrowRight: () => addMonths(cursor, 1), ArrowUp: () => addMonths(cursor, -3), ArrowDown: () => addMonths(cursor, 3),
      Home: () => new Date(y, 0, 1), End: () => new Date(y, 11, 1), PageUp: () => addMonths(cursor, -12), PageDown: () => addMonths(cursor, 12)
    };
    const step = steps[event.key];
    if (step) { event.preventDefault(); event.stopPropagation(); go(step()); }
  };
  const onDialogKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Escape') return;
    event.preventDefault(); event.stopPropagation();
    if (mode === 'months') switchMode('days'); else close();
  };
  const navLabel = mode === 'days' ? [t('cal.prev'), t('cal.next')] : [t('cal.prevYear'), t('cal.nextYear')];
  const shift = (sign: -1 | 1) => go(addMonths(cursor, (mode === 'days' ? 1 : 12) * sign));
  return <div className="date-field">
    <button type="button" ref={trigger} className="date-btn" aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? `${id}-cal` : undefined}
      aria-label={`${label}: ${value ? full.format(fromIso(value)) : t('cal.none')}`} onClick={() => open ? close(false) : openDialog()}>
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>
      <span className="date-text"><small>{label}</small><b>{value ? short.format(fromIso(value)) : t('cal.pick')}</b></span>
    </button>
    {createPortal(<Presence show={open && !!style}>{() =>
      <div ref={dialog} id={`${id}-cal`} role="dialog" aria-label={label} className="pop calendar" style={style ?? undefined} onKeyDown={onDialogKey}>
        <div className="cal-head">
          <button type="button" className="cal-nav" aria-label={navLabel[0]} onClick={() => shift(-1)}><Arrow left double={mode === 'months'}/></button>
          <button type="button" className="cal-title" aria-live="polite" aria-label={mode === 'days' ? `${monthName}. ${t('cal.chooseMonth')}` : `${cursor.getFullYear()}. ${t('cal.backToDays')}`} onClick={() => switchMode(mode === 'days' ? 'months' : 'days')}>
            <span key={mode === 'days' ? monthName : cursor.getFullYear()} className={`cal-title-text anim-${dir}`}>{mode === 'days' ? monthName : cursor.getFullYear()}</span>
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={mode === 'months' ? 'flip' : undefined}><path d="M7 10l5 5 5-5"/></svg>
          </button>
          <button type="button" className="cal-nav" aria-label={navLabel[1]} onClick={() => shift(1)}><Arrow double={mode === 'months'}/></button>
        </div>
        <div className="cal-body">
          {mode === 'days'
            ? <div key={`d-${cursor.getFullYear()}-${cursor.getMonth()}`} className={`cal-view anim-${dir}`} role="grid" aria-label={monthName} onKeyDown={onDaysKey}>
                <div role="row" className="cal-row cal-weekdays">{weekdays.map(day => <span key={day.long} role="columnheader" aria-label={day.long}>{day.short}</span>)}</div>
                {rows.map((row, r) => <div role="row" className="cal-row" key={r}>{row.map((d, c) => d
                  ? <span role="gridcell" key={c} aria-selected={value === toIso(d)}><button type="button" data-iso={toIso(d)} tabIndex={toIso(d) === toIso(cursor) ? 0 : -1}
                      className={`cal-day${value === toIso(d) ? ' on' : ''}${toIso(d) === todayIso ? ' today' : ''}`} disabled={disabled(d)} aria-label={full.format(d)} aria-current={toIso(d) === todayIso ? 'date' : undefined}
                      onClick={() => pick(d)}>{d.getDate()}</button></span>
                  : <span role="gridcell" key={c} aria-hidden="true"/>)}</div>)}
              </div>
            : <div key={`m-${cursor.getFullYear()}`} className={`cal-view cal-months anim-${dir}`} role="group" aria-label={String(cursor.getFullYear())} onKeyDown={onMonthsKey}>
                {Array.from({ length: 12 }, (_, month) => {
                  const date = new Date(cursor.getFullYear(), month, 1);
                  const chosen = Boolean(value) && fromIso(value).getFullYear() === date.getFullYear() && fromIso(value).getMonth() === month;
                  const here = now.getFullYear() === date.getFullYear() && now.getMonth() === month;
                  return <button type="button" key={month} data-month={`${date.getFullYear()}-${month}`} tabIndex={month === cursor.getMonth() ? 0 : -1} aria-pressed={chosen} aria-label={`${monthOnly.format(date)} ${date.getFullYear()}`}
                    className={`cal-month${chosen ? ' on' : ''}${here ? ' today' : ''}`} onClick={() => { setDir('out'); setCursor(new Date(date.getFullYear(), month, Math.min(cursor.getDate(), new Date(date.getFullYear(), month + 1, 0).getDate()))); setMode('days'); }}>{monthShort.format(date)}</button>;
                })}
              </div>}
        </div>
        <div className="cal-foot"><button type="button" className="ghost" onClick={() => { onChange(''); close(); }}>{t('clear')}</button><button type="button" className="ghost" onClick={() => pick(new Date())}>{t('cal.today')}</button></div>
      </div>}</Presence>, document.body)}
  </div>;
}
