/**
 * Server profile network reliability: URL switching and fallback to offline
 * mode, both automatic on connectivity change.
 *
 * A profile can have multiple URLs for the same account (local IP, domain,
 * Tailscale…). On network change —leaving home: Wi-Fi → mobile— active URLs are
 * probed (local network ones first) and the first reachable one is activated.
 * The Wi-Fi SSID is not read (avoids requesting location permission): we are
 * guided by who responds, which is enough because the local IP is only reachable
 * at home.
 *
 * Additionally, if NO URL responds and the user has downloads, it falls back to
 * offline mode (show/play downloads) without them having to do anything; and
 * when the server responds again, it auto-reconnects. This makes downloads
 * "just work" without managing modes. A manual offline is not reverted (only
 * what auto-activated is auto-reconnected: `autoOffline`).
 */
import * as Network from 'expo-network';
import { AppState } from 'react-native';

import { bump } from '@/lib/perfLog';

import { reachable } from '@/api/backend';
import { SubsonicRequestError } from '@/api/subsonic';
import { tg } from '@/i18n';
import { queryClient } from '@/lib/query';
import { byProbePriority, primaryUrl } from '@/lib/serverUrls';
import { useAuthStore } from './auth';
import { hasDownloads } from './downloads';
import { useSettings } from './settings';
import { useToast } from './toast';

let started = false;
let checking = false;
let debounce: ReturnType<typeof setTimeout> | null = null;
/**
 * Consecutive failed probes. Require 2 before falling to offline: a single
 * failure could just be a network hiccup (Wi-Fi↔data handoff, slow DNS…), and
 * we don't want to switch modes for that. Resets as soon as the server responds.
 */
let consecutiveFails = 0;
/**
 * Somebody asked for a probe while one was running. It used to be dropped, and
 * the ones most worth keeping are exactly the ones that arrive then: a screen
 * asks for a probe when its own request comes back with nothing, and by that
 * time a round is usually already in flight. Remembered here and run when the
 * current one is done.
 */
let again = false;
/** The last probe got no answer: screens may be sitting on an error. */
let wasDown = false;
/** What the phone last said about its network; until it speaks, there is one. */
let connected = true;
/**
 * How long until the next try while offline on its own, the last one repeating.
 *
 * The probe that follows a network change often goes out before the Wi-Fi has
 * its DNS or the VPN is up, and it was the only one: the app then stayed
 * offline, with the network back, until it was opened again.
 */
const RETURN_RETRY_MS = [3000, 6000, 12_000, 30_000, 60_000];
let returnTries = 0;

/** Asks again for a server that did not answer. Only while somebody looks:
 *  opening the app probes by itself. */
function retryReturn(): void {
  if (!connected || AppState.currentState !== 'active') return;
  schedule(RETURN_RETRY_MS[Math.min(returnTries, RETURN_RETRY_MS.length - 1)]);
  returnTries += 1;
}

/**
 * Probes the active profile's URLs and acts: switches to the first reachable
 * one, reconnects if we had auto-fallen to offline, or falls to offline if
 * nothing responds.
 */
