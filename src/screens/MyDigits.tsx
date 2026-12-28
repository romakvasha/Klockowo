import { Navigate, useNavigate } from 'react-router';
import { BG_URL } from '../components/map/art';
import { Digits } from '../components/ui/Digits';
import { Icon } from '../components/ui/Icon';
import { IconButton } from '../components/ui/IconButton';
import { cx } from '../components/ui/cx';
import { Backdrop } from '../components/world/Backdrop';
import { ALBUM, BUTTONS, LABELS, WRITE_LINES } from '../speech/lines';
import { numberWords } from '../speech/numberWords';
import { sfx } from '../speech/sfx';
import { useScript } from '../speech/useScript';
import { selectActiveProfile, selectActiveProgress, useAppStore } from '../store';
import { ALBUM_ORDER, bestSample } from '../writing/album';
import { DigitSheet } from './digits/DigitSheet';
import styles from './digits/Digits.module.css';
import page from './rewards/Rewards.module.css';

function DigitAlbum() {
  const navigate = useNavigate();
  const { digits } = useAppStore(selectActiveProgress).writing;
  const best = ALBUM_ORDER.map((digit) => bestSample(digits[digit]));

  useScript(async ({ say, wait }) => {
    await wait(350);
    await say(best.some(Boolean) ? WRITE_LINES.mine : WRITE_LINES.choose);
  });

  return (
    <main className={cx(page.page, styles.album)}>
      <Backdrop src={BG_URL('hub')} blur />
      <header className={page.bar}>
        <IconButton icon="stickers" label={ALBUM.title} onClick={() => navigate('/album')} />
        <h1 className={page.title}>{LABELS.myDigits}</h1>
        <IconButton icon="home" label={BUTTONS.map} onClick={() => navigate('/map')} />
      </header>
      <div className={styles.ten} role="list">
        {ALBUM_ORDER.map((digit, i) => {
          const sample = best[i];
          return (
            <div key={digit} role="listitem" className={styles.place} data-digit={digit}>
              <button
                type="button"
                className={styles.card}
                data-owned={Boolean(sample)}
                data-crowned={Boolean(digits[digit]?.crown)}
                aria-label={numberWords(digit)}
                onClick={() => {
                  sfx.play('tap');
                  navigate(`/digits/${digit}`);
                }}
              >
                {sample ? (
                  <DigitSheet sample={sample} crowned={Boolean(digits[digit]?.crown)} />
                ) : (
                  <>
                    <Digits value={digit} className={styles.empty} />
                    <Icon name="pencil" className={styles.pencil} />
                  </>
                )}
              </button>
            </div>
          );
        })}
      </div>
    </main>
  );
}

/** «Moje cyfry»: альбом десяти цифр, які дитина написала сама (задум власника 2026-12-27) — кожна на своєму папері, найгарніша в короні.
 *  Дотик до цифри — усі її зразки (MyDigit); де цифри ще немає, чекає бліда з олівцем: дотик — і дитина її пише. */
export function MyDigits() {
  const profile = useAppStore(selectActiveProfile);
  const on = useAppStore((s) => s.settings.handwriting);
  if (!profile) return <Navigate to="/start" replace />;
  return on ? <DigitAlbum /> : <Navigate to="/album" replace />;
}
