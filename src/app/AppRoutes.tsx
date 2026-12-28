import { lazy, Suspense, type ComponentType } from 'react';
import { Navigate, Route, Routes } from 'react-router';
import { AdventureMap } from '../screens/AdventureMap';
import { Badges } from '../screens/Badges';
import { BreakTime } from '../screens/BreakTime';
import { EndOfDay } from '../screens/EndOfDay';
import { ErrorScreen } from '../screens/ErrorScreen';
import { GameScreen } from '../screens/GameScreen';
import { LevelComplete } from '../screens/LevelComplete';
import { Loading } from '../screens/Loading';
import { Mission } from '../screens/Mission';
import { MyDigit } from '../screens/MyDigit';
import { MyDigits } from '../screens/MyDigits';
import { ParentGateScreen } from '../screens/ParentGateScreen';
import { ParentZone } from '../screens/ParentZone';
import { Playground } from '../screens/Playground';
import { PupChoice } from '../screens/PupChoice';
import { Start } from '../screens/Start';
import { StickerAlbum } from '../screens/StickerAlbum';
import { WorldComplete } from '../screens/WorldComplete';
import { WorldPath } from '../screens/WorldPath';
import { HOME_PATH, SCREENS, type ScreenId } from './routes';

// Record<ScreenId, …> змушує компілятор вимагати компонент для кожного екрана з таблиці.
const COMPONENTS: Record<ScreenId, ComponentType> = {
  loading: Loading,
  start: Start,
  'pup-choice': PupChoice,
  map: AdventureMap,
  'world-path': WorldPath,
  mission: Mission,
  game: GameScreen,
  'level-complete': LevelComplete,
  'world-complete': WorldComplete,
  album: StickerAlbum,
  badges: Badges,
  'my-digits': MyDigits,
  digit: MyDigit,
  break: BreakTime,
  'end-of-day': EndOfDay,
  playground: Playground,
  'parent-gate': ParentGateScreen,
  'parent-zone': ParentZone,
  error: ErrorScreen,
};

/** Службові сторінки розробника — лише в dev-збірці (у production умова стає `false`, і ліниво підключений файл у збірку не потрапляє). */
const DevRoutes = import.meta.env.DEV ? lazy(() => import('./DevRoutes')) : null;

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to={HOME_PATH} replace />} />
      {SCREENS.map(({ id, path }) => {
        const Screen = COMPONENTS[id];
        return <Route key={id} path={path} element={<Screen />} />;
      })}
      {DevRoutes && <Route path="/dev/*" element={<Suspense fallback={null}><DevRoutes /></Suspense>} />}
      <Route path="*" element={<Navigate to={HOME_PATH} replace />} />
    </Routes>
  );
}
