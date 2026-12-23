import { useEffect } from 'react';
import { BUTTONS, MISSION_LINES } from '../../speech/lines';
import { sfx } from '../../speech/sfx';
import { tts, type TtsStatus } from '../../speech/tts';
import { useTts } from '../../speech/useTts';
import { say, useSpeechLog } from './log';
import styles from './Speech.module.css';

const STATUS_TEXT: Record<TtsStatus, string> = {
  loading: 'Перелік записів ще завантажується…',
  'no-voice': 'Говорити нічим: у цієї мови немає записів (англійська) або їх перелік не завантажився. Гра йде мовчки.',
  ready: 'Записи голосу на місці — можна слухати.',
};

// Темп і гучність пам'ятаємо лише для зручності на цій сторінці (справжні налаштування — Strefa rodzica).
const STORE_KEY = 'klockowo.dev.speech';
interface Saved { rate?: number; volume?: number }

function readSaved(): Saved {
  try {
    return JSON.parse(localStorage.getItem(STORE_KEY) ?? '{}') as Saved;
  } catch {
    return {};
  }
}
function writeSaved(patch: Saved): void {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify({ ...readSaved(), ...patch }));
  } catch {
    /* сховище недоступне — не критично */
  }
}

export function VoicePanel() {
  const state = useTts();
  const log = useSpeechLog();

  useEffect(() => {
    const saved = readSaved();
    if (saved.rate !== undefined) tts.setRate(saved.rate);
    if (saved.volume !== undefined) tts.setVolume(saved.volume);
  }, []);

  return (
    <section className={styles.panel} aria-labelledby="voice-h">
      <h2 id="voice-h" className={styles.h2}>Голос</h2>

      <p className={`${styles.status} ${state.status === 'ready' ? styles.ok : styles.warn}`} role="status">
        {STATUS_TEXT[state.status]}
      </p>

      <div className={styles.controls}>
        <button
          type="button"
          className={styles.btn}
          onClick={() => {
            tts.unlock();
            sfx.unlock();
            sfx.play('tap');
          }}
        >
          {BUTTONS.play}
        </button>
        <span className={state.unlocked ? styles.ok : styles.warn}>
          Звук {state.unlocked ? 'розблоковано ✓' : 'заблоковано — торкніться будь-де'}
        </span>
        <button type="button" className={styles.btnGhost} onClick={() => void say(MISSION_LINES.slogan)}>
          ▶ <span lang="pl">{MISSION_LINES.slogan}</span>
        </button>
        <button type="button" className={styles.btnGhost} onClick={() => tts.cancel()}>■ Стоп</button>
      </div>

      <label className={styles.field}>
        <span>Темп: {state.rate.toFixed(2)}</span>
        <input
          type="range" min={0.5} max={1.3} step={0.05} value={state.rate}
          onChange={(e) => {
            tts.setRate(Number(e.target.value));
            writeSaved({ rate: Number(e.target.value) });
          }}
        />
      </label>

      <label className={styles.field}>
        <span>Гучність голосу: {Math.round(state.volume * 100)} %</span>
        <input
          type="range" min={0} max={1} step={0.05} value={state.volume}
          onChange={(e) => {
            tts.setVolume(Number(e.target.value));
            writeSaved({ volume: Number(e.target.value) });
          }}
        />
      </label>

      <div>
        <h3 className={styles.h3}>Останні озвучення</h3>
        {log.length === 0 ? (
          <p className={styles.meta}>Ще нічого не озвучували. «spoken» = справді договорив, «skipped» = тихо пропущено (немає запису чи дотику).</p>
        ) : (
          <ol className={styles.log}>
            {log.map((e) => (
              <li key={e.id}>
                <span className={e.result === 'spoken' ? styles.ok : styles.warn}>{e.result}</span> · {e.ms} мс ·{' '}
                <span lang="pl">{e.text}</span>
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  );
}
