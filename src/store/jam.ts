/**
 * A Jam: several phones on the same Navidrome hearing the same song at the
 * same moment (#90). `lib/jam` has the format they talk in and why it goes
 * through hidden playlists; this is what runs it.
 *
 * One phone leads. It plays its own queue like always and publishes what is
 * sounding and what comes next; the others load the same songs from the
 * server and keep to that clock, so the sound itself never goes from phone to
 * phone. What a follower does (a vote, a song, a skip where it may) is a
 * request in its own playlist, which the leader reads and applies.
 *
 * Timers stop with the app in the background, the player's heartbeat does not
 * while something sounds: `tick` runs off both, and off a native beat when the
 * music is paused.
 */
import { create } from 'zustand';

import {
  createPlaylist,
  deletePlaylist,
  ERR_NOT_FOUND,
  getJamLists,
  getPlaylist,
  getSong,
  reorderPlaylist,
  type Playlist,
  type Song,
  type SubsonicAuth,
  SubsonicRequestError,
  writeJamList,
} from '@/api/subsonic';
import { tg } from '@/i18n';
import { startBeat } from '@/lib/backgroundBeat';
import {
  ALIVE_MS,
  byVotes,
  type ClockSample,
  clockOffset,
  comingUp,
  correctionRate,
  expectedAt,
  findRooms,
  heirs,
  type JamAdd,
  type JamCommand,
  type JamControl,
  type JamMember,
  type JamReaction,
  type JamRequest,
  type JamSong,
  type JamState,
  listName,
  newCode,
  newKey,
  NEXT_MAX,
  parseListName,
  parsePost,
  parseState,
  REACTION_MS,
  type Room,
  serverTime,
  takeOverAfter,
  targetPosition,
  writePost,
  writeState,
} from '@/lib/jam';
import { asJam, jamBeat, setJamGate } from '@/lib/jamGate';
import { deleteItem, getItem, setItem } from '@/lib/storage';
import { useAuthStore } from './auth';
import { currentSong, jamDeck, usePlayerStore } from './player';
import { useToast } from './toast';

/** How often the leader reads the others, and the others the leader. */
const READ_MS = 1500;
/** The leader's, where anybody can skip and somebody may be waiting on it. */
const READ_FAST_MS = 1000;
/** Silent this long, it is worth looking whether another phone leads by now. */
const LOOK_AROUND_MS = 45_000;
/** A request that was not answered by then is not shown as on its way. */
const WAIT_MS = 8000;
/** Every playlist of the server at once, which is how newcomers are found. */
const READ_ALL_MS = 9000;
/** The same while alone or with many, when it is not worth asking one by one. */
const READ_ALL_SOON_MS = 3000;
const ONE_BY_ONE_MAX = 5;
/** No answer after this long: timers are stopped in the background, and with
 *  them the deadline of a request that hangs. */
const HUNG_MS = 20_000;
/** Without a network this long, it is over. Less is a tunnel or a lift. */
const NO_NETWORK_MS = 2 * 60_000;
/** Said again even with nothing new: it is how a phone is known to be there. */
const HEARTBEAT_MS = 10_000;
/** A leader this silent is not coming back: playing, and paused in a pocket. */
const LOST_MS = 5 * 60_000;
const LOST_PAUSED_MS = 30 * 60_000;
/** How far the leader may drift from what it published before saying so. */
const DRIFT_SEC = 0.05;
/** The same casting, where the position is only known roughly. */
const DRIFT_CAST_SEC = 1.5;
/** Behind by more than this it jumps: a slow correction would take too long. */
const JUMP_SEC = 0.7;
/** Right after a skip or a pause, where one more small jump is not heard. */
const JUMP_FRESH_SEC = 0.3;
/** The same after jumping twice in a row, where jumping is not helping. */
const JUMP_AGAIN_SEC = 3;
/** Long enough since the last jump for it not to count any more. */
const JUMP_FORGET_MS = 15_000;
/** After a load or a jump the player needs a moment before it can be judged. */
const SETTLE_MS = 2000;
/** Close to a change of song each phone makes it on its own. */
const BOUNDARY_SEC = 4;
/** The new leader has this long to take over before the old one carries on. */
const HANDOVER_MS = 15_000;
const SAMPLE_MAX_AGE = 10 * 60_000;
/** A whole album at once would push out everybody else's songs. */
const ADD_MAX = 20;
/** Whose playlist to clean up if the app dies in the middle of one. */
const OWN_LIST_KEY = 'resonus.jamList';
const DELAY_KEY = 'resonus.jamDelay';
/** Of what this phone's speaker can be told to make up for, either way. */
export const DELAY_MAX = 600;
/** An own list left by an app that died is the others' way to go on: kept
 *  until one of them has had time to take over. */
const LEFT_BEHIND_MS = 10 * 60_000;

export interface JamOptions {
  open: boolean;
  add: JamAdd;
  ctl: JamControl;
}

/** A reaction on its way up the cover. */
export interface JamFloat {
  id: string;
  which: number;
  user: string;
}

interface JamStore {
  role: 'off' | 'lead' | 'guest';
  /** Starting or joining. */
  busy: boolean;
  code: string;
  /** This phone's own key, to find itself among the members. */
  key: string;
  state: JamState | null;
  /** The songs of the Jam, by id; null for one this account cannot reach. */
  songs: Record<string, Song | null>;
  /** What this phone voted for. */
  votes: string[];
  /** Paused here while the others go on. */
  paused: boolean;
  /** In somebody's Jam without sound: this phone only adds, votes and asks. */
  remote: boolean;
  options: JamOptions;
  /** What was asked of the leader and has not happened yet. */
  waiting: JamCommand | null;
  floats: JamFloat[];
  /** How late this phone's speaker sounds (Bluetooth), which only an ear can tell. */
  delayMs: number;
  setDelay: (ms: number) => void;
  react: (which: number) => void;
  floated: (id: string) => void;
  /** Leaves with somebody else leading. */
  passOn: () => Promise<void>;
  start: (options: JamOptions) => Promise<boolean>;
  /** Null when it went in, else why not. */
  join: (code: string, remote?: boolean) => Promise<string | null>;
  setRemote: (remote: boolean) => void;
  leave: () => Promise<void>;
  setOptions: (options: Partial<JamOptions>) => void;
  vote: (id: string) => void;
  answer: (id: string, by: string, yes: boolean) => void;
  remove: (user: string) => void;
  handOver: (key: string) => Promise<void>;
  catchUp: () => void;
}

interface Me {
  auth: SubsonicAuth;
  code: string;
  key: string;
  list: string;
}

