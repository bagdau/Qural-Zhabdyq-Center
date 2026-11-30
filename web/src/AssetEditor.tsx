import { useEffect, useRef, useState } from 'react';
import type { Asset, Locations } from './api';
import { useI18n } from './i18n';
import { Select } from './ui';

type Field = keyof Asset;
const statuses = ['Жұмыс істейді', 'Жөндеу қажет', 'Қолданыста емес'];
const componentFields: { titleKey: string; model: Field; serial: Field }[] = [
  { titleKey: 'edit.system', model: 'cpu', serial: 'systemSerial' },
  { titleKey: 'f.monitor', model: 'monitor', serial: 'monitorSerial' },
  { titleKey: 'f.keyboard', model: 'keyboard', serial: 'keyboardSerial' },
  { titleKey: 'f.mouse', model: 'mouse', serial: 'mouseSerial' }
];

type RoomMode = 'existing' | 'number' | 'place';

export function AssetEditor({ editing, draft, rooms, locations, setDraft, onClose, onSave, onDelete, error, saving }: {
  editing: Asset | 'new';
  draft: Record<string, string>;
  rooms: string[];
  locations: Locations;
  setDraft: (draft: Record<string, string>) => void;
  onClose: () => void;
  onSave: (event: React.FormEvent<HTMLFormElement>) => void;
  onDelete: () => void;
  error: string;
  saving: boolean;
}) {
  const { t, value } = useI18n();
  const firstField = useRef<HTMLInputElement>(null);
  const nameField = useRef<HTMLInputElement>(null);
  const roomField = useRef<HTMLInputElement>(null);
  const hasLocations = locations.buildings.length > 0;
  const currentRoom = locations.rooms.find(room => room.id === draft.roomId);
  const [buildingId, setBuildingId] = useState(currentRoom?.buildingId || locations.buildings[0]?.id || '');
  const [floorFilter, setFloorFilter] = useState(currentRoom ? currentRoom.floorId || 'none' : 'all');
  const [localError, setLocalError] = useState('');
  useEffect(() => {
    const room = locations.rooms.find(item => item.id === draft.roomId);
    setBuildingId(room?.buildingId || locations.buildings[0]?.id || '');
    setFloorFilter(room ? room.floorId || 'none' : 'all');
    setLocalError('');
  }, [editing]);
  const buildingFloors = locations.floors.filter(floor => floor.buildingId === buildingId).sort((a, b) => a.level - b.level);
  const floorName = (floor: { level: number; title: string }) => floor.title ? `${t('floor.label', { n: floor.level })} · ${floor.title}` : t('floor.label', { n: floor.level });
  const roomChoices = locations.rooms.filter(room => room.buildingId === buildingId && (floorFilter === 'all' || (floorFilter === 'none' ? !room.floorId : room.floorId === floorFilter)));
  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    if (hasLocations && !draft.roomId) { event.preventDefault(); setLocalError(t('edit.roomRequired')); return; }
    setLocalError(''); onSave(event);
  };
  const [roomMode, setRoomMode] = useState<RoomMode>(editing !== 'new' && !rooms.includes(editing.room) ? 'place' : 'existing');
  useEffect(() => { (editing === 'new' ? firstField : nameField).current?.focus(); }, [editing]);
  useEffect(() => { setRoomMode(editing !== 'new' && !rooms.includes(editing.room) ? 'place' : 'existing'); }, [editing, rooms]);
  useEffect(() => { if (roomMode !== 'existing') roomField.current?.focus(); }, [roomMode]);
  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === 'Escape' && !saving) onClose(); };
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [onClose, saving]);
  const update = (field: Field, value: string) => setDraft({ ...draft, [field]: value });
  const input = (field: Field, label: string, options: { required?: boolean; hint?: string; disabled?: boolean; ref?: typeof firstField } = {}) =>
    <label key={field}>{label}<input ref={options.ref} value={draft[field] || ''} onChange={event => update(field, field === 'id' ? event.target.value.toUpperCase() : event.target.value)}
      required={options.required} disabled={options.disabled} placeholder={options.hint} autoComplete="off" /></label>;
  const filled = componentFields.flatMap(item => [item.model, item.serial]).filter(field => draft[field]?.trim()).length;
  const roomOptions = [
    { value: '', label: t('edit.roomChoose') },
    ...rooms.map(room => ({ value: room, label: room })),
    { value: '__new_number__', label: t('edit.roomNewNumber') },
    { value: '__new_place__', label: t('edit.roomNewPlace') }
  ];
  const selectedRoom = roomMode === 'number' ? '__new_number__' : roomMode === 'place' ? '__new_place__' : draft.room || '';
  const chooseRoom = (next: string) => {
    if (next === '__new_number__' || next === '__new_place__') {
      setRoomMode(next === '__new_number__' ? 'number' : 'place');
      update('room', '');
    } else {
      setRoomMode('existing');
      update('room', next);
    }
  };
  return <div className="modal-backdrop asset-editor-backdrop"><section className="modal sheet edit-modal" role="dialog" aria-modal="true" aria-labelledby="asset-editor-title">
    <header className="edit-header"><div><p className="eyebrow-label">{t('edit.passport')}</p><h2 id="asset-editor-title">{editing === 'new' ? t('edit.add') : t('edit.edit')}</h2></div><button className="ghost icon" type="button" onClick={onClose} aria-label={t('close')}>✕</button></header>
    <form className="asset-editor-form" onSubmit={submit}>
      <div className="edit-body"><p className="muted edit-intro">{t('edit.intro')}</p>
        {(error || localError) && <p className="error" role="alert">{localError || t(error)}</p>}
        <div className="form-grid basic-fields">
          {input('id', t('f.id') + ' *', { required: true, disabled: editing !== 'new', hint: 'PC-405-012', ref: firstField })}
          {input('name', t('f.name') + ' *', { required: true, hint: t('edit.nameHint'), ref: nameField })}
          {hasLocations ? <>
            <div className="field"><span>{t('f.building')} *</span><Select label={t('f.building')} value={buildingId}
              options={locations.buildings.map(item => ({ value: item.id, label: item.name }))}
              onChange={next => { setBuildingId(next); setFloorFilter('all'); setDraft({ ...draft, roomId: '' }); }}/></div>
            <div className="field"><span>{t('loc.roomFloor')}</span><Select label={t('loc.roomFloor')} value={floorFilter}
              options={[{ value: 'all', label: t('edit.floorAny') }, ...buildingFloors.map(floor => ({ value: floor.id, label: floorName(floor) })), { value: 'none', label: t('loc.noFloorGroup') }]}
              onChange={next => { setFloorFilter(next); const keep = locations.rooms.find(room => room.id === draft.roomId); if (keep && next !== 'all' && (next === 'none' ? keep.floorId : keep.floorId !== next)) setDraft({ ...draft, roomId: '' }); }}/></div>
            <div className="field"><span>{t('f.room')} *</span><Select label={t('f.room')} value={draft.roomId || ''}
              options={[{ value: '', label: t('edit.roomPick') }, ...roomChoices.map(room => ({ value: room.id, label: room.title ? `${room.number} · ${room.title}` : room.number }))]}
              onChange={next => { setLocalError(''); update('roomId' as Field, next); }}/></div>
            <p className="muted loc-hint">{t('edit.manageLocations')}</p>
          </> : (
          <div className="field room-field"><label htmlFor="asset-room">{t('f.room')} *</label><select id="asset-room" value={selectedRoom} onChange={event => chooseRoom(event.target.value)} required>{roomOptions.map(option => <option key={option.value} value={option.value} disabled={!option.value}>{option.label}</option>)}</select>
              {roomMode !== 'existing' && <label className="room-new-field">{t(roomMode === 'number' ? 'edit.roomNumber' : 'edit.roomPlace')}<input ref={roomField} value={draft.room || ''} onChange={event => update('room', roomMode === 'number' ? event.target.value.replace(/[^0-9]/g, '') : event.target.value)} inputMode={roomMode === 'number' ? 'numeric' : 'text'} pattern={roomMode === 'number' ? '[0-9]+' : undefined} maxLength={30} required autoComplete="off" placeholder={t(roomMode === 'number' ? 'edit.roomNumberHint' : 'edit.roomPlaceHint')}/></label>}
            </div>
          )}
          <div className="field"><span>{t('f.status')}</span><Select label={t('f.status')} value={draft.status || statuses[0]} options={statuses.map(item => ({value: item, label: value(item)}))} onChange={next => update('status', next)}/></div>
        </div>
        <details className="edit-section"><summary>{t('edit.more')}</summary><div className="form-grid">
          {input('building', t('f.building'))}
          {input('inventoryNo', t('f.inventoryNo'), { hint: 'INV-405-012' })}
          <label className="full-field">{t('f.notes')}<textarea value={draft.notes || ''} onChange={event => update('notes', event.target.value)} maxLength={500} rows={3} /></label>
        </div></details>
        <details className="edit-section"><summary>{t('edit.parts')} <span className="muted">{filled ? t('edit.filled', { n: filled }) : t('edit.optional')}</span></summary>
          <div className="component-list">{componentFields.map(item => <fieldset className="component-row" key={item.titleKey}><legend>{t(item.titleKey)}</legend><div className="form-grid">
            {input(item.model, item.model === 'cpu' ? t('f.cpu') : t('edit.model'))}
            {input(item.serial, t('edit.serial'))}
          </div></fieldset>)}</div>
        </details>
      </div>
      <footer className="edit-footer">{editing !== 'new' && <button type="button" className="danger" onClick={onDelete} disabled={saving}>{t('delete')}</button>}<div className="actions"><button type="button" className="secondary" onClick={onClose} disabled={saving}>{t('edit.cancel')}</button><button type="submit" className="primary" disabled={saving}>{saving ? t('edit.saving') : t('save')}</button></div></footer>
    </form>
  </section></div>;
}
