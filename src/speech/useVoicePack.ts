import { useSyncExternalStore } from 'react';
import type { PackState } from './voicePack';
import { voicePack } from './voicePackEnv';

/** Скільки голосу вже на пристрої (Strefa rodzica → Ustawienia). */
export const useVoicePack = (): PackState => useSyncExternalStore(voicePack.subscribe, voicePack.getState, voicePack.getState);