async function check(): Promise<void> {
  if (checking) {
    again = true;
    return;
  }
  const { auth, offline, autoOffline, hydrating } = useAuthStore.getState();
  // The session is still being read off disk: there is nothing to probe yet,
  // and there will be in a moment, so this waits rather than giving up. A probe
  // dropped here is one nobody asks for again until the network changes, which
  // on a cold start is precisely never.
  if (hydrating) {
    schedule();
    return;
  }
  // No server account (signed out or local profile): nothing to probe.
  if (!auth) return;
  // Offline on purpose: not even the probe. Somebody who turned the mode on by
  // hand said no network, and this ran on every network change and at every
  // cold start, which is what made a manually offline app talk to the server
  // before it had drawn a screen (#89). An automatic offline is the opposite
  // case: the probe is the only way back, so it keeps going.
  if (offline && !autoOffline) {
    // The fourth reason nothing happens, and the one that looks most like a
    // bug from outside: an offline chosen by hand is never left by itself, so
    // the connection coming back changes nothing until somebody says so.
    bump('offline · by hand, not probing');
    return;
  }
  const urls = auth.urls ?? [auth.serverUrl];
  checking = true;
  try {
    let up: string | null = null;
    for (const url of byProbePriority(urls)) {
      if (await reachable(auth, url)) {
        up = url;
        break;
      }
    }
    // Profile may have changed while probing: revalidate against live state.
    const now = useAuthStore.getState();
    if (!now.auth) return;
    // Another account: what answered, or did not, is not its server.
    if (primaryUrl(now.auth) !== primaryUrl(auth) || now.auth.username !== auth.username) {
      consecutiveFails = 0;
      again = true;
      return;
    }
    // Automatic online↔offline change: the user can disable it to control the
    // mode manually. URL switching (autoUrl) is separate and not gated.
    const autoSwitch = useSettings.getState().autoOfflineSwitch;
    // Counted, because a report saying the mode never changed cannot say why,
    // and there are four reasons and no way to tell them apart from outside:
    // the probe was never run, the server answered after all, the setting is
    // off, or there is nothing downloaded to fall back to. One blind fix has
    // already been shipped against this (#122) and it was aimed at the wrong
    // one of the four.
    if (!up) wasDown = true;
    bump(up ? 'offline · probe answered' : 'offline · probe found nothing');
    if (!autoSwitch) bump('offline · switching turned off');
    if (up) {
      consecutiveFails = 0;
      returnTries = 0;
      const cameBack = wasDown;
      wasDown = false;
      if (now.autoOffline && autoSwitch) {
        // Not held back by the cooldown: coming back is the direction worth
        // being eager about, and the fall being gated already bounds the
        // flapping (see MODE_COOLDOWN_MS).
        await now.goOnline(up);
        // Cross-screen notification (visible on any screen, not just Home).
        useToast.getState().show(tg('Back online'));
      } else if (
        !now.offline &&
        now.auth.autoUrl &&
        urls.length >= 2 &&
        up !== now.auth.serverUrl &&
        now.auth.urls?.includes(up)
      ) {
        // Normal URL switching (same different network: local ↔ remote).
        await now.setActiveUrl(up);
      } else if (cameBack && !now.offline) {
        // Same address, server back: what failed meanwhile is asked again, so
        // nobody has to press Retry on every screen.
        void queryClient.refetchQueries({ type: 'active', predicate: (q) => q.state.status === 'error' });
      }
    } else if (!now.offline && autoSwitch && (await downloadsToFallBackTo())) {
      // No server responds and there are downloads. We confirm with a 2nd probe
      // before falling to offline (a stray failure could be a hiccup). Without
      // downloads it stays online (the UI already warns); falling to an empty
      // library would be worse than the warning.
      consecutiveFails += 1;
      if (consecutiveFails < 2) {
        schedule(); // re-probes shortly to confirm
      } else if (canSwitchMode()) {
        consecutiveFails = 0;
        await now.goOffline(true);
        useToast.getState().show(tg('Offline'));
      } else {
        // Same as above, the other way round: the server has gone and the mode
        // is not free to follow yet. Ask again when it is.
        retryAfterCooldown();
      }
    } else if (!now.offline || autoSwitch) {
      // Offline by itself, or online with nothing to fall back to.
      retryReturn();
    }
  } finally {
    checking = false;
    if (again) {
      again = false;
      schedule();
    }
  }
}

/**
 * Is there anything downloaded to fall back to, and does the answer arrive?
 *
 * The question reaches SQLite, and a database that will not open answers with a
 * rejected promise rather than a `false`. Awaited bare, as it was, that
 * rejection walks out of `check`, past a `finally` that only resets the flag,
 * and into a `void` where nothing catches it: the fall to offline is abandoned
 * and nothing anywhere says so. It would fail that way every time, quietly,
 * which is the shape of the bug being chased here.
 *
 * A database that cannot be read is also, for this purpose, a library that
 * cannot be played, so `false` is the honest answer as well as the safe one.
 */
async function downloadsToFallBackTo(): Promise<boolean> {
  try {
    const any = await hasDownloads();
    if (!any) bump('offline · nothing downloaded to fall back to');
    return any;
  } catch {
    bump('offline · could not read the downloads');
    return false;
  }
}

