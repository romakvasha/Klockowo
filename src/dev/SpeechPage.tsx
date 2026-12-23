import { Link } from 'react-router';
import { DiagnosticsPanel } from './speech/DiagnosticsPanel';
import { LinesList } from './speech/LinesList';
import { MusicPanel } from './speech/MusicPanel';
import { NumberGrid } from './speech/NumberGrid';
import { PhraseLab } from './speech/PhraseLab';
import { SfxPanel } from './speech/SfxPanel';
import { VoicePanel } from './speech/VoicePanel';
import devStyles from './Dev.module.css';
import styles from './speech/Speech.module.css';

/** /#/dev/speech — голос, звуки (M2) і музика (M2b): стан, діагностика джерела звуку (V9d), число + предмет → фраза → озвучення, числа 0–100, репліки, ефекти, музика. */
export function SpeechPage() {
  return (
    <main className={devStyles.page}>
      <Link className={devStyles.back} to="/dev">← Dev</Link>
      <h1 className={devStyles.h1}>Голос і звуки</h1>
      <p className={styles.meta}>
        Claude звуку не чує — усе тут слухає власник. Спершу торкніться «Graj!» (браузер вмикає звук лише після дотику),
        потім послухайте числа 0–100, рядки §9 та ефекти. Мова голосу — та, що вибрана на Start.
      </p>
      <div className={styles.stack}>
        <VoicePanel />
        <DiagnosticsPanel />
        <PhraseLab />
        <NumberGrid />
        <LinesList />
        <SfxPanel />
        <MusicPanel />
      </div>
    </main>
  );
}
