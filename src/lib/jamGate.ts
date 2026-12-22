/**
 * What stands between the player's buttons and the player while this phone
 * follows somebody else's Jam (#90). The queue there is the Jam's: a song
 * tapped is asked for, not played, and Next is the leader's to press.
 *
 * On its own, with no imports, because the player reads it and the Jam drives
 * the player: either one importing the other would be a circle.
 */
import type { Song } from '@/api/subsonic';
import type { JamCommand } from '@/lib/jam';

export interface JamGuest {
  add: (songs: Song[]) => void;
  toggle: () => void;
  command: (cmd: JamCommand, sec?: number) => void;
  /** Something that cannot be done from here: says why. */
  blocked: () => void;
}

let guest: JamGuest | null = null;
let active = false;
let through = false;
let beat: (() => void) | null = null;
let kept: (() => Song[]) | null = null;

/** Set while the Jam lasts; `follower` only on the phones that do not lead. */
export function setJamGate(on: {
  follower: JamGuest | null;
  beat: () => void;
  /** Songs others added that a new queue must not throw away. */
  kept: () => Song[];
} | null): void {
  active = !!on;
  guest = on?.follower ?? null;
  beat = on?.beat ?? null;
  kept = on?.kept ?? null;
}

/** The Jam in charge of this player, unless it is the one asking. */
export function jamGuest(): JamGuest | null {
  return through ? null : guest;
}

/** Whether this phone follows a Jam, whoever asks. */
export function followsJam(): boolean {
  return guest !== null;
}

export function inJam(): boolean {
  return active;
}

/** Runs one of the player's actions as the Jam. Only its synchronous part. */
export function asJam<T>(run: () => T): T {
  through = true;
  try {
    return run();
  } finally {
    through = false;
  }
}

/** The player's heartbeat, which goes on in the background when timers stop. */
export function jamBeat(): void {
  beat?.();
}

export function jamKept(): Song[] {
  return kept?.() ?? [];
}
