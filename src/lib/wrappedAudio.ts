/**
 * The music under the Wrapped stories: each story has its own song, and moving
 * from one to the next fades the old one out while the new one fades in, the
 * way Spotify's does, instead of cutting.
 *
 * A player of its own, not the app's: the queue the person had stays as it
 * was. Whatever was playing is paused on the way in and picked up again on
 * the way out (see `useWrappedAudio`).
 */
import { createAudioPlayer, type AudioPlayer } from 'expo-audio';

import { streamUrl } from '@/api/backend';
import type { SubsonicAuth } from '@/api/subsonic';

const FADE_MS = 1200;
const STEP_MS = 50;
/** Where in a song the story starts it: past the intro, near the first chorus. */
function startAt(duration: number): number {
  if (duration < 60) return 0;
  return Math.min(Math.round(duration * 0.3), 75);
}

interface Voice {
  player: AudioPlayer;
  timer: ReturnType<typeof setInterval> | null;
  level: number;
}

export class WrappedAudio {
  private voices: Voice[] = [];
  /** Songs loaded ahead, silent and paused at their start, keyed by id. */
  private ready = new Map<string, Voice>();
  private current: Voice | null = null;
  private currentId: string | null = null;
  private muted = false;
  private paused = false;

  constructor(private auth: SubsonicAuth) {}

  /** A player for this song, silent, paused where the story starts it. */
  private load(id: string, duration: number): Voice | null {
    const url = streamUrl(this.auth, id);
    if (!url) return null;
    try {
      const player = createAudioPlayer({ uri: url, preferPreciseTiming: false });
      player.volume = 0;
      const from = startAt(duration);
      if (from > 0) void player.seekTo(from);
      return { player, timer: null, level: 0 };
    } catch {
      return null;
    }
  }

  /**
   * Starts loading a song the next story will play, so it sounds at once when
   * that story comes in instead of after the stream has buffered. Anything
   * loaded before and not played is let go.
   */
  preload(id: string, duration: number): void {
    if (id === this.currentId || this.ready.has(id)) return;
    for (const [key, v] of this.ready) {
      this.ready.delete(key);
      this.drop(v);
    }
    const voice = this.load(id, duration);
    if (!voice) return;
    this.ready.set(id, voice);
    this.voices.push(voice);
  }

  /** Moves the music to this song, fading across. The same song keeps playing. */
  play(id: string, duration: number): void {
    if (id === this.currentId) return;
    this.currentId = id;
    let voice = this.ready.get(id) ?? null;
    this.ready.delete(id);
    if (!voice) {
      voice = this.load(id, duration);
      if (!voice) return;
      this.voices.push(voice);
    }
    try {
      if (!this.paused) voice.player.play();
    } catch {}
    const previous = this.current;
    this.current = voice;
    this.fade(voice, 1);
    if (previous) this.fade(previous, 0, () => this.drop(previous));
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    for (const v of this.voices) this.apply(v);
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    for (const v of this.voices) {
      try {
        if (paused) v.player.pause();
        else if (v === this.current) v.player.play();
      } catch {}
    }
  }

  /** Stops everything, at once or fading out. */
  stop(fade = false): void {
    this.currentId = null;
    this.ready.clear();
    const all = [...this.voices];
    this.current = null;
    for (const v of all) {
      if (fade) this.fade(v, 0, () => this.drop(v));
      else this.drop(v);
    }
  }

  private apply(v: Voice): void {
    try {
      v.player.volume = this.muted ? 0 : v.level;
    } catch {}
  }

  private fade(v: Voice, to: number, done?: () => void): void {
    if (v.timer) clearInterval(v.timer);
    const step = (to - v.level) / (FADE_MS / STEP_MS);
    v.timer = setInterval(() => {
      v.level = step > 0 ? Math.min(to, v.level + step) : Math.max(to, v.level + step);
      this.apply(v);
      if (v.level === to) {
        if (v.timer) clearInterval(v.timer);
        v.timer = null;
        done?.();
      }
    }, STEP_MS);
    if (step === 0) {
      clearInterval(v.timer);
      v.timer = null;
      done?.();
    }
  }

  // `remove()` alone leaves the native player sounding until it is collected.
  private drop(v: Voice): void {
    if (v.timer) clearInterval(v.timer);
    v.timer = null;
    this.voices = this.voices.filter((x) => x !== v);
    try {
      v.player.pause();
      v.player.remove();
    } catch {}
  }
}