let me: Me | null = null;
/** Brings this phone's own queue back; none for the phone that started it. */
let goBack: (() => Promise<void>) | null = null;
let timer: ReturnType<typeof setInterval> | null = null;
let unsubscribe: (() => void) | null = null;

let samples: (ClockSample & { at: number })[] = [];
let lastWrite = { sent: 0, got: 0 };
let writing: Promise<void> | null = null;
let writingSince = 0;
let writeAgain = false;
let reading: object | null = null;
let lastRead = 0;
let lastReadAll = 0;
let offlineSince = 0;
let stopBeat: (() => void) | null = null;
let lastTick = 0;

// Leading.
let published: JamState | null = null;
let term = 1;
let members: JamMember[] = [];
/** The last request dealt with of every phone that has been here. */
let acks = new Map<string, number>();
let addedBy = new Map<string, string>();
let tally = new Map<string, number>();
let pending: [string, string][] = [];
let out: string[] = [];
let reacts: JamReaction[] = [];

// Following.
let leaderList = '';
/** The leader's playlist as it was last seen written, in the server's clock. */
let leaderSeen = 0;
let asks: JamRequest[] = [];
let asked = 0;
let wantPlaying: boolean | null = null;
let loading = false;
let settleUntil = 0;
let stoppedAt = 0;
let correcting = false;
/** What the player shows was never loaded, after being a remote. */
let unloaded = false;
let jumps = { song: '', n: 0, at: 0 };
/** How long a jump takes to sound on this phone, learnt from the last one. */
let seekLead = 0.2;
let judgeSeek = false;
/** The leader has just skipped, paused or gone on. */
let fresh = false;
/** Handed the lead over at this moment, and the new leader has not spoken. */
let handedAt = 0;

let ownReacts: { n: number; which: number; at: number }[] = [];
let reacted = 0;
/** The last reaction shown of every phone. */
let shown = new Map<string, number>();
let waitingSince = 0;

const toast = (text: string) => useToast.getState().show(text);

/** Now, by the server's clock: the only one every phone can see. */
export function jamNow(): number {
  return Date.now() + clockOffset(samples);
}

/** How somebody is called on screen; who signs in with an address, by what is before the @. */
export function jamName(user: string): string {
  const name = user.indexOf('@') > 0 ? user.slice(0, user.indexOf('@')) : user;
  return name ? name[0].toUpperCase() + name.slice(1) : '';
}

export function leaderOf(state: JamState | null): JamMember | undefined {
  return state?.members.find((m) => m.key === state.lead);
}

/** Whether a Jam can be had with this profile: it lives on Navidrome's playlists. */
export function jamAvailable(auth: SubsonicAuth | null, offline: boolean): boolean {
  return !!auth && !offline && auth.serverType === 'navidrome';
}

/** Only what the server has: a station or a podcast is not there for the rest. */
const shareable = (s: Song | null | undefined): s is Song => !!s && !s.url;

function lengthOf(id: string): number | undefined {
  return useJam.getState().songs[id]?.duration;
}

// ── Writing and reading ─────────────────────────────────────────────────────

function ownText(): string {
  const s = useJam.getState();
  if (s.role === 'lead' || handedAt) return writeState(published!);
  ownReacts = ownReacts.filter((x) => Date.now() - x.at < REACTION_MS);
  return writePost({
    votes: s.votes,
    asks,
    paused: s.paused || s.remote || undefined,
    remote: s.remote || undefined,
    reacts: ownReacts.length > 0 ? ownReacts.map((x) => [x.n, x.which]) : undefined,
  });
}

/** Writes this phone's playlist. One at a time: a change meanwhile goes after. */
function push(): Promise<void> {
  if (writing) {
    writeAgain = true;
    return writing;
  }
  const mine = me;
  if (!mine) return Promise.resolve();
  writingSince = Date.now();
  let turn: Promise<void> | null = null;
  turn = (async () => {
    do {
      writeAgain = false;
      if (useJam.getState().role === 'lead' && !handedAt) compose();
      const sent = Date.now();
      try {
        await writeJamList(mine.auth, mine.list, ownText());
        lastWrite = { sent, got: Date.now() };
      } catch {
        // The next heartbeat says it again.
        lastWrite = { sent: 0, got: Date.now() };
      }
    } while (writeAgain && me === mine && writing === turn);
  })().finally(() => {
    if (writing === turn) writing = null;
  });
  writing = turn;
  return turn;
}

/**
 * The server stamps every write with its time, which makes each one a look at
 * its clock. Only good if nothing else was written since.
 */
function learnClock(write: typeof lastWrite, changed: string | undefined) {
  const server = serverTime(changed);
  if (!server || !write.sent || writing || write !== lastWrite) return;
  const now = Date.now();
  samples = samples.filter((s) => now - s.at < SAMPLE_MAX_AGE && s.sent !== write.sent);
  samples.push({ sent: write.sent, got: write.got, server, at: now });
}

/** A few looks at the clock before starting, so the first second is right. */
async function learnClockWell(mine: Me): Promise<void> {
  for (let i = 0; i < 4 && me === mine; i++) {
    await push();
    const write = lastWrite;
    const { playlist } = await getPlaylist(mine.auth, mine.list);
    learnClock(write, playlist.changed);
  }
}

// ── Leading ─────────────────────────────────────────────────────────────────

/** What is coming out of this phone's speaker, which is what the others match. */
function heard(): number {
  const p = usePlayerStore.getState();
  const late = p.isPlaying ? useJam.getState().delayMs / 1000 : 0;
  return (jamDeck.position() ?? p.positionSec) - late;
}

function compose(): JamState {
  const p = usePlayerStore.getState();
  const s = useJam.getState();
  const here = currentSong(p);
  const cur = shareable(here) ? here : null;
  const ahead = comingUp(p.queue, p.index, p.repeat).filter(shareable);
  reacts = reacts.filter((x) => jamNow() - x[3] < REACTION_MS).slice(-12);
  const entry = (song: Song): JamSong => [song.id, addedBy.get(song.id) ?? '', tally.get(song.id) ?? 0];
  const state: JamState = {
    v: 1,
    lead: me!.key,
    term,
    ...s.options,
    cur: cur && entry(cur),
    playing: !!cur && p.isPlaying,
    pos: Math.round(heard() * 1000) / 1000,
    at: Math.round(jamNow()),
    speed: p.speed,
    dur: p.durationSec > 0 ? Math.round(p.durationSec * 1000) / 1000 : undefined,
    next: ahead.slice(0, NEXT_MAX).map(entry),
    total: ahead.length,
    members,
    pending,
    out: out.length > 0 ? out : undefined,
    reacts: reacts.length > 0 ? reacts : undefined,
  };
  published = state;
  const songs = { ...s.songs };
  for (const song of cur ? [cur, ...ahead.slice(0, NEXT_MAX)] : ahead.slice(0, NEXT_MAX)) songs[song.id] = song;
  useJam.setState({ state, songs });
  return state;
}

