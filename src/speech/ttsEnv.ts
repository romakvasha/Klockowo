// Справжній браузер для tts.ts (у тестах — ttsFakes.ts).
import { SONG_BYTES, SONG_FILE } from '../session/breakSong';
import { clipFile, clipUrl, loadClipManifest } from './clips';
import { fetchClip } from './clipCache';
import { createClipPlayer, isAppleTouch } from './clipPlayer';
import { cutJoiner } from './cutSound';
import { elementPlayer } from './elementPlayer';
import { sfx } from './sfx';
import type { TtsEnv } from './ttsTypes';
import { voicePack } from './voicePackEnv';
import { webAudioPlayer } from './webAudioPlayer';

/** iPhone: Web Audio — це «відтворення», як <audio>: перемикач беззвучного режиму голосу не глушить (Safari 16.4+). */
function playbackSession(): void {
  const { audioSession } = navigator as { audioSession?: { type: string } };
  if (audioSession && audioSession.type !== 'playback') audioSession.type = 'playback';
}

export function browserEnv(): TtsEnv {
  const base = import.meta.env.BASE_URL;
  const context = (): AudioContext | undefined => sfx.getContext();
  return {
    onOnline: (listener) => {
      if (typeof window !== 'undefined') window.addEventListener('online', listener);
    },
    clips:
      typeof Audio === 'undefined'
        ? undefined
        : {
            load: loadClipManifest,
            url: (l, file) => clipUrl(base, l, file),
            player: createClipPlayer(webAudioPlayer({ context, fetchClip, beforePlay: playbackSession }), elementPlayer(), isAppleTouch, cutJoiner({ context, fetchClip })),
            pack: (l, m) => {
              const dir = new URL(`${base}audio/${l}/`, location.href).href;
              const files = new Set([...(m.core ?? []), ...Object.values(m.clips).map(clipFile)]); // разом із записами, з яких лише вирізаємо
              const song = new URL(SONG_FILE, location.href).href;
              voicePack.use({ dir, urls: [...[...files].map((file) => `${dir}${file}.mp3`), song], core: m.core?.length ?? 0, bytes: (m.bytes ?? 0) + SONG_BYTES });
            },
          },
  };
}
