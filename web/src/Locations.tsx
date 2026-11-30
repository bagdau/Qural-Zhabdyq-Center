import { useEffect, useRef, useState } from 'react';
import { api, type Building, type Floor, type Locations, type Room } from './api';
import { useI18n } from './i18n';
import { Presence, Select } from './ui';
import './locations.css';

type Kind = 'buildings' | 'floors' | 'rooms';
type Values = { name: string; address: string; level: string; title: string; number: string; floorId: string };
type Form = { kind: Kind; id: string | null; buildingId: string; values: Values };
const blank: Values = { name: '', address: '', level: '', title: '', number: '', floorId: '' };
const glyphs: Record<string, string> = {
  plus: 'M12 5v14|M5 12h14', edit: 'M14 5l5 5|M4 20l5-1L21 7l-4-4L5 15z', trash: 'M4 7h16|M10 11v6|M14 11v6|M6 7l1 13h10l1-13|M9 7V4h6v3',
  building: 'M4 21V4h11v17|M15 9h5v12|M2 21h20|M8 8h3|M8 12h3|M8 16h3', close: 'M6 6l12 12|M18 6L6 18'
};
const Glyph = ({ name, size = 18 }: { name: string; size?: number }) =>
  <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{glyphs[name].split('|').map(d => <path key={d} d={d}/>)}</svg>;
const byLevel = (a: Floor, b: Floor) => a.level - b.level;

