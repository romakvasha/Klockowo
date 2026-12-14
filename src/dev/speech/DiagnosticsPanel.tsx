import { useEffect, useState } from 'react';
import { tts } from '../../speech/tts';
import type { FallbackReason, VoiceDiagnostics, VoiceEvent } from '../../speech/ttsDiagnostics';
import styles from './Speech.module.css';

/** Причини браузерного голосу — словами для власника. */
const REASON_TEXT: Record<FallbackReason, string> = {
  'recorded-off': '«Nagrany głos» вимкнено в Strefa rodzica',
  'no-recordings': 'для цієї мови немає записів (manifest.json 404)',
  'manifest-wait': 'маніфест записів не встиг завантажитися (фраза чекала й пішла браузерним голосом)',
  'manifest-failed': 'маніфест записів не завантажився (мережа) — повтори йдуть самі',
  'not-recorded': 'бракує запису речення',
  'clip-error': 'mp3 не завантажився чи не відтворився',
  'clip-rejected': 'браузер не дозволив грати mp3 (iOS: потрібен дотик)',
  'clip-timeout': 'mp3 не почав грати вчасно чи завис',
  'no-voice': 'браузерного голосу цієї мови немає — фраза мовчить',
};

const PHASE_TEXT: Record<VoiceDiagnostics['manifest']['phase'], string> = {
  idle: 'ще не вантажився',
  loading: 'вантажиться…',
  retry: 'збій — повтор незабаром',
  ready: 'завантажено',
  none: 'записів мови немає',
  'gave-up': 'збій — чекаю мережу (online) чи повернення в гру',
};

const SOURCE_TEXT: Record<VoiceEvent['source'], string> = { mp3: 'MP3', browser: 'Browser TTS', silent: 'тиша', waiting: 'чекає…' };

function time(at: number): string {
  return new Date(at).toLocaleTimeString('uk-UA');
}

/** Діагностика голосу (V9d): лише на /#/dev/speech (у production-збірці сторінок /#/dev немає), нікуди не надсилається. */
export function DiagnosticsPanel() {
  const [d, setD] = useState<VoiceDiagnostics>(() => tts.getDiagnostics());
  useEffect(() => {
    const update = () => setD(tts.getDiagnostics());
    const offDiag = tts.subscribeDiagnostics(update);
    const offState = tts.subscribe(update);
    return () => {
      offDiag();
      offState();
    };
  }, []);
  const m = d.manifest;
  const current = d.events[0];

  return (
    <section className={styles.panel} aria-labelledby="diag-h">
      <h2 id="diag-h" className={styles.h2}>Діагностика голосу</h2>
      <p className={styles.meta}>
        Маніфест записів ({d.lang}): <b>{PHASE_TEXT[m.phase]}</b>
        {m.phase === 'ready' && ` — ${m.clips} записів, ${m.source === 'cache' ? 'з кешу (мережа ще не відповіла)' : 'з мережі'}`}
        {m.failures > 0 && ` · збоїв поспіль: ${m.failures}`}
        {m.lastError && ` · остання помилка: ${m.lastError}`}
        {m.retryAt && ` · повтор о ${time(m.retryAt)}`}
      </p>
      <p className={styles.meta}>
        Відсутніх записів за цей сеанс: <b>{d.missing.length}</b>
        {d.missing.length > 0 && ` — ${d.missing.slice(0, 8).join(' · ')}${d.missing.length > 8 ? ' …' : ''}`}
      </p>
      {current && (
        <p className={`${styles.status} ${current.source === 'mp3' ? styles.ok : styles.warn}`} role="status">
          Зараз / останнє: «{current.text}» — <b>{SOURCE_TEXT[current.source]}</b>
          {current.reason && ` (${REASON_TEXT[current.reason]})`}
        </p>
      )}
      <table className={`${styles.table} ${styles.wrapCells}`}>
        <thead>
          <tr>
            <th>Час</th>
            <th>Репліка</th>
            <th>Джерело</th>
            <th>Файли / причина</th>
          </tr>
        </thead>
        <tbody>
          {d.events.map((e) => (
            <tr key={e.id}>
              <td>{time(e.at)}</td>
              <td>{e.text}</td>
              <td>
                {SOURCE_TEXT[e.source]}
                {e.result && e.result !== 'spoken' ? ` · ${e.result}` : ''}
              </td>
              <td>
                {e.files && e.files.map((f) => `${f}.mp3`).join(', ')}
                {e.reason && <div>{REASON_TEXT[e.reason]}</div>}
                {e.missing && e.missing.length > 0 && <div>без запису: {e.missing.join(' · ')}</div>}
                {e.error && <div>помилка: {e.error}</div>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