/** Whether what sounds here is no longer what the others were told. */
function drifted(): boolean {
  if (!published) return true;
  const p = usePlayerStore.getState();
  const here = currentSong(p);
  if ((shareable(here) ? here.id : null) !== (published.cur?.[0] ?? null)) return true;
  if (published.cur && p.isPlaying !== published.playing) return true;
  return Math.abs(heard() - targetPosition(published, jamNow())) > (jamDeck.casting() ? DRIFT_CAST_SEC : DRIFT_SEC);
}

/** One phone's playlist; null once it has left and taken it along. */
async function readList(auth: SubsonicAuth, id: string): Promise<Playlist | null> {
  try {
    return (await getPlaylist(auth, id)).playlist;
  } catch (e) {
    if (e instanceof SubsonicRequestError && e.code === ERR_NOT_FOUND) return null;
    throw e;
  }
}

async function readAsLeader(mine: Me) {
  const write = lastWrite;
  const quiet = !writing;
  const leading = () => me === mine && useJam.getState().role === 'lead' && !handedAt;
  const others = members.slice(1);
  const few = others.length > 0 && others.length <= ONE_BY_ONE_MAX;
  const all = Date.now() - lastReadAll >= (few ? READ_ALL_MS : READ_ALL_SOON_MS) - 100;
  if (!all && !few) return;
  const lists = all
    ? await getJamLists(mine.auth)
    : (await Promise.all(others.map((m) => readList(mine.auth, m.list)))).filter((p) => p !== null);
  if (!leading()) return;
  if (all) {
    lastReadAll = Date.now();
    const own = lists.find((p) => p.id === mine.list);
    if (!own) {
      toast(tg('The Jam has ended'));
      void useJam.getState().leave();
      return;
    }
    if (quiet) learnClock(write, own.changed);
  }

  const now = jamNow();
  const seen: JamMember[] = [members[0]];
  const votes = new Map<string, number>();
  const count = (ids: string[]) => {
    for (const id of new Set(ids)) votes.set(id, (votes.get(id) ?? 0) + 1);
  };
  count(useJam.getState().votes);
  let changed = false;
  for (const p of lists) {
    const at = parseListName(p.name);
    if (at?.code !== mine.code || at.key === mine.key) continue;
    const user = p.owner ?? '';
    if (out.includes(user) || now - serverTime(p.changed) > ALIVE_MS) continue;
    const known = members.find((m) => m.key === at.key);
    const post = parsePost(p.comment);
    if (!post) {
      const other = parseState(p.comment);
      if (other?.lead === at.key && (other.term > term || (other.term === term && at.key < mine.key))) {
        // This phone was out of reach and another took over: it leads now. Two
        // that did at once: the lower key stays.
        stepDown(p.id);
        void push();
        return;
      }
      // The one who led before, until it hears that this phone does now.
      if (known) seen.push(known);
      continue;
    }
    // Not again for one that was out of reach for a while.
    if (!known && !acks.has(at.key)) toast(tg('{name} joined the Jam', { name: jamName(user) }));
    let ack = Math.max(known?.ack ?? 0, acks.get(at.key) ?? 0);
    acks.set(at.key, ack);
    for (const ask of [...post.asks].sort((a, b) => a.n - b.n)) {
      if (ask.n <= ack) continue;
      // With no answer from the server it is left for the next look, along
      // with what was asked after it.
      if (!(await attend(mine, user, ask).then(() => true, () => false))) break;
      if (!leading()) return;
      ack = ask.n;
      acks.set(at.key, ack);
    }
    count(post.votes);
    for (const [n, which] of post.reacts ?? []) {
      if (!float(at.key, n, which, user)) continue;
      reacts.push([at.key, n, which, Math.round(now)]);
      changed = true;
    }
    seen.push({ key: at.key, user, list: p.id, ack, paused: post.paused, remote: post.remote });
  }
  if (JSON.stringify(seen) !== JSON.stringify(members)) changed = true;
  members = seen.filter((m) => m.key === mine.key || !out.includes(m.user));
  if (JSON.stringify([...votes].sort()) !== JSON.stringify([...tally].sort())) changed = true;
  tally = votes;
  if (sortQueue() || changed) void push();
}

/** From leading to following whoever writes `list`. The queue stays this phone's. */
function stepDown(list: string) {
  const p = usePlayerStore.getState();
  leaderList = list;
  leaderSeen = jamNow();
  wantPlaying = p.isPlaying;
  asked = Math.max(asked, members[0]?.ack ?? 0);
  useJam.setState({ role: 'guest' });
  usePlayerStore.setState({ repeat: 'off', shuffle: false, originalQueue: null });
  setGate();
}

/** Shows somebody's reaction, once. False when it had been already. */
function float(key: string, n: number, which: number, user: string): boolean {
  if ((shown.get(key) ?? 0) >= n) return false;
  shown.set(key, n);
  useJam.setState((s) => ({ floats: [...s.floats, { id: `${key}:${n}`, which, user }].slice(-12) }));
  return true;
}

async function attend(mine: Me, user: string, ask: JamRequest) {
  const { options } = useJam.getState();
  if ('add' in ask) {
    if (options.add === 'me') return;
    const song = await getSong(mine.auth, ask.add).catch((e: unknown) => {
      if (e instanceof SubsonicRequestError && e.network) throw e;
      return null;
    });
    if (!shareable(song) || me !== mine) return;
    useJam.setState((s) => ({ songs: { ...s.songs, [song.id]: song } }));
    // On its way already: the vote that comes with asking is all it needs.
    if (isComing(song.id)) return;
    if (options.add === 'ask') {
      if (pending.length < 10 && !pending.some(([id]) => id === song.id)) pending = [...pending, [song.id, user]];
      toast(tg('{name} wants to add “{title}”', { name: jamName(user), title: song.title }));
      return;
    }
    addSong(song, user);
    return;
  }
  if (options.ctl !== 'all') return;
  const p = usePlayerStore.getState();
  if (ask.cmd === 'next') p.next();
  else if (ask.cmd === 'previous') p.previous();
  else if (ask.cmd === 'seek') p.seekTo(Number(ask.sec));
  else if (p.isPlaying !== (ask.cmd === 'play')) p.toggle();
}

