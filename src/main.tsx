import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/fonts';
import './styles/tokens.css';
import './styles/global.css';
import './styles/responsive.css';
import './styles/motion.css';
import './styles/brick.css';
import { App } from './app/App';
import { installLongPressGuard } from './app/longPress';
import { installMultiTouch } from './app/multiTouch';
import { fromUkrainianIcon, installPageName } from './app/pageName';
import { installPinchGuard } from './app/pinch';
import { installAudioUnlock } from './speech/unlock';
import { registerOffline } from './app/registerOffline';
import { installStatistics } from './app/statistics';
import { setLanguage } from './speech/language';
import { STORAGE_KEY, appStore, browserStorage } from './store';

const root = document.getElementById('root');
if (!root) throw new Error('#root not found');

// Звук і голос — лише після першого дотику
installAudioUnlock();
// Довгий дотик по картинці не відкриває меню браузера
installLongPressGuard();
// Дві руки на екрані: дотик не губиться
installMultiTouch();
// …і не збільшує гру щипком
installPinchGuard();
// Офлайн: service worker лише в production-збірці
registerOffline();
// Перше відкриття з іконки «Лапіко» — українською: на iPhone в іконки своя, спершу порожня пам'ять, і мови, вибраної у вкладці, там ще немає
if (fromUkrainianIcon(location.search) && browserStorage().getItem(STORAGE_KEY) === null) {
  appStore.getState().updateSettings({ language: 'uk', panelLanguage: 'uk' });
}
// Мова гри — ще до першого рендеру, щоб перший екран був одразу потрібною мовою (польська за замовчуванням)
setLanguage(appStore.getState().settings.language);
// Назва на вкладці й іконка — тією ж мовою
installPageName();
// Статистика без імен: гру відкрили (лише на справжній адресі гри)
installStatistics();

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
