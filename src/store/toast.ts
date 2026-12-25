/** State for toast messages (brief Spotify-style notifications). */
import { create } from 'zustand';

interface ToastState {
  /** Goes up with every message, so the same one said twice is shown twice. */
  id: number;
  message: string | null;
  /** Optional action to the right of the message (e.g. «Undo»). */
  actionLabel: string | null;
  runAction: (() => void) | null;
  show: (message: string, action?: { label: string; run: () => void }) => void;
  hide: () => void;
}

// ── Destructive actions with undo ───────────────────────────────────────────
// The actual deletion is deferred: the UI updates optimistically and `commit`
// only runs when the toast expires or another replaces it. «Undo» cancels the
// commit and restores the UI, so there's nothing to undo on the server. Only
// one pending action at a time: the new one consolidates the previous one.
interface Pending {
  commit: () => Promise<unknown>;
  undo: () => void;
  failed: string;
  refresh?: () => void;
}
let pending: Pending | null = null;
/** Commits go one after another: two rewrites of a playlist must not cross. */
let writing: Promise<void> | null = null;
/** Held while anything is pending or being written: reading the server before
 *  then brings back on screen what was just removed. */
let refreshes: (() => void)[] = [];

function refreshIfSettled() {
  if (pending || writing) return;
  const run = refreshes;
  refreshes = [];
  for (const fn of run) fn();
}

/** Executes (and clears) the pending commit, if any. */
function commitPendingUndo() {
  if (!pending) return;
  const { commit, undo, failed, refresh } = pending;
  pending = null;
  // Started right here when nothing is being written: the request has to leave
  // before the app is put to sleep or the profile changes.
  const work = writing ? writing.then(commit) : commit();
  const mine: Promise<void> = work
    .catch(() => {
      // Not done, so it comes back on screen: with no connection the refresh
      // below brings nothing, and it stayed gone until who knows when. Unless
      // another removal is on screen by now, which this would undo as well.
      if (!pending) undo();
      useToast.getState().show(failed);
    })
    .then(() => {
      if (refresh) refreshes.push(refresh);
      if (writing === mine) writing = null;
      refreshIfSettled();
    });
  writing = mine;
}

/**
 * Does now what an undo toast was still waiting to do, for when there is no
 * later: the app going to the background, or another profile coming in.
 * Resolves once it is written, or after `maxMs`.
 */
export async function settleUndo(maxMs = 3000): Promise<void> {
  if (pending) useToast.getState().hide();
  if (!writing) return;
  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([writing, new Promise<void>((done) => (timer = setTimeout(done, maxMs)))]);
  clearTimeout(timer);
}

/** Shows a «message · Undo» toast, deferring the actual deletion. */
export function showUndoToast(
  message: string,
  label: string,
  opts: {
    /** Performs the actual deletion (when the toast expires or another arrives). */
    commit: () => Promise<unknown>;
    /** Restores the optimistic UI, on undo tap or if `commit` fails. */
    undo: () => void;
    /** What to say if `commit` fails. */
    failed: string;
    /** Reads the result back from the server, once no other removal is waiting. */
    refresh?: () => void;
  },
) {
  useToast.getState().show(message, {
    label,
    run: () => {
      pending = null;
      opts.undo();
      refreshIfSettled();
    },
  });
  pending = { commit: opts.commit, undo: opts.undo, failed: opts.failed, refresh: opts.refresh };
}

export const useToast = create<ToastState>((set) => ({
  id: 0,
  message: null,
  actionLabel: null,
  runAction: null,
  show: (message, action) => {
    commitPendingUndo();
    set((s) => ({
      id: s.id + 1,
      message,
      actionLabel: action?.label ?? null,
      runAction: action?.run ?? null,
    }));
  },
  hide: () => {
    // First hide, then consolidate: if the commit shows another toast (e.g. an
    // error), we don't want to overwrite it.
    set({ message: null, actionLabel: null, runAction: null });
    commitPendingUndo();
  },
}));