function isComing(id: string): boolean {
  const { queue, index } = usePlayerStore.getState();
  return queue.slice(index + 1).some((s) => s.id === id);
}

/** Into the leader's queue, once: a second request for it is only a vote. */
function addSong(song: Song, user: string) {
  if (isComing(song.id)) return;
  addedBy.set(song.id, user);
  const p = usePlayerStore.getState();
  // The queue had run out and everybody was waiting in silence: on with this.
  const over =
    !p.isPlaying && p.index === p.queue.length - 1 && p.durationSec > 0 && p.durationSec - p.positionSec < 1;
  p.addToQueue(song);
  if (over) p.jumpTo(p.index + 1);
}

/** The voted ones first. True when that moved something. */
function sortQueue(): boolean {
  const { queue, index } = usePlayerStore.getState();
  const ahead = queue.slice(index + 1);
  const sorted = byVotes(ahead, (id) => tally.get(id) ?? 0);
  if (sorted.every((s, i) => s === ahead[i])) return false;
  usePlayerStore.setState({ queue: [...queue.slice(0, index + 1), ...sorted], queuedCount: 0 });
  return true;
}

// ── Following ───────────────────────────────────────────────────────────────

async function readAsGuest(mine: Me) {
  const list = await readList(mine.auth, leaderList);
  let state = parseState(list?.comment);
  if (state) leaderSeen = serverTime(list?.changed);
  if (me !== mine || useJam.getState().role !== 'guest') return;
  if (handedAt && (!state || state.lead === mine.key || state.term < term)) {
    if (Date.now() - handedAt > HANDOVER_MS) takeLead(term + 1, members);
    return;
  }
  if (!state || jamNow() - leaderSeen > LOOK_AROUND_MS) {
    const room: Room | undefined = findRooms(await getJamLists(mine.auth)).find((r) => r.code === mine.code);
    if (me !== mine || useJam.getState().role !== 'guest') return;
    // An older one is what somebody who vanished left behind: theirs is over.
    if (!room || room.state.term < (useJam.getState().state?.term ?? 0)) return ended(tg('The Jam has ended'));
    leaderList = room.list;
    leaderSeen = room.changed;
    state = room.state;
  }
  const silent = jamNow() - leaderSeen;
  if (silent > (state.playing ? LOST_MS : LOST_PAUSED_MS)) return ended(tg('The Jam has ended'));
  if (state.lead !== mine.key && !state.out?.includes(mine.auth.username)) {
    const wait = takeOverAfter(state, mine.key);
    if (wait !== null && silent > wait) {
      const gone = state.lead;
      inherit({ ...state, term: state.term + 1, members: state.members.filter((m) => m.key !== gone) });
      return;
    }
  }
  await hear(mine, state);
}

/** Leads from here on, with everything as the last leader had it. */
function inherit(state: JamState, rest: Song[] = []) {
  if (useJam.getState().paused) useJam.getState().catchUp();
  // Handed to a remote by a version that does not know of them.
  if (useJam.getState().remote) {
    useJam.setState({ remote: false });
    const songs = [state.cur, ...state.next].flatMap((x) => (x && useJam.getState().songs[x[0]]) || []);
    if (songs.length > 0) void loadSong(songs, state.playing);
  }
  pending = state.pending;
  out = state.out ?? [];
  for (const [id, by] of [...(state.cur ? [state.cur] : []), ...state.next]) if (by) addedBy.set(id, by);
  tally = new Map(state.next.map(([id, , n]) => [id, n]));
  takeLead(state.term, state.members, rest);
  toast(tg('You lead the Jam now'));
}

/** Whether the leader is elsewhere than it would be by just playing on. */
function moved(before: JamState | null, now: JamState): boolean {
  if (!before || before.playing !== now.playing) return true;
  const at = jamNow();
  return Math.abs(expectedAt(before, at, lengthOf).pos - expectedAt(now, at, lengthOf).pos) > 0.5;
}

/** Takes in what the leader published. */
async function hear(mine: Me, state: JamState) {
  if (state.out?.includes(mine.auth.username)) return ended(tg('You were removed from the Jam'));
  if (state.lead === mine.key) {
    // Handed to this phone. What did not fit in the message is in the list.
    const rest = await getPlaylist(mine.auth, leaderList)
      .then((r) => r.songs)
      .catch(() => []);
    if (me !== mine) return;
    inherit(state, rest);
    return;
  }
  const leader = leaderOf(state);
  // Somebody else leads now: this list only says so, theirs is the one to read.
  if (leader && leader.list !== leaderList) leaderList = leader.list;
  if (handedAt) {
    handedAt = 0;
    void push();
  }
  term = state.term;
  members = state.members;
  const ack = state.members.find((m) => m.key === mine.key)?.ack ?? 0;
  asks = asks.filter((a) => a.n > ack);
  if (useJam.getState().waiting && !asks.some((a) => 'cmd' in a)) useJam.setState({ waiting: null });
  for (const [key, n, which, at] of state.reacts ?? []) {
    if (key === mine.key || jamNow() - at > REACTION_MS) continue;
    float(key, n, which, state.members.find((m) => m.key === key)?.user ?? '');
  }
  const led = useJam.getState().state;
  if (led && led.lead !== state.lead && leader) toast(tg('{name} leads the Jam now', { name: jamName(leader.user) }));
  // A vote is spent once its song sounds, or when it is not coming after all.
  const coming = new Set([...state.next, ...state.pending].map(([id]) => id));
  for (const a of asks) if ('add' in a) coming.add(a.add);
  const whole = state.total <= state.next.length;
  const votes = useJam.getState().votes.filter((id) => id !== state.cur?.[0] && (!whole || coming.has(id)));
  if (moved(useJam.getState().state, state)) {
    // The leader skipped, paused or went on: getting there is not a failed try
    // of this phone's, nor says how long a jump takes on it.
    jumps = { song: '', n: 0, at: 0 };
    judgeSeek = false;
    fresh = true;
  }
  const { open, add, ctl } = state;
  useJam.setState({ state, options: { open, add, ctl }, ...(votes.length !== useJam.getState().votes.length ? { votes } : {}) });
  void fetchSongs(mine, state);
  follow();
}

