/**
 * The player is being swiped away. The mini player and the navigation bar come
 * back while it slides down; waiting for the route to change left the bottom
 * of the screen empty for a moment after it was gone.
 */
import { create } from 'zustand';

export const usePlayerLeaving = create<{ leaving: boolean }>(() => ({ leaving: false }));

export function setPlayerLeaving(leaving: boolean): void {
  usePlayerLeaving.setState({ leaving });
}
