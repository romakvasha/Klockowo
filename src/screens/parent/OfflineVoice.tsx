import type { PanelText } from '../../parent/text';
import { useTts } from '../../speech/useTts';
import { useVoicePack } from '../../speech/useVoicePack';
import { voicePack } from '../../speech/voicePackEnv';
import styles from './Parent.module.css';

/** «Głos bez internetu» (V10h): скільки записів мови гри вже на пристрої, і кнопка «завантажити всі». Не видно, коли завантажувати нічого:
 *  без service worker (npm run dev) і для мови без записів. */
export function OfflineVoice({ t }: { t: PanelText }) {
  const { phase, total, ready, bytes } = useVoicePack();
  const { status } = useTts();
  const o = t.settings.offlineVoice;
  if (status !== 'ready' || phase === 'off' || total === 0) return null;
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