let fetching = false;
async function fetchSongs(mine: Me, state: JamState) {
  if (fetching) return;
  fetching = true;
  try {
    const wanted = [state.cur, ...state.next, ...state.pending].flatMap((x) => (x ? [x[0]] : []));
    const missing = [...new Set(wanted)].filter((id) => !(id in useJam.getState().songs));
    for (let i = 0; i < missing.length && me === mine; i += 4) {
      const got = await Promise.all(
        missing.slice(i, i + 4).map(async (id) => [id, await getSong(mine.auth, id).catch(() => undefined)] as const),
      );
      if (me !== mine) return;
      // Undefined is no answer, asked again; null is a song not there for us.
      const add = Object.fromEntries(got.filter(([, song]) => song !== undefined)) as Record<string, Song | null>;
      useJam.setState((s) => ({ songs: { ...s.songs, ...add } }));
      follow();
    }
  } finally {
    fetching = false;
  }
}

/** Keeps this player where the Jam is. Runs every second and on every change. */
function follow() {
  const { state, songs, paused, remote, role } = useJam.getState();
  if (role !== 'guest' || !state || loading || handedAt) return;
  const p = usePlayerStore.getState();
  if (remote) {
    // Made to sound from outside the Jam (a speaker, the car): it listens now.
    if (p.isPlaying) useJam.getState().setRemote(false);
    else showOnly(state, songs);
    return;
  }
  if (paused) {
    // Played from the notification or the headphones: that is coming back.
    if (p.isPlaying) useJam.getState().catchUp();
    return;
  }
  const line = state.cur ? [state.cur, ...state.next] : [];
  const { i, pos } = expectedAt(state, jamNow(), lengthOf);
  const song = line[i] && songs[line[i][0]];
  if (!song) {
    if (p.isPlaying) asJam(() => p.toggle());
    wantPlaying = false;
    return;
  }
  const upcoming = line.slice(i + 1).flatMap(([id]) => songs[id] ?? []);
  const here = currentSong(p);
  if (p.sleepAtSongEnd && state.playing && wantPlaying && !p.isPlaying && !p.isBuffering) {
    // The sleep timer stopped it here, and the next song is not to undo that.
    pauseHere();
    return;
  }
  if (unloaded || here?.id !== song.id) {
    if (here && state.playing && p.isPlaying) {
      // A change of song, which each phone gets to within a moment of the
      // others: this one is about to, or already did.
      const left = p.durationSec - p.positionSec;
      if (line[i + 1]?.[0] === here.id && (song.duration ?? 0) - pos < BOUNDARY_SEC) return;
      if (pos < BOUNDARY_SEC && left < BOUNDARY_SEC && p.queue[p.index + 1]?.id === song.id) return;
    }
    void loadSong([song, ...upcoming], state.playing);
    return;
  }

  const ahead = p.queue.slice(p.index + 1);
  if (ahead.length !== upcoming.length || ahead.some((s, n) => s.id !== upcoming[n].id)) {
    usePlayerStore.setState({ queue: [...p.queue.slice(0, p.index + 1), ...upcoming] });
  }
  if (p.speed !== state.speed) {
    usePlayerStore.setState({ speed: state.speed });
    jamDeck.nudge(1);
  }

  if (!state.playing) {
    if (p.isPlaying) asJam(() => p.toggle());
    wantPlaying = false;
    const at = jamDeck.position();
    if (at !== null && Math.abs(at - pos) > 0.5 && Date.now() > settleUntil) jump(pos);
    return;
  }
  if (!wantPlaying) {
    wantPlaying = true;
    stoppedAt = 0;
    if (!p.isPlaying) asJam(() => p.toggle());
    settleUntil = Date.now() + 500;
    return;
  }
  if (!p.isPlaying && !p.isBuffering) {
    // Stopped by something here: the headphones, a call, the sleep timer. Not
    // the end of the song, where it stops for a moment on its own.
    if (p.durationSec - (jamDeck.position() ?? p.positionSec) < 1) return;
    if (!stoppedAt) stoppedAt = Date.now();
    else if (Date.now() - stoppedAt > 1200) pauseHere();
    return;
  }
  stoppedAt = 0;
  correct(song.id);
}

/** A remote's player: what the Jam plays and where it is, with nothing loaded. */
function showOnly(state: JamState, songs: Record<string, Song | null>) {
  const line = state.cur ? [state.cur, ...state.next] : [];
  const { i, pos } = expectedAt(state, jamNow(), lengthOf);
  const queue = line.slice(i).flatMap(([id]) => songs[id] ?? []);
  if (line[i] && queue[0]?.id !== line[i][0]) return; // not known yet
  const p = usePlayerStore.getState();
  const same = p.queue.length === queue.length && p.queue.every((s, n) => s.id === queue[n].id);
  if (!same) jamDeck.show(queue, pos, tg("{name}'s Jam", { name: leaderName() }));
  else if (Math.abs(p.positionSec - pos) > 0.2) usePlayerStore.setState({ positionSec: pos });
}

function correct(id: string) {
  if (Date.now() < settleUntil) return;
  const { state } = useJam.getState();
  const at = jamDeck.position();
  if (at === null || !state) return;
  const off = expectedAt(state, jamNow(), lengthOf).pos + useJam.getState().delayMs / 1000 - at;
  // The same song twice in a row, and this phone is still in (or already on)
  // the other time: the end of it puts that right, a jump would not.
  const { durationSec } = usePlayerStore.getState();
  if (durationSec > 2 * BOUNDARY_SEC && Math.abs(off) > durationSec - BOUNDARY_SEC) return;
  if (judgeSeek) {
    judgeSeek = false;
    if (Math.abs(off) < 3) seekLead = Math.min(3, Math.max(0, seekLead + off));
  }
  if (jumps.song !== id || Date.now() - jumps.at > JUMP_FORGET_MS) jumps = { song: id, n: 0, at: 0 };
  const limit = fresh ? JUMP_FRESH_SEC : jumps.n < 2 ? JUMP_SEC : JUMP_AGAIN_SEC;
  fresh = false;
  if (Math.abs(off) > limit) {
    jumps = { song: id, n: jumps.n + 1, at: Date.now() };
    jump(at + off + seekLead);
    judgeSeek = true;
    return;
  }
  const rate = correctionRate(off, correcting);
  if (rate !== 1 || correcting) jamDeck.nudge(rate);
  correcting = rate !== 1;
}

function jump(sec: number) {
  if (correcting) jamDeck.nudge(1);
  correcting = false;
  judgeSeek = false;
  jamDeck.seek(sec);
  settleUntil = Date.now() + SETTLE_MS;
}

