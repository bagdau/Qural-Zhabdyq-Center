import type { Asset, Check } from './api';
import { useI18n } from './i18n';
import './print.css';

export type PrintTarget = 'assets' | 'journal' | 'qr';

export function PrintSheet({ target, assets, checks, asset, qrSrc, lastChecks }: {
  target: PrintTarget;
  assets: Asset[];
  checks: Check[];
  asset: Asset | null;
  qrSrc: string;
  lastChecks: Map<string, string>;
}) {
  const { t, value, date, locale } = useI18n();
  const names = new Map(assets.map(item => [item.id, item.name]));
  return <div className="print-sheet" aria-hidden="true">
    <header className="print-header"><strong>Qural-Zhabdyq Center</strong><span>{new Intl.DateTimeFormat(locale, { dateStyle:'medium' }).format(new Date())}</span></header>
    {target === 'assets' && <><h1>{t('print.assetsTitle')}</h1><p>{t('print.count', { n: assets.length })}</p>
      <table><thead><tr><th>{t('f.id')}</th><th>{t('f.name')}</th><th>{t('f.room')}</th><th>{t('f.building')}</th><th>{t('f.status')}</th><th>{t('admin.colLast')}</th></tr></thead>
      <tbody>{assets.map(item => <tr key={item.id}><td>{item.id}</td><td>{item.name}</td><td>{item.room}</td><td>{item.building || '—'}</td><td>{value(item.status)}</td><td>{date(lastChecks.get(item.id))}</td></tr>)}</tbody></table></>}
    {target === 'journal' && <><h1>{t('print.journalTitle')}</h1><p>{t('print.count', { n: checks.length })}</p>
      <table><thead><tr><th>{t('print.checkedAt')}</th><th>{t('f.id')}</th><th>{t('f.name')}</th><th>{t('check.result')}</th><th>{t('journal.by')}</th><th>{t('f.notes')}</th></tr></thead>
      <tbody>{checks.map(item => <tr key={item.id}><td>{date(item.checkedAt)}</td><td>{item.assetId}</td><td>{names.get(item.assetId) || item.assetId}</td><td>{value(item.result)}</td><td>{item.inspector}</td><td>{item.note || '—'}</td></tr>)}</tbody></table></>}
    {target === 'qr' && asset && <><h1>{t('print.qrTitle')}</h1><div className="print-qr-label">
      <strong>Qural-Zhabdyq Center</strong><img src={qrSrc} alt={t('passport.qrAlt')}/><b>{asset.id}</b><span>{asset.name}</span><small>{t('room', { n: asset.room })}</small>
    </div></>}
  </div>;
}
