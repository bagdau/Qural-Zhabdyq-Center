import { useEffect, useRef, useState } from 'react';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import { assetIdFromInput } from './api';
import { useI18n } from './i18n';

export function Scanner({ origins, open }: { origins: string[]; open: (id: string) => void }) {
  const { t } = useI18n();
  const camera = useRef<Html5Qrcode | null>(null);
  const accepted = useRef(false);
  const [state, setState] = useState('idle');
  const [manual, setManual] = useState('');
  const stop = async () => {
    const current = camera.current;
    camera.current = null;
    if (!current) return;
    try { if (current.isScanning) await current.stop(); current.clear(); } catch { /* Camera may already be closed. */ }
    setState('stopped');
  };
  useEffect(() => () => { void stop(); }, []);
  const start = async () => {
    if (camera.current) return;
    accepted.current = false;
    setState('loading');
    const instance = new Html5Qrcode('reader', { formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE], verbose: false });
    camera.current = instance;
    try {
      await instance.start({ facingMode: 'environment' }, { fps: 10, qrbox: (width, height) => {
        const side = Math.floor(Math.min(width, height) * .72); return { width: side, height: side };
      } }, text => {
        if (accepted.current || camera.current !== instance) return;
        const id = assetIdFromInput(text, origins);
        if (!id) { setState('noQr'); return; }
        accepted.current = true;
        setState('found');
        void stop().then(() => open(id));
      }, () => {});
      if (camera.current === instance) setState('aim');
    } catch {
      if (camera.current === instance) camera.current = null;
      try { instance.clear(); } catch { /* No active stream. */ }
      setState('denied');
    }
  };
  return <section className="page scan-page"><h1>{t('scan.title')}</h1>
    <div className="scan-viewport"><div id="reader"/><div className="scan-guide" aria-hidden="true"><i/><i/><i/><i/></div><p className="scan-status" role="status" aria-live="polite">{t('scan.s.' + state)}</p></div>
    <div className="actions two"><button className="primary" onClick={() => void start()}>{t('scan.start')}</button><button className="secondary" onClick={() => void stop()}>{t('close')}</button></div>
    <section className="panel scan-manual"><h2>{t('scan.manual')}</h2><p className="muted">{t('scan.manualHint')}</p>
      <form onSubmit={event => { event.preventDefault(); const id = assetIdFromInput(manual, origins); if (id) { void stop(); open(id); } else setState('invalid'); }}>
        <label>{t('scan.manualLabel')}<input className="mono-input" value={manual} onChange={event => setManual(event.target.value)} placeholder="PC-405-01" required /></label>
        <button className="primary wide" type="submit">{t('scan.open')}</button>
      </form></section>
  </section>;
}