/**
 * How long the app has to wait before falling to offline again.
 *
 * Two failed probes are already required, but nothing stopped the app from
 * falling and coming back and falling again on a server that answers every
 * other time. Each of those rounds writes what was browsed into the mirror and
 * then marks everything stale, so everything on screen is fetched again: on a
 * large library that is not free, and it happens with nobody touching anything.
 *
 * It gates the fall and not the return, and one gate is enough to bound the
 * flapping: a return only ever follows a fall, so at most one round can happen
 * per minute either way. Gating both was worse than useless. Being wrongly
 * offline costs the whole library and being wrongly online costs a spinner, and
 * a minute of the first, sitting there with the Wi-Fi visibly back on, is what
 * #122 turned out to be.
 *
 * A switch asked for by hand, from Settings, does not come through here and is
 * never held back.
 */
const MODE_COOLDOWN_MS = 60_000;
let lastModeSwitch = 0;

/** How long the mode still has to hold still. 0 when it is free to move. */
function cooldownLeft(): number {
  return Math.max(0, MODE_COOLDOWN_MS - (Date.now() - lastModeSwitch));
}

function canSwitchMode(): boolean {
  if (cooldownLeft() > 0) {
    // Counted, or fixing this would take the evidence with it: a report has to
    // still be able to say that the app wanted to flap and was not allowed to.
    // That count is what found #122: two failed probes, a fall to offline, a
    // probe answering a moment later, and this holding it back.
    bump('offline · switch held back');
    return false;
  }
  lastModeSwitch = Date.now();
  return true;
}

/**
 * Re-probes after a breather. The default is the one a Wi-Fi to data handoff
 * needs to settle; a wait that is being served out gives its own.
 */
function schedule(delayMs = 1500): void {
  if (debounce) clearTimeout(debounce);
  debounce = setTimeout(() => void check(), delayMs);
}

/**
 * The fall that was refused, asked for again once the mode is free to move.
 *
 * Held back used to mean dropped: the probe found nothing, the cooldown said
 * not yet, and nobody asked again until the network changed, which it was not
 * going to do because it had already changed. That is how a mode switch went
 * missing in #122, and the same hole was on the way back too before the return
 * stopped being gated at all.
 */
function retryAfterCooldown(): void {
  schedule(cooldownLeft() + 500);
}

/** Starts the watcher (idempotent; from the root layout, after hydration). */
export function initAutoUrl(): void {
  if (started) return;
  started = true;
  // Only for a change that can move where the server answers: another kind of
  // network, or going on or off it. Android also reports every change in a
  // network's capabilities (its bandwidth estimate, say), which on mobile data
  // is several a minute, and each of those used to cost a probe (#221).
  let last = '';
  Network.addNetworkStateListener((state) => {
    const key = `${state.type}|${state.isConnected}|${state.isInternetReachable}`;
    if (key === last) return;
    last = key;
    connected = state.isConnected !== false;
    returnTries = 0;
    schedule();
  });
  // And whenever the app is opened again, which is not the same event. What
  // makes a server unreachable can perfectly well happen while nobody is
  // looking —a VPN dropped, a tunnel that expired, a server rebooted— and none
  // of that changes the phone's network, so the listener above never fires and
  // nothing else asks either: the effects that probe on startup only run when
  // the app starts. That leaves an app whose process outlived the trip asking a
  // server that is not there: the spinner, and then the message saying it could
  // not be reached, with the downloads sitting right there (#122).
  AppState.addEventListener('change', (state) => {
    if (state !== 'active') return;
    returnTries = 0;
    schedule();
  });
  // A screen that could not reach the server: any of them, not only Home.
  queryClient.getQueryCache().subscribe((event) => {
    if (event.type !== 'updated' || event.action.type !== 'error' || wasDown) return;
    const { error } = event.action;
    if (error instanceof SubsonicRequestError && error.network && !useAuthStore.getState().offline) schedule();
  });
  // Initial check (when opening the app we may already not be at home).
  schedule();
}

/** Forces a probe now (e.g. when enabling switching in Settings). */
export function checkAutoUrlNow(): void {
  schedule();
}
