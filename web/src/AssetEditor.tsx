import { useEffect, useRef } from 'react';
import type { Asset } from './api';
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

export function AssetEditor({ editing, draft, setDraft, onClose, onSave, onDelete, error, saving }: {
  editing: Asset | 'new';
  draft: Record<string, string>;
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
  useEffect(() => { (editing === 'new' ? firstField : nameField).current?.focus(); }, [editing]);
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
  return <div className="modal-backdrop asset-editor-backdrop"><section className="modal sheet edit-modal" role="dialog" aria-modal="true" aria-labelledby="asset-editor-title">
    <header className="edit-header"><div><p className="eyebrow-label">{t('edit.passport')}</p><h2 id="asset-editor-title">{editing === 'new' ? t('edit.add') : t('edit.edit')}</h2></div><button className="ghost icon" type="button" onClick={onClose} aria-label={t('close')}>✕</button></header>
    <form className="asset-editor-form" onSubmit={onSave}>
      <div className="edit-body"><p className="muted edit-intro">{t('edit.intro')}</p>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="form-grid basic-fields">
          {input('id', t('f.id') + ' *', { required: true, disabled: editing !== 'new', hint: 'PC-405-012', ref: firstField })}
          {input('name', t('f.name') + ' *', { required: true, hint: 'Компьютер №12', ref: nameField })}
          {input('room', t('f.room') + ' *', { required: true, hint: '405' })}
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