async function loadSong(songs: Song[], playing: boolean) {
  const mine = me;
  loading = true;
  unloaded = false;
  correcting = false;
  stoppedAt = 0;
  try {
    const ok = await jamDeck.load(songs, playing, tg("{name}'s Jam", { name: leaderName() }));
    if (me !== mine || !ok) return;
    wantPlaying = playing;
    const { state } = useJam.getState();
    if (!state) return;
    const { pos } = expectedAt(state, jamNow(), lengthOf);
    settleUntil = Date.now() + SETTLE_MS;
    // The first second is left to the slow correction: no cut in the intro.
    if (pos > 1) {
      jamDeck.seek(pos + (playing ? seekLead + useJam.getState().delayMs / 1000 : 0));
      judgeSeek = playing;
    }
  } finally {
    loading = false;
  }
}

function leaderName(): string {
  return jamName(leaderOf(useJam.getState().state)?.user ?? '');
}

/** This phone only: the others go on. */
function pauseHere() {
  const p = usePlayerStore.getState();
  if (p.isPlaying) asJam(() => p.toggle());
  wantPlaying = null;
  stoppedAt = 0;
  if (correcting) jamDeck.nudge(1);
  correcting = false;
  useJam.setState({ paused: true });
  void push();
}

function ask(request: { add: string } | { cmd: JamCommand; sec?: number }) {
  asks = [...asks, { n: ++asked, ...request }];
}

/** Something this phone may not do itself: said to be on its way, and looked
 *  for more often until it happens. */
function command(cmd: JamCommand, sec?: number) {
  ask({ cmd, sec });
  waitingSince = Date.now();
  useJam.setState({ waiting: cmd });
  void push().finally(hurry);
}

let hurrying = false;
function hurry() {
  if (hurrying) return;
  hurrying = true;
  const mine = me;
  const look = () => {
    if (me !== mine || !mine || !useJam.getState().waiting) {
      hurrying = false;
      return;
    }
    if (Date.now() - waitingSince > WAIT_MS) useJam.setState({ waiting: null });
    if (!reading) read(mine);
    setTimeout(look, 500);
  };
  setTimeout(look, 300);
}

const guest = {
  add(songs: Song[]) {
    const { state } = useJam.getState();
    const some = songs.filter(shareable).slice(0, ADD_MAX);
    if (!state || some.length === 0) return;
    const name = leaderName();
    // After what the caller says, which takes it for the phone's own queue.
    const say = (text: string) => setTimeout(() => toast(text), 0);
    if (state.add === 'me') {
      say(tg('Only {name} can add songs to this Jam', { name }));
      return;
    }
    for (const song of some) ask({ add: song.id });
    useJam.setState((s) => ({
      songs: { ...s.songs, ...Object.fromEntries(some.map((x) => [x.id, x])) },
      // Asking for a song is wanting to hear it.
      votes: [...new Set([...s.votes, ...some.map((x) => x.id)])],
    }));
    say(
      state.add === 'ask'
        ? tg('Asked {name} to add it', { name })
        : some.length === 1
          ? tg('“{title}” added to the Jam', { title: some[0].title })
          : tg('{count} songs added to the Jam', { count: some.length }),
    );
    void push();
  },
  toggle() {
    const { state, paused, remote } = useJam.getState();
    if (!state) return;
    if (remote && state.ctl !== 'all') return guest.blocked();
    if (paused) return useJam.getState().catchUp();
    if (state.ctl === 'all') {
      command(state.playing ? 'pause' : 'play');
      return;
    }
    if (!state.playing) toast(tg('{name} has paused the Jam', { name: leaderName() }));
    else pauseHere();
  },
  command(cmd: JamCommand, sec?: number) {
    const { state } = useJam.getState();
    if (state?.ctl !== 'all') return guest.blocked();
    command(cmd, sec);
  },
  blocked() {
    toast(tg('{name} controls this Jam', { name: leaderName() }));
  },
};

// ── Both ────────────────────────────────────────────────────────────────────

function setGate() {
  const role = useJam.getState().role;
  setJamGate(
    role === 'off'
      ? null
      : {
          follower: role === 'guest' ? guest : null,
          beat: () => {
            if (Date.now() - lastTick > 900) tick();
          },
          kept: () => {
            if (role !== 'lead') return [];
            const { queue, index } = usePlayerStore.getState();
            return queue.slice(index + 1).filter((s) => addedBy.get(s.id) && addedBy.get(s.id) !== me?.auth.username);
          },
        },
  );
  beatWhilePaused();
}

/** Asks the server how the others are. */
function read(mine: Me) {
  const turn = {};
  reading = turn;
  lastRead = Date.now();
  (useJam.getState().role === 'lead' ? readAsLeader(mine) : readAsGuest(mine))
    // No answer: it goes on from what it knew, and asks again.
    .catch(() => {})
    .finally(() => {
      if (reading === turn) reading = null;
    });
}

function tick() {
  const mine = me;
  if (!mine) return;
  lastTick = Date.now();
  const { role } = useJam.getState();
  if (role === 'off') return; // still joining
  if (offlineSince) {
    if (Date.now() - offlineSince > NO_NETWORK_MS) return ended(tg('The Jam has ended'));
    if (role === 'guest') follow();
    return;
  }
  if (role === 'guest') follow();
  if (writing && Date.now() - writingSince > HUNG_MS) writing = null;
  if (reading && Date.now() - lastRead > HUNG_MS) reading = null;
  const every = role === 'lead' && useJam.getState().options.ctl === 'all' ? READ_FAST_MS : READ_MS;
  if (!reading && Date.now() - lastRead >= every - 100) read(mine);
  const said = Date.now() - lastWrite.got;
  if (role === 'lead' ? said > HEARTBEAT_MS || (said > 1500 && drifted()) : said > HEARTBEAT_MS) {
    void push().then(async () => {
      if (role !== 'guest' || me !== mine) return;
      const write = lastWrite;
      const { playlist } = await getPlaylist(mine.auth, mine.list);
      learnClock(write, playlist.changed);
    }).catch(() => {});
  }
}

/** Paused, nothing would reach this phone in the background without it. */
function beatWhilePaused() {
  // A remote in a pocket has nothing to keep up with: it catches up when opened.
  const { role, remote } = useJam.getState();
  const need = role !== 'off' && !remote && !usePlayerStore.getState().isPlaying;
  if (need === !!stopBeat) return;
  stopBeat?.();
  stopBeat = need ? startBeat(jamBeat, READ_MS, LOST_PAUSED_MS + 60_000) : null;
}

let saying = false;
/** Once the change is done, so one made in several steps is said once. Not on
 *  a timer: those stop in the background. */
function saySoon() {
  if (saying) return;
  saying = true;
  void Promise.resolve().then(() => {
    saying = false;
    void push();
  });
}

