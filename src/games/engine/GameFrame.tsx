import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useElementSize, type ElementSize } from '../../app/useElementSize';
import { useViewport } from '../../app/useViewport';
import { MascotStage } from '../../characters/MascotStage';
import type { MascotState } from '../../characters/poses';
import { preloadPoses } from '../../characters/preloadPoses';
import { BG_URL } from '../../components/map/art';
import { Backdrop } from '../../components/world/Backdrop';
import { CheckButton } from '../../components/ui/CheckButton';
import { HUD } from '../../components/ui/HUD';
import { HintButton } from '../../components/ui/HintButton';
import { cx } from '../../components/ui/cx';
import type { WorldKey } from '../../curriculum/types';
import { LABELS } from '../../speech/lines';
import { frameKind, sceneReserved, type FrameKind } from './frameMath';
import type { Rect } from './layoutObjects';
import styles from './GameFrame.module.css';
import board from './GameFrame.writing.module.css';

export interface FrameScene {
  area: ElementSize;
  reserved: Rect[];
  kind: FrameKind;
  /** Лоток: у іграх-конструкторах сцена виносить у нього зони для предметів (портал); у іграх із плитками — null. */
  tray: HTMLElement | null;
}

export interface GameFrameProps {
  world: WorldKey;
  /** Скільки з 6 кісточок заповнено (разом із тією, що долітає; null — без кісточок) і індекс слота, куди долітає. */
  filled: number | null;
  arriving: number | null;
  /** «Posłuchaj» пульсує один раз, коли голос договорив інструкцію. */
  listenPulse: boolean;
  /** Ліва кнопка: 'map' — «Mapa»; 'task' — назад до завдання (дошка «Napisz odpowiedź»). */
  leave?: 'map' | 'task';
  onMap: () => void;
  onListen: () => void;
  mascot: MascotState;
  /** Kubik говорить (рот A/O/E). */
  speaking: boolean;
  /** Вміст бульбашки Kubika: предмет + «?». */
  bubble: ReactNode;
  hint: { visible: boolean; active: boolean; onPress: () => void };
  /** Підпис сцени для екранного диктора. */
  sceneLabel: string;
  /** Плитки-відповіді (лоток); без них лоток порожній. */
  tray?: ReactNode;
  /** У цьому завданні лоток лишиться порожнім (ні плиток, ні порталу сцени): низький телефон віддає його рядок дошці. */
  trayless?: boolean;
  /** Дошка для писання (src/writing) замість сцени: вона займає все, що лишають HUD і один ряд (чи край) із Kubikom та інструментами; у лотку — «фарби». */
  writing?: boolean;
  /** «Gotowe»; null — кнопки нема (завдання без вибору). */
  check: { enabled: boolean; onPress: () => void } | null;
  /** Вміст сцени: отримує виміряну область і ділянки під Kubika. */
  children: (scene: FrameScene) => ReactNode;
}

/** Ігровий екран (BRIEF §7, полотно D1 «сітка гри», docs/DESIGN_V2.md §3): CSS Grid із зонами HUD · провідник (Kubik, бульбашка, лампочка) · дошка (сцена) · лоток · «Gotowe».
 *  Зони не перетинаються: wide — провідник колонкою ліворуч, лоток і «Gotowe» під дошкою; portrait — провідник рядом над дошкою, лоток і «Gotowe» під нею;
 *  phone — бічна смуга HUD, дошка, колонка провідника з «Gotowe» унизу, лоток-стовпець; низький portrait (телефон у браузері) — провідник поруч із «Gotowe»,
 *  а лампочка — у HUD. Лише верстка: стан, голос і перевірку веде TaskPlayer. */
export function GameFrame({ world, filled, arriving, listenPulse, leave = 'map', onMap, onListen, mascot, speaking, bubble, hint, sceneLabel, tray, trayless = false, writing = false, check, children }: GameFrameProps) {
  const viewport = useViewport();
  const kind = frameKind(viewport.width, viewport.height);
  const [sceneRef, area] = useElementSize<HTMLDivElement>();
  const reserved = useMemo(() => sceneReserved(kind, area), [kind, area]);
  const [trayEl, setTrayEl] = useState<HTMLElement | null>(null);
  useEffect(() => preloadPoses(world), [world]);
  const hintButton = <HintButton visible={hint.visible} active={hint.active} onPress={hint.onPress} />;

  return (
    <main className={cx(styles.game, writing && board.game)} data-kind={kind} data-world={world} data-hint={hint.visible} data-trayless={trayless}>
      <Backdrop src={BG_URL(world)} blur />
      <HUD className={styles.hud} world={world} filled={filled} arriving={arriving} leave={leave} onMap={onMap} onListen={onListen} listenPulse={listenPulse} stripExtra={hintButton} />
      <aside className={styles.guide}>
        <MascotStage state={mascot} world={world} bubble={bubble} speaking={speaking} layout={kind === 'portrait' ? 'row' : 'column'} />
        <span className={styles.hintSlot}>{hintButton}</span>
      </aside>
      <section className={cx(styles.scene, writing && board.scene)} role="group" aria-label={sceneLabel}>
        <div ref={sceneRef} className={styles.content}>
          {area.w > 0 && area.h > 0 && children({ area, reserved, kind, tray: trayEl })}
        </div>
      </section>
      <div ref={setTrayEl} className={cx(styles.tray, writing && board.tray)} role="group" aria-label={writing ? LABELS.writeTools : LABELS.answers}>
        {tray}
      </div>
      <div className={styles.check}>{check && <CheckButton disabled={!check.enabled} onClick={check.onPress} />}</div>
    </main>
  );
}
