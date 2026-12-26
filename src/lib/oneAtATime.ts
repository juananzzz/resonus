/**
 * One piece of work per key at a time, shared by whoever asks for the same one.
 *
 * Two downloads with a song in common (a playlist and one of its albums) wrote
 * the same file at once, and stopping either deleted it from under the other.
 */
export function oneAtATime() {
  /** Settles to whether the work got done. */
  const going = new Map<string, Promise<boolean>>();
  return {
    /** Runs `work`, or waits for the one under way; if that one fails, runs its own. */
    async run(key: string, work: () => Promise<void>): Promise<'ran' | 'shared'> {
      for (let other = going.get(key); other; other = going.get(key)) {
        if (await other) return 'shared';
      }
      const mine = work();
      const settle = (ok: boolean) => {
        going.delete(key);
        return ok;
      };
      going.set(key, mine.then(() => settle(true), () => settle(false)));
      await mine;
      return 'ran';
    },
  };
}
