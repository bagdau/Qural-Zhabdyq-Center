import { useEffect, useRef, useState } from 'react';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import { assetIdFromInput } from './api';

export function Scanner({ origins, open }: { origins: string[]; open: (id: string) => void }) {
  const camera = useRef<Html5Qrcode | null>(null);
  const accepted = useRef(false);
  const [state, setState] = useState('Камераны қосыңыз.');
  const [manual, setManual] = useState('');
  const stop = async () => {
    const current = camera.current;
    camera.current = null;
    if (!current) return;
    try { if (current.isScanning) await current.stop(); current.clear(); } catch { /* Camera may already be closed. */ }
    setState('Камера тоқтатылды.');
  };
  useEffect(() => () => { void stop(); }, []);
  const start = async () => {
    if (camera.current) return;
    accepted.current = false;
    setState('Камера жүктелуде…');
    const instance = new Html5Qrcode('reader', { formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE], verbose: false });
    camera.current = instance;
    try {
      await instance.start({ facingMode: 'environment' }, { fps: 10, qrbox: (width, height) => {
        const side = Math.floor(Math.min(width, height) * .72); return { width: side, height: side };
      } }, text => {
        if (accepted.current || camera.current !== instance) return;
        const id = assetIdFromInput(text, origins);
        if (!id) { setState('QR танылмады. Qural-Zhabdyq Center мекенжайын немесе жабдық кодын тексеріңіз.'); return; }
        accepted.current = true;
        setState('Код табылды. Паспорт ашылуда…');
        void stop().then(() => open(id));
      }, () => {});
      if (camera.current === instance) setState('Камераны жабдықтағы QR-кодқа бағыттаңыз.');
    } catch {
      if (camera.current === instance) camera.current = null;
      try { instance.clear(); } catch { /* No active stream. */ }
      setState('Камераға рұқсат жоқ немесе камера ашылмады. Кодты қолмен енгізіңіз.');
    }
  };
  return <section className="page scan-page"><h1>Сканерлеу</h1>
    <div className="scan-viewport"><div id="reader"/><div className="scan-guide" aria-hidden="true"><i/><i/><i/><i/></div><p className="scan-status" role="status" aria-live="polite">{state}</p></div>
    <div className="actions two"><button className="primary" onClick={() => void start()}>Камераны қосу</button><button className="secondary" onClick={() => void stop()}>Жабу</button></div>
    <section className="panel scan-manual"><h2>Кодты қолмен енгізу</h2><p className="muted">Камера зақымдалған немесе код оқылмаған жағдайда.</p>
      <form onSubmit={event => { event.preventDefault(); const id = assetIdFromInput(manual, origins); if (id) { void stop(); open(id); } else setState('Код немесе паспорт сілтемесі дұрыс емес.'); }}>
        <label>Инвентарьлық код немесе паспорт сілтемесі<input className="mono-input" value={manual} onChange={event => setManual(event.target.value)} placeholder="PC-405-012" required /></label>
        <button className="primary wide" type="submit">Паспортты ашу</button>
      </form></section>
  </section>;
}
