/**
 * What the play button shows, without the flicker of a song being loaded.
 *
 * Between two songs the player says loading, then stopped, then playing, all
 * within half a second: drawn as it comes, that was an empty button, a play
 * triangle and then the pause. A wait gets its spinner only once it is long
 * enough to be one, and a player that has just loaded is given a moment to
 * start before it is taken for a paused one.
 */
import { useCallback, useEffect, useState } from 'react';

import { usePlayerStore } from '@/store/player';

/** A load shorter than this shows no spinner. */
const SPINNER_AFTER = 250;
/** How long a song that has loaded has to start sounding. */
const START_GRACE = 700;

export function usePlayGlyph(waiting = false): {
  glyph: 'play' | 'pause' | 'spinner';
  /** The button was pressed: what it shows next is the answer to that. */
  release: () => void;
} {
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const buffering = usePlayerStore((s) => s.isBuffering);
  const busy = buffering || waiting;
  const [slow, setSlow] = useState(false);
  const [held, setHeld] = useState(false);

  useEffect(() => {
    if (!busy) return;
    setHeld(true);
    const id = setTimeout(() => setSlow(true), SPINNER_AFTER);
    return () => {
      clearTimeout(id);
      setSlow(false);
    };
  }, [busy]);

  useEffect(() => {
    if (busy || !held) return;
    const id = setTimeout(() => setHeld(false), isPlaying ? 0 : START_GRACE);
    return () => clearTimeout(id);
  }, [busy, held, isPlaying]);

  const release = useCallback(() => setHeld(false), []);
  return { glyph: busy && slow ? 'spinner' : isPlaying || busy || held ? 'pause' : 'play', release };
}
