/**
 * Runs `beat` every `everyMs` in the background too, where timers stop (native
 * module `BackgroundBeat`). Keeps the phone awake meanwhile, so only for as
 * long as it is needed; it ends by itself after `maxMs`. Gives back the way to
 * end it. Does nothing on a build without the module.
 */
import { requireOptionalNativeModule } from 'expo-modules-core';

const native = requireOptionalNativeModule<{
  start: (everyMs: number, maxMs: number) => void;
  stop: () => void;
  addListener: (event: 'beat', listener: () => void) => { remove: () => void };
}>('BackgroundBeat');

export function startBeat(beat: () => void, everyMs: number, maxMs: number): () => void {
  if (!native) return () => {};
  const sub = native.addListener('beat', beat);
  native.start(everyMs, maxMs);
  return () => {
    sub.remove();
    native.stop();
  };
}
