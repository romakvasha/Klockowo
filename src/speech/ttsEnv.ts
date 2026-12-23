// Справжній браузер для tts.ts (у тестах — ttsFakes.ts).
import { cachedClipManifest, clipUrl, loadClipManifest } from './clips';
import { fetchClip, warmClips } from './clipCache';
import { createClipPlayer, isAppleTouch } from './clipPlayer';
import { elementPlayer } from './elementPlayer';
import { sfx } from './sfx';
import type { SynthLike, TtsEnv, UtteranceLike } from './ttsTypes';
import { webAudioPlayer } from './webAudioPlayer';

/** iPhone: Web Audio — це «відтворення», як <audio>: перемикач беззвучного режиму голосу не глушить (Safari 16.4+). */
function playbackSession(): void {
  const { audioSession } = navigator as { audioSession?: { type: string } };
  if (audioSession && audioSession.type !== 'playback') audioSession.type = 'playback';
}

export function browserEnv(): TtsEnv {
  let stopWarm = (): void => undefined;
  const hasSpeech = typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;
  const base = import.meta.env.BASE_URL;
  return {
    onOnline: (listener) => {
      if (typeof window !== 'undefined') window.addEventListener('online', listener);
    },
    synth: hasSpeech ? (window.speechSynthesis as unknown as SynthLike) : undefined,
    makeUtterance: (text) => new SpeechSynthesisUtterance(text) as unknown as UtteranceLike,
    clips:
      typeof Audio === 'undefined'
        ? undefined
        : {
            load: (l) => loadClipManifest(base, l),
            cached: (l) => cachedClipManifest(base, l),
            url: (l, file) => clipUrl(base, l, file),
            player: createClipPlayer(webAudioPlayer({ context: () => sfx.getContext(), fetchClip, beforePlay: playbackSession }), elementPlayer(), isAppleTouch),
            warm: (l, m) => {
              stopWarm();
              stopWarm = warmClips((m.core ?? []).map((file) => clipUrl(base, l, file)));
            },
          },
  };
}