/** The leader's player moved: said at once, not at the next look. */
function onPlayer(st: ReturnType<typeof usePlayerStore.getState>, prev: typeof st) {
  if (st.isPlaying !== prev.isPlaying) beatWhilePaused();
  if (useJam.getState().role !== 'lead' || !me) return;
  const moved =
    st.isPlaying !== prev.isPlaying ||
    st.queue !== prev.queue ||
    st.index !== prev.index ||
    st.repeat !== prev.repeat ||
    st.speed !== prev.speed ||
    (st.positionSec !== prev.positionSec && Math.abs(st.positionSec - prev.positionSec) > 2.5);
  if (!moved) return;
  const cur = currentSong(st);
  if (cur && cur.id !== currentSong(prev)?.id) {
    const { votes } = useJam.getState();
    if (votes.includes(cur.id)) useJam.setState({ votes: votes.filter((id) => id !== cur.id) });
  }
  saySoon();
}

function takeLead(newTerm: number, who: JamMember[], rest: Song[] = []) {
  const mine = me!;
  handedAt = 0;
  term = newTerm;
  const self = who.find((m) => m.key === mine.key);
  members = [
    { key: mine.key, user: mine.auth.username, list: mine.list, ack: self?.ack ?? 0 },
    ...who.filter((m) => m.key !== mine.key),
  ];
  acks = new Map();
  // Asked of the one who led before: numbered again if this phone follows later.
  asks = [];
  useJam.setState({ role: 'lead', paused: false, waiting: null });
  setGate();
  if (correcting) jamDeck.nudge(1);
  correcting = false;
  if (rest.length > 0) {
    const { queue, index } = usePlayerStore.getState();
    usePlayerStore.setState({ queue: [...queue.slice(0, index + 1), ...rest] });
  }
  void push();
}

function begin(mine: Me) {
  me = mine;
  lastRead = 0;
  useJam.setState({ code: mine.code, key: mine.key, paused: false });
  void setItem(OWN_LIST_KEY, mine.list);
  void getItem(DELAY_KEY).then((ms) => useJam.setState({ delayMs: Number(ms) || 0 }));
  unsubscribe = usePlayerStore.subscribe(onPlayer);
  timer = setInterval(tick, 1000);
}

/** Forgets everything about it on this phone. The player is not touched. */
function clear() {
  if (timer) clearInterval(timer);
  timer = null;
  unsubscribe?.();
  unsubscribe = null;
  me = null;
  goBack = null;
  samples = [];
  lastWrite = { sent: 0, got: 0 };
  published = null;
  term = 1;
  members = [];
  acks = new Map();
  addedBy = new Map();
  tally = new Map();
  pending = [];
  out = [];
  reacts = [];
  ownReacts = [];
  reacted = 0;
  shown = new Map();
  offlineSince = 0;
  lastReadAll = 0;
  leaderList = '';
  leaderSeen = 0;
  asks = [];
  asked = 0;
  wantPlaying = null;
  settleUntil = 0;
  stoppedAt = 0;
  correcting = false;
  judgeSeek = false;
  unloaded = false;
  fresh = false;
  handedAt = 0;
  useJam.setState({ role: 'off', code: '', key: '', state: null, songs: {}, votes: [], paused: false, remote: false, waiting: null, floats: [] });
  setGate();
}

async function drop(mine: Me) {
  await writing?.catch(() => {});
  await deletePlaylist(mine.auth, mine.list);
  await deleteItem(OWN_LIST_KEY);
}

function ended(why: string) {
  toast(why);
  void useJam.getState().leave();
}

/** A playlist of this phone's for a Jam, not said to anybody yet. */
async function openList(auth: SubsonicAuth, code: string): Promise<Me> {
  const key = newKey();
  return { auth, code, key, list: await createPlaylist(auth, listName(code, key)) };
}

