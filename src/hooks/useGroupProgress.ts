import { useShallow } from 'zustand/react/shallow';

import { useDownloads } from '@/store/downloads';

/** How far a download is; `total` is 0 when there is none. */
export function useGroupProgress(groupKey?: string): { done: number; total: number; pct: number } {
  // Whole percents: the file under way reports far more often than that shows.
  return useDownloads(
    useShallow((s) => {
      const g = groupKey ? s.active[groupKey] : undefined;
      if (!g) return { done: 0, total: 0, pct: 0 };
      const part = (g.done + g.fraction) / Math.max(1, g.total);
      return { done: g.done, total: g.total, pct: Math.min(100, Math.floor(part * 100)) };
    }),
  );
}