export function LocationsPage({ locations, onChanged }: { locations: Locations; onChanged: () => Promise<void> }) {
  const { t } = useI18n();
  const [form, setForm] = useState<Form | null>(null);
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ text: string; error: boolean } | null>(null);
  const firstField = useRef<HTMLInputElement>(null);
  const floorTitle = (floor: Floor) => floor.title ? `${t('floor.label', { n: floor.level })} · ${floor.title}` : t('floor.label', { n: floor.level });
  const roomTitle = (room: Room) => room.title ? `${room.number} · ${room.title}` : room.number;
  useEffect(() => {
    if (!form) return;
    firstField.current?.focus();
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape' && !busy) setForm(null); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [form?.kind, form?.id, busy]);
  const openForm = (kind: Kind, buildingId: string, existing?: Building | Floor | Room, presetFloor = '') => {
    setFormError('');
    const values: Values = { ...blank };
    if (existing && kind === 'buildings') { const item = existing as Building; values.name = item.name; values.address = item.address; }
    if (existing && kind === 'floors') { const item = existing as Floor; values.level = String(item.level); values.title = item.title; }
    if (existing && kind === 'rooms') { const item = existing as Room; values.number = item.number; values.title = item.title; values.floorId = item.floorId || ''; }
    if (!existing && kind === 'rooms') values.floorId = presetFloor;
    setForm({ kind, id: existing?.id ?? null, buildingId, values });
  };
  const setValue = (key: keyof Values, value: string) => form && setForm({ ...form, values: { ...form.values, [key]: value } });
  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!form || busy) return;
    const v = form.values;
    const body = form.kind === 'buildings' ? { name: v.name, address: v.address }
      : form.kind === 'floors' ? { level: Number(v.level), title: v.title }
      : { number: v.number, title: v.title, floorId: v.floorId || null };
    setBusy(true); setFormError('');
    try {
      if (form.id) await api(`locations/${form.kind}/${form.id}`, { method: 'PATCH', body: JSON.stringify(body) });
      else await api(`locations/${form.kind}`, { method: 'POST', body: JSON.stringify(form.kind === 'buildings' ? body : { ...body, buildingId: form.buildingId }) });
      await onChanged();
      setForm(null); setNotice({ text: t('loc.saved'), error: false });
    } catch (error) { setFormError((error as Error).message); }
    finally { setBusy(false); }
  };
  const remove = async (kind: Kind, id: string, label: string) => {
    if (!confirm(t('loc.confirmDelete', { name: label }))) return;
    try { await api(`locations/${kind}/${id}`, { method: 'DELETE' }); await onChanged(); setNotice({ text: t('loc.deleted'), error: false }); }
    catch (error) { setNotice({ text: (error as Error).message, error: true }); }
  };
  const actions = (kind: Kind, item: Building | Floor | Room, buildingId: string, label: string) =>
    <span className="loc-actions">
      <button type="button" className="ghost icon" onClick={() => openForm(kind, buildingId, item)} aria-label={`${t('passport.edit')}: ${label}`} title={t('passport.edit')}><Glyph name="edit"/></button>
      <button type="button" className="ghost icon loc-delete" onClick={() => void remove(kind, item.id, label)} aria-label={`${t('delete')}: ${label}`} title={t('delete')}><Glyph name="trash"/></button>
    </span>;
  const titles: Record<Kind, [string, string]> = { buildings: ['loc.addBuilding', 'loc.editBuilding'], floors: ['loc.addFloor', 'loc.editFloor'], rooms: ['loc.addRoom', 'loc.editRoom'] };
  const formFloors = form ? locations.floors.filter(floor => floor.buildingId === form.buildingId).sort(byLevel) : [];
  return <section className="page locations-page">
    <div className="heading"><div><span className="eyebrow dark">{t('loc.eyebrow')}</span><h1>{t('loc.title')}</h1><p className="muted">{t('loc.lead')}</p></div>
      <button type="button" className="primary" onClick={() => openForm('buildings', '')}><Glyph name="plus"/>{t('loc.addBuilding')}</button></div>
    {notice && <p role={notice.error ? 'alert' : 'status'} className={notice.error ? 'error' : 'message'}><span>{notice.text}</span></p>}
    {!locations.buildings.length && <div className="empty panel"><Glyph name="building" size={28}/><p>{t('loc.noBuildings')}</p></div>}
    <div className="loc-list">{locations.buildings.map(building => {
      const floors = locations.floors.filter(floor => floor.buildingId === building.id).sort(byLevel);
      const rooms = locations.rooms.filter(room => room.buildingId === building.id);
      const groups: { id: string; title: string; rooms: Room[] }[] = [
        ...floors.map(floor => ({ id: floor.id, title: floorTitle(floor), rooms: rooms.filter(room => room.floorId === floor.id) })),
        { id: '', title: t('loc.noFloorGroup'), rooms: rooms.filter(room => !room.floorId) }
      ].filter(group => group.id || group.rooms.length);
      return <article className="panel loc-building" key={building.id} aria-labelledby={`b-${building.id}`}>
        <header className="loc-head"><span className="loc-icon"><Glyph name="building" size={22}/></span>
          <div className="loc-title"><h2 id={`b-${building.id}`}>{building.name}</h2><p className="muted">{building.address || '—'}</p>
            <p className="loc-stats"><span className="chip off">{t('loc.stats', { f: building.floors, r: building.rooms, a: building.assets })}</span></p></div>
          {actions('buildings', building, building.id, building.name)}</header>
        <div className="loc-cols">
          <section aria-label={t('loc.floors')}><div className="loc-sub"><h3>{t('loc.floors')}</h3><button type="button" className="secondary small" onClick={() => openForm('floors', building.id)}><Glyph name="plus" size={16}/>{t('loc.addFloor')}</button></div>
            {floors.length ? <ul className="loc-rows">{floors.map(floor => <li key={floor.id}><span className="loc-row-main"><strong>{floorTitle(floor)}</strong><small>{t('loc.floorRooms', { n: floor.rooms })}</small></span>{actions('floors', floor, building.id, floorTitle(floor))}</li>)}</ul> : <p className="muted loc-empty">{t('loc.noFloors')}</p>}
          </section>
          <section aria-label={t('loc.rooms')}><div className="loc-sub"><h3>{t('loc.rooms')}</h3><button type="button" className="secondary small" onClick={() => openForm('rooms', building.id)}><Glyph name="plus" size={16}/>{t('loc.addRoom')}</button></div>
            {rooms.length ? groups.map(group => <div className="loc-group" key={group.id || 'none'}><h4>{group.title}</h4>
              {group.rooms.length ? <ul className="loc-rows">{group.rooms.map(room => <li key={room.id}><span className="loc-row-main"><strong>{roomTitle(room)}</strong><small>{t('loc.roomAssets', { n: room.assets })}</small></span>{actions('rooms', room, building.id, roomTitle(room))}</li>)}</ul>
                : <p className="muted loc-empty">{t('loc.noRooms')}</p>}</div>) : <p className="muted loc-empty">{t('loc.noRooms')}</p>}
          </section>
        </div>
      </article>;
    })}</div>
    <Presence show={!!form}>{() => form && <div className="modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget && !busy) setForm(null); }}>
      <section className="modal sheet loc-modal" role="dialog" aria-modal="true" aria-labelledby="loc-form-title"><div className="drawer-handle"><span/></div>
        <div className="heading sheet-head"><h2 id="loc-form-title">{t(titles[form.kind][form.id ? 1 : 0])}</h2><button type="button" className="ghost icon" onClick={() => setForm(null)} aria-label={t('close')} disabled={busy}><Glyph name="close" size={20}/></button></div>
        <form className="loc-form" onSubmit={submit}>
          {formError && <p className="error" role="alert"><span>{formError}</span></p>}
          {form.kind === 'buildings' && <>
            <label>{t('loc.buildingName')} *<input ref={firstField} value={form.values.name} onChange={event => setValue('name', event.target.value)} required maxLength={80} autoComplete="off"/></label>
            <label>{t('loc.address')}<input value={form.values.address} onChange={event => setValue('address', event.target.value)} maxLength={200} autoComplete="off"/></label></>}
          {form.kind === 'floors' && <>
            <label>{t('loc.level')} *<input ref={firstField} type="number" inputMode="numeric" min={-5} max={100} step={1} value={form.values.level} onChange={event => setValue('level', event.target.value)} required placeholder={t('loc.levelHint')}/></label>
            <label>{t('loc.floorTitle')}<input value={form.values.title} onChange={event => setValue('title', event.target.value)} maxLength={60} autoComplete="off"/></label></>}
          {form.kind === 'rooms' && <>
            <label>{t('loc.roomNumber')} *<input ref={firstField} value={form.values.number} onChange={event => setValue('number', event.target.value)} required maxLength={30} autoComplete="off" placeholder="405"/></label>
            <label>{t('loc.roomTitle')}<input value={form.values.title} onChange={event => setValue('title', event.target.value)} maxLength={80} autoComplete="off"/></label>
            <div className="field"><span>{t('loc.roomFloor')}</span><Select label={t('loc.roomFloor')} value={form.values.floorId}
              options={[{ value: '', label: t('loc.noFloorGroup') }, ...formFloors.map(floor => ({ value: floor.id, label: floorTitle(floor) }))]} onChange={next => setValue('floorId', next)}/></div></>}
          <div className="actions two"><button type="button" className="secondary" onClick={() => setForm(null)} disabled={busy}>{t('edit.cancel')}</button><button type="submit" className="primary" disabled={busy}>{t('save')}</button></div>
        </form>
      </section></div>}</Presence>
  </section>;
}