export const useJam = create<JamStore>((set, get) => ({
  role: 'off',
  busy: false,
  code: '',
  key: '',
  state: null,
  songs: {},
  votes: [],
  paused: false,
  remote: false,
  options: { open: true, add: 'all', ctl: 'me' },
  waiting: null,
  floats: [],
  delayMs: 0,

  setDelay: (ms) => {
    const delayMs = Math.max(-DELAY_MAX, Math.min(DELAY_MAX, ms));
    set({ delayMs });
    void setItem(DELAY_KEY, String(delayMs));
    // The leader's changes what everybody matches; the rest just move.
    if (get().role === 'lead') void push();
    else follow();
  },

  react: (which) => {
    const mine = me;
    if (!mine) return;
    const n = ++reacted;
    float(mine.key, n, which, mine.auth.username);
    if (get().role === 'lead') reacts.push([mine.key, n, which, Math.round(jamNow())]);
    else ownReacts = [...ownReacts, { n, which, at: Date.now() }].slice(-5);
    void push();
  },

  floated: (id) => set((s) => ({ floats: s.floats.filter((f) => f.id !== id) })),

  passOn: async () => {
    const mine = me;
    const heir = heirs({ lead: mine?.key ?? '', members })[0];
    if (!mine || !heir) return get().leave();
    await get().handOver(heir.key);
    if (me !== mine || get().role === 'lead') return; // it said why
    // Not gone until the other one has taken it, or it would end for them all.
    while (me === mine && handedAt) await new Promise((done) => setTimeout(done, 300));
    if (me !== mine) return;
    if (get().role === 'guest') await get().leave();
    else toast(tg("Couldn't hand over the Jam"));
  },

  start: async (options) => {
    const { auth, offline } = useAuthStore.getState();
    if (!auth || !jamAvailable(auth, offline) || get().role !== 'off' || get().busy) return false;
    set({ busy: true, options });
    try {
      const taken = new Set(findRooms(await getJamLists(auth)).map((r) => r.code));
      let code = newCode();
      while (taken.has(code)) code = newCode();
      const mine = await openList(auth, code);
      members = [{ key: mine.key, user: auth.username, list: mine.list, ack: 0 }];
      set({ role: 'lead' });
      begin(mine);
      setGate();
      await learnClockWell(mine);
      void push();
      return me === mine;
    } catch {
      if (me) await get().leave();
      toast(tg("Couldn't start the Jam"));
      return false;
    } finally {
      set({ busy: false });
    }
  },

  join: async (code, remote = false) => {
    const { auth, offline } = useAuthStore.getState();
    if (!auth || !jamAvailable(auth, offline)) return tg('Jams need a Navidrome server and a connection');
    if (get().busy) return null;
    if (get().role !== 'off') {
      if (get().code === code) return null;
      await get().leave();
    }
    set({ busy: true });
    try {
      const room = findRooms(await getJamLists(auth)).find((r) => r.code === code);
      if (!room) return tg('There is no Jam with that code on this server');
      if (room.state.out?.includes(auth.username)) return tg('You were removed from the Jam');
      const mine = await openList(auth, code);
      begin(mine);
      set({ remote });
      leaderList = room.list;
      leaderSeen = room.changed;
      // The song first, so the player has something to show as it opens.
      const id = room.state.cur?.[0];
      const [song] = await Promise.all([id ? getSong(auth, id) : null, learnClockWell(mine)]);
      if (id) set({ songs: { [id]: song } });
      const back = await jamDeck.enter();
      if (me !== mine) {
        await back();
        return null;
      }
      goBack = back;
      set({ role: 'guest' });
      setGate();
      await hear(mine, room.state);
      lastRead = 0;
      tick();
      return null;
    } catch {
      if (me) await get().leave();
      return tg("Couldn't join the Jam");
    } finally {
      set({ busy: false });
    }
  },

  setRemote: (remote) => {
    if (get().role !== 'guest' || get().remote === remote || loading) return;
    if (correcting) jamDeck.nudge(1);
    correcting = false;
    wantPlaying = null;
    stoppedAt = 0;
    jumps = { song: '', n: 0, at: 0 };
    set({ remote, paused: false });
    void push();
    // Either way: what a remote shows was never loaded, and has to be.
    unloaded = true;
    jamDeck.unload();
    beatWhilePaused();
    follow();
  },

  leave: async () => {
    const mine = me;
    if (!mine) return;
    const back = get().role === 'guest' ? goBack : null;
    if (correcting) jamDeck.nudge(1);
    clear();
    await Promise.all([back?.(), drop(mine).catch(() => {})]);
  },

  setOptions: (options) => {
    set((s) => ({ options: { ...s.options, ...options } }));
    if (options.add === 'all') for (const [id, by] of pending) get().answer(id, by, true);
    void push();
  },

  vote: (id) => {
    const { votes, role } = get();
    set({ votes: votes.includes(id) ? votes.filter((x) => x !== id) : [...votes, id] });
    // Seen at once; the leader's count replaces it when it comes.
    const by = votes.includes(id) ? -1 : 1;
    if (role === 'lead') {
      tally.set(id, Math.max(0, (tally.get(id) ?? 0) + by));
      sortQueue();
    } else {
      set((s) => ({
        state: s.state && {
          ...s.state,
          next: s.state.next.map((x) => (x[0] === id ? [x[0], x[1], Math.max(0, x[2] + by)] : x)),
        },
      }));
    }
    void push();
  },

  answer: (id, by, yes) => {
    const song = get().songs[id];
    pending = pending.filter((x) => x[0] !== id);
    if (yes && song) addSong(song, by);
    void push();
    if (get().state) set((s) => ({ state: s.state && { ...s.state, pending } }));
  },

  remove: (user) => {
    out = [...new Set([...out, user])];
    members = members.filter((m) => m.user !== user || m.key === me?.key);
    pending = pending.filter(([, by]) => by !== user);
    void push();
  },

  handOver: async (key) => {
    const mine = me;
    const next = members.find((m) => m.key === key);
    if (!mine || !next || get().role !== 'lead') return;
    const p = usePlayerStore.getState();
    const rest = comingUp(p.queue, p.index, p.repeat).filter(shareable).slice(0, 500);
    try {
      await reorderPlaylist(mine.auth, mine.list, rest.map((s) => s.id));
    } catch {
      toast(tg("Couldn't hand over the Jam"));
      return;
    }
    if (me !== mine || get().role !== 'lead') return;
    await writing?.catch(() => {});
    published = { ...compose(), lead: key, term: ++term };
    handedAt = Date.now();
    // Nothing to put back on leaving: this queue is this phone's own.
    set({ state: published });
    stepDown(next.list);
    void push();
  },

  catchUp: () => {
    set({ paused: false });
    wantPlaying = null;
    jumps = { song: '', n: 0, at: 0 };
    follow();
    void push();
  },
}));

/** Whether to show the music as playing: a remote's goes on without its player. */
export function usePlaying(): boolean {
  const here = usePlayerStore((s) => s.isPlaying);
  const there = useJam((s) => (s.remote ? s.state?.playing === true : null));
  return there ?? here;
}

/** The Jams anybody can join on this server, and a sweep of what this account left. */
export async function openJams(auth: SubsonicAuth): Promise<Room[]> {
  const lists = await getJamLists(auth);
  const stamps = lists.map((p) => serverTime(p.changed));
  // No clock of the server's at hand here: the phone's is near enough.
  const now = Math.max(Date.now(), ...stamps);
  const swept = new Set<string>();
  if (!me && !useJam.getState().busy) {
    const left = await getItem(OWN_LIST_KEY);
    let kept = false;
    lists.forEach((p, i) => {
      if (p.owner !== auth.username) return;
      const led = p.id === left ? parseState(p.comment) : null;
      if (led && led.members.length > 1 && now - stamps[i] < LEFT_BEHIND_MS) {
        kept = true;
        return;
      }
      if (p.id !== left && now - stamps[i] <= 60 * 60_000) return;
      swept.add(p.id);
      void deletePlaylist(auth, p.id).catch(() => {});
    });
    if (left && !kept) void deleteItem(OWN_LIST_KEY);
  }
  return findRooms(lists.filter((p) => !swept.has(p.id))).filter(
    (r) =>
      r.state.open &&
      !r.state.out?.includes(auth.username) &&
      now - r.changed < (r.state.playing ? 60_000 : LOST_PAUSED_MS) &&
      r.host !== '',
  );
}

// Another profile, or offline: the Jam was the other server's. Its queue is
// already gone by then, so there is nothing to bring back.
useAuthStore.subscribe((s) => {
  const mine = me;
  if (!mine) return;
  if (s.auth?.username === mine.auth.username && s.offline && s.autoOffline) {
    // The network went, and may be back in a moment.
    offlineSince ||= Date.now();
    return;
  }
  offlineSince = 0;
  if (s.auth?.username === mine.auth.username && !s.offline) {
    // The same account by another address (home, away).
    if (s.auth.serverUrl !== mine.auth.serverUrl) mine.auth = s.auth;
    return;
  }
  if (!s.auth || s.auth.username !== mine.auth.username || (s.auth.serverUrl !== mine.auth.serverUrl && !s.offline)) {
    clear();
    void drop(mine).catch(() => {});
  } else void useJam.getState().leave();
});
