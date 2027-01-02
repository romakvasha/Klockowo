import { useGameLanguage } from '../../app/useGameLanguage';
import { Slider } from '../../components/ui/Slider';
import { Toggle } from '../../components/ui/Toggle';
import { WORLD_KEYS } from '../../curriculum/worlds';
import type { PanelText } from '../../parent/text';
import { isAppleTouch } from '../../speech/clipPlayer';
import { LANG_NATIVE_NAMES } from '../../speech/langCode';
import { PRAISE } from '../../speech/lines';
import { MUSIC_ENABLED } from '../../speech/music';
import { tts } from '../../speech/tts';
import { selectActiveProgress, useAppStore, type SessionMinutes } from '../../store';
import { Card } from './Card';
import { OfflineVoice } from './OfflineVoice';
import styles from './Parent.module.css';

const SESSIONS: readonly SessionMinutes[] = [10, 15, 20];

/** Ustawienia (BRIEF §6 п.15): «Język gry» (той самий, що кружечки на Start), «Długość sesji» (10/15/20 min), «Głos bez internetu» (OfflineVoice; вибору голосу немає — він лише записаний), «Tempo mowy»,
 *  «Głośność» (три повзунки «Mowa», «Efekty», «Muzyka»), «Mniej animacji»,
 *  «Zadania dodatkowe ★», «Odblokuj świat ręcznie», «Statystyka bez imion». Зміни застосовуються одразу (SettingsSync). */
export function SettingsSection({ t }: { t: PanelText }) {
  const settings = useAppStore((s) => s.settings);
  const update = useAppStore((s) => s.updateSettings);
  const progress = useAppStore(selectActiveProgress);
  const setWorldUnlocked = useAppStore((s) => s.setWorldUnlocked);
  const game = useGameLanguage();
  const s = t.settings;
  const pct = (v: number) => Math.round(v * 100);
  const sample = () => void tts.speak(PRAISE[0], { interrupt: true }); // пробна фраза мовою гри

  return (
    <Card title={t.sections.settings} id="settings">
      {game.langs.length > 1 && (
        <fieldset className={styles.field}>
          <legend>{s.gameLanguage}</legend>
          <div className={styles.choices}>
            {game.langs.map((lang) => (
              <label key={lang} className={styles.choice} lang={lang}>
                <input type="radio" name="game-language" checked={game.current === lang} onChange={() => game.choose(lang)} />
                <span>{LANG_NATIVE_NAMES[lang]}</span>
              </label>
            ))}
          </div>
        </fieldset>
      )}

      <fieldset className={styles.field}>
        <legend>{s.sessionLength}</legend>
        <div className={styles.choices}>
          {SESSIONS.map((m) => (
            <label key={m} className={styles.choice}>
              <input type="radio" name="session" checked={settings.sessionMinutes === m} onChange={() => update({ sessionMinutes: m })} />
              <span>{m} {s.minutesUnit}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <OfflineVoice t={t} />

      <h3 className={styles.worldTitle}>{s.speechRate}</h3>
      <Slider
        label={s.speechRate}
        startLabel={s.slower}
        endLabel={s.faster}
        min={0.7}
        max={1.2}
        step={0.1}
        showTicks
        value={settings.speechRate}
        onChange={(v) => update({ speechRate: Math.round(v * 10) / 10 })}
        onCommit={sample}
      />

      <h3 className={styles.worldTitle}>{s.volume}</h3>
      <Slider label={s.speech} value={pct(settings.volumes.speech)} min={0} max={100} step={5} valueText={`${pct(settings.volumes.speech)}%`} onChange={(v) => update({ volumes: { speech: v / 100 } })} onCommit={sample} />
      {isAppleTouch() && <p className={styles.muted}>{s.speechNoteApple}</p>}
      <Slider label={s.effects} value={pct(settings.volumes.effects)} min={0} max={100} step={5} valueText={`${pct(settings.volumes.effects)}%`} onChange={(v) => update({ volumes: { effects: v / 100 } })} />
      {MUSIC_ENABLED && (
        <Slider label={s.music} value={pct(settings.volumes.music)} min={0} max={100} step={5} valueText={`${pct(settings.volumes.music)}%`} onChange={(v) => update({ volumes: { music: v / 100 } })} />
      )}

      <Toggle label={s.reduceMotion} checked={settings.reduceMotion} onChange={(reduceMotion) => update({ reduceMotion })} />
      <Toggle label={s.handwriting} checked={settings.handwriting} onChange={(handwriting) => update({ handwriting })} />
      <Toggle label={s.extraTasks} checked={settings.extraTasks} onChange={(extraTasks) => update({ extraTasks })} />

      <h3 className={styles.worldTitle}>{s.unlockWorld}</h3>
      <p className={styles.muted}>{s.unlockNote}</p>
      {WORLD_KEYS.filter((w) => w !== 'w1').map((w) => (
        <Toggle key={w} label={w.toUpperCase()} checked={progress.manualUnlocks.includes(w)} onChange={(on) => setWorldUnlocked(w, on)} />
      ))}

      <h3 className={styles.worldTitle}>{s.statistics.title}</h3>
      <p className={styles.muted}>{s.statistics.note}</p>
      <Toggle label={s.statistics.send} checked={settings.statistics} onChange={(statistics) => update({ statistics })} />
    </Card>
  );
}
