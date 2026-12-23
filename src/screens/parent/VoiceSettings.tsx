import { Toggle } from '../../components/ui/Toggle';
import type { PanelText } from '../../parent/text';
import { useTts } from '../../speech/useTts';
import { useVoicePack } from '../../speech/useVoicePack';
import { voicePack } from '../../speech/voicePackEnv';
import { RECORDED_ONLY } from '../../speech/voicePolicy';
import { useAppStore } from '../../store';
import styles from './Parent.module.css';

/** «Głos bez internetu» (V10h): скільки записів уже на пристрої, і кнопка «завантажити всі». Без service worker (npm run dev) — не видно. */
function OfflineVoice({ t }: { t: PanelText }) {
  const { phase, total, ready, bytes } = useVoicePack();
  const o = t.settings.offlineVoice;
  if (phase === 'off' || total === 0) return null;
  const all = ready >= total;
  const megabytes = Math.ceil((bytes * (1 - ready / total)) / 1e6);
  return (
    <div className={styles.field}>
      <span>{o.label}</span>
      <progress className={styles.progress} value={ready} max={total} aria-label={o.label} />
      <span className={styles.muted} role="status">{all ? `✔ ${o.ready}` : phase === 'failed' ? o.failed : o.note}</span>
      {!all && (
        <div className={styles.rowActions}>
          <button type="button" className={styles.langButton} disabled={phase === 'downloading'} onClick={voicePack.downloadAll}>
            {phase === 'downloading' ? o.downloading(Math.floor((100 * ready) / total)) : `⬇ ${o.download(megabytes)}`}
          </button>
        </div>
      )}
    </div>
  );
}

/** «Głos» (BRIEF §6 п.15). Польська звучить лише записами (V10, voicePolicy.ts): вибору голосу браузера й «Nagrany głos» для неї немає.
 *  Мовам, де записано ще не все, — і те, й те. */
export function VoiceSettings({ t }: { t: PanelText }) {
  const { language, voiceURI, recordedVoice } = useAppStore((s) => s.settings);
  const update = useAppStore((s) => s.updateSettings);
  const { voices, recorded } = useTts();
  const s = t.settings;
  return (
    <>
      {!RECORDED_ONLY.has(language) && (
        <label className={styles.field}>
          <span>{s.voice}</span>
          <select value={voiceURI ?? ''} onChange={(e) => update({ voiceURI: e.target.value || null })} disabled={voices.length === 0}>
            <option value="">{voices.length === 0 ? s.voiceNone(language) : s.voiceAuto(language)}</option>
            {voices.map((v) => (
              <option key={v.voiceURI} value={v.voiceURI}>{v.name}</option>
            ))}
          </select>
        </label>
      )}
      {!RECORDED_ONLY.has(language) && recorded !== 'none' && (
        <Toggle label={s.recordedVoice} checked={recordedVoice} onChange={(on) => update({ recordedVoice: on })} />
      )}
      {recorded !== 'none' && <OfflineVoice t={t} />}
    </>
  );
}
