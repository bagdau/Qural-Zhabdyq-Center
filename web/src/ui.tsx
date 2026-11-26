import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { useI18n } from './i18n';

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
        maxHeight: Math.max(180, Math.min(380, up ? above : below))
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
    {open && style && createPortal(
      <ul ref={list} id={`${id}-list`} role="listbox" aria-label={label} className="pop listbox" style={style}>
        {options.map((option, index) => <li key={option.value} id={`${id}-o${index}`} role="option" aria-selected={index === selected} aria-posinset={index + 1} aria-setsize={options.length}
          className={`opt${index === active ? ' active' : ''}${index === selected ? ' chosen' : ''}`}
          onPointerDown={event => event.preventDefault()} onClick={() => choose(index)} onPointerMove={() => setActive(index)}>
          <span>{option.label}</span>{index === selected && <Tick/>}</li>)}
      </ul>, document.body)}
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

export function DatePicker({ value, onChange, label, min, max }: { value: string; onChange: (value: string) => void; label: string; min?: string; max?: string }) {
  const { t, locale } = useI18n();
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [cursor, setCursor] = useState(() => new Date());
  const style = usePopoverStyle(open, trigger, 320);
  const close = (refocus = true) => { setOpen(false); if (refocus) trigger.current?.focus(); };
  useDismiss(open, [trigger, dialog], () => setOpen(false));
  const full = new Intl.DateTimeFormat(locale, { dateStyle: 'full' });
  const short = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric' });
  const monthName = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(cursor);
  const weekdays = Array.from({ length: 7 }, (_, index) => { const d = new Date(2024, 0, 1 + index); return { short: new Intl.DateTimeFormat(locale, { weekday: 'short' }).format(d), long: new Intl.DateTimeFormat(locale, { weekday: 'long' }).format(d) }; });
  const first = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
  const offset = (first.getDay() + 6) % 7;
  const count = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0).getDate();
  const cells: (Date | null)[] = [...Array<null>(offset).fill(null), ...Array.from({ length: count }, (_, index) => new Date(cursor.getFullYear(), cursor.getMonth(), index + 1))];
  while (cells.length % 7) cells.push(null);
  const rows = Array.from({ length: cells.length / 7 }, (_, index) => cells.slice(index * 7, index * 7 + 7));
  const todayIso = toIso(new Date());
  const disabled = (d: Date) => { const key = toIso(d); return Boolean((min && key < min) || (max && key > max)); };
  const openDialog = () => { setCursor(value ? fromIso(value) : new Date()); setOpen(true); };
  useEffect(() => { if (open && style) dialog.current?.querySelector<HTMLElement>(`[data-iso="${toIso(cursor)}"]`)?.focus(); }, [open, cursor, style]);
  const pick = (d: Date) => { if (disabled(d)) return; onChange(toIso(d)); close(); };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const steps: Record<string, () => Date> = {
      ArrowLeft: () => addDays(cursor, -1), ArrowRight: () => addDays(cursor, 1), ArrowUp: () => addDays(cursor, -7), ArrowDown: () => addDays(cursor, 7),
      Home: () => addDays(cursor, -((cursor.getDay() + 6) % 7)), End: () => addDays(cursor, 6 - ((cursor.getDay() + 6) % 7)),
      PageUp: () => addMonths(cursor, event.shiftKey ? -12 : -1), PageDown: () => addMonths(cursor, event.shiftKey ? 12 : 1)
    };
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(); return; }
    const step = steps[event.key];
    if (step) { event.preventDefault(); event.stopPropagation(); setCursor(step()); }
  };
  return <div className="date-field">
    <button type="button" ref={trigger} className="date-btn" aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? `${id}-cal` : undefined}
      aria-label={`${label}: ${value ? full.format(fromIso(value)) : t('cal.none')}`} onClick={() => open ? close(false) : openDialog()}>
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>
      <span className="date-text"><small>{label}</small><b>{value ? short.format(fromIso(value)) : t('cal.pick')}</b></span>
    </button>
    {open && style && createPortal(
      <div ref={dialog} id={`${id}-cal`} role="dialog" aria-label={label} className="pop calendar" style={style} onKeyDown={event => { if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(); } }}>
        <div className="cal-head">
          <button type="button" className="cal-nav" aria-label={t('cal.prev')} onClick={() => setCursor(addMonths(cursor, -1))}><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button>
          <strong aria-live="polite" className="cal-title">{monthName}</strong>
          <button type="button" className="cal-nav" aria-label={t('cal.next')} onClick={() => setCursor(addMonths(cursor, 1))}><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></button>
        </div>
        <div role="grid" aria-label={monthName} onKeyDown={onKeyDown}>
          <div role="row" className="cal-row cal-weekdays">{weekdays.map(day => <span key={day.long} role="columnheader" aria-label={day.long}>{day.short}</span>)}</div>
          {rows.map((row, r) => <div role="row" className="cal-row" key={r}>{row.map((d, c) => d
            ? <span role="gridcell" key={c} aria-selected={value === toIso(d)}><button type="button" data-iso={toIso(d)} tabIndex={toIso(d) === toIso(cursor) ? 0 : -1}
                className={`cal-day${value === toIso(d) ? ' on' : ''}${toIso(d) === todayIso ? ' today' : ''}`} disabled={disabled(d)} aria-label={full.format(d)} aria-current={toIso(d) === todayIso ? 'date' : undefined}
                onClick={() => pick(d)}>{d.getDate()}</button></span>
            : <span role="gridcell" key={c} aria-hidden="true"/>)}</div>)}
        </div>
        <div className="cal-foot"><button type="button" className="ghost" onClick={() => { onChange(''); close(); }}>{t('clear')}</button><button type="button" className="ghost" onClick={() => pick(new Date())}>{t('cal.today')}</button></div>
      </div>, document.body)}
  </div>;
}
