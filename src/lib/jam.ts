/**
 * The Jam's protocol (#90): several phones on the same Navidrome playing the
 * same song at the same time, with nothing to install.
 *
 * What the phones tell each other travels in the comment of playlists hidden
 * from the app's lists. Each phone in a Jam owns one, public so the others can
 * read it, and writes only that one: a playlist can only be changed by its
 * owner. The phone that leads publishes the state of the room in its own, the
 * others their votes and requests. Leading is a field of the state, not a
 * place, so it can be handed over: the state with the highest `term` rules.
 *
 * Only the format and the arithmetic live here; `store/jam` is what runs it.
 */
import type { Playlist } from '@/api/subsonic';

const VERSION = 1;
/** No 0/O, 1/I/L: a code is read out loud. */
const CODE_LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const KEY_LETTERS = 'abcdefghijkmnpqrstuvwxyz23456789';
export const CODE_LENGTH = 4;
const NAME = /^__resonus_jam_([A-Z0-9]{4})_([a-z0-9]{6})__$/;
/** The comment is written whole every time, so it is kept small. */
const MAX_COMMENT = 3800;
/** Songs ahead that are published. */
export const NEXT_MAX = 25;
/** A phone that has written nothing for this long is gone. */
export const ALIVE_MS = 35_000;

export type JamAdd = 'all' | 'ask' | 'me';
export type JamControl = 'me' | 'all';

/** Song id, who added it (empty: from the leader's own queue) and its votes. */
export type JamSong = [id: string, by: string, votes: number];

export interface JamMember {
  /** The phone, not the account: one account can bring two. */
  key: string;
  user: string;
  /** Its playlist. */
  list: string;
  /** The last request of its that was dealt with. */
  ack: number;
  paused?: boolean;
  /** In it without sound: adds and votes, and is never the one to lead. */
  remote?: boolean;
}

export interface JamState {
  v: number;
  /** The key of the phone that leads. */
  lead: string;
  term: number;
  /** Shown to everybody on the server. */
  open: boolean;
  add: JamAdd;
  ctl: JamControl;
  cur: JamSong | null;
  playing: boolean;
  /** Seconds into the song at `at`, a moment of the server's clock. */
  pos: number;
  at: number;
  speed: number;
  /** Real length of the current song: the server's is rounded to the second. */
  dur?: number;
  next: JamSong[];
  /** How many songs are ahead, published or not. */
  total: number;
  members: JamMember[];
  /** Waiting for the leader's yes: song and who asked. */
  pending: [id: string, by: string][];
  /** Accounts the leader took out. */
  out?: string[];
  /** The latest reactions of everybody, passed on by the leader. */
  reacts?: JamReaction[];
}

/** What can float over everybody's cover. Sent by its place here. */
export const REACTIONS = ['❤️', '🔥', '😂', '🕺', '👏', '😮'];
/** Older than this, a reaction has already gone by. */
export const REACTION_MS = 12_000;

/** Whose phone, its number there, which one, and when by the server's clock. */
export type JamReaction = [key: string, n: number, which: number, at: number];

export type JamCommand = 'next' | 'previous' | 'play' | 'pause' | 'seek';

/** What a phone asks of the leader, numbered so each is dealt with once. */
export type JamRequest =
  | { n: number; add: string }
  | { n: number; cmd: JamCommand; sec?: number };

export interface JamPost {
  v: number;
  /** Songs voted for. */
  votes: string[];
  asks: JamRequest[];
  paused?: boolean;
  /** Goes with `paused`, which is all a version from before this reads. */
  remote?: boolean;
  /** This phone's latest reactions: number and which. */
  reacts?: [n: number, which: number][];
}

function pick(letters: string, n: number, random: () => number): string {
  let out = '';
  for (let i = 0; i < n; i++) out += letters[Math.floor(random() * letters.length)];
  return out;
}

export function newCode(random: () => number = Math.random): string {
  return pick(CODE_LETTERS, CODE_LENGTH, random);
}

export function newKey(random: () => number = Math.random): string {
  return pick(KEY_LETTERS, 6, random);
}

/** What somebody typed or pasted, as a code; null when there is none in it. */
export function readCode(text: string): string | null {
  const link = text.match(/jam\/([a-z0-9]{4})(?![a-z0-9])/i)?.[1];
  const code = (link ?? text.replace(/[\s-]/g, '')).toUpperCase();
  return code.length === CODE_LENGTH && [...code].every((c) => CODE_LETTERS.includes(c)) ? code : null;
}

export function jamLink(code: string): string {
  return `resonus://jam/${code}`;
}

export function listName(code: string, key: string): string {
  return `__resonus_jam_${code}_${key}__`;
}

export function parseListName(name: string): { code: string; key: string } | null {
  const m = NAME.exec(name);
  return m ? { code: m[1], key: m[2] } : null;
}

export function isJamList(p: { name?: string }): boolean {
  return !!p.name && NAME.test(p.name);
}

function parse(comment: string | undefined): Record<string, unknown> | null {
  if (!comment) return null;
  try {
    const o = JSON.parse(comment) as Record<string, unknown>;
    return o && typeof o === 'object' && o.v === VERSION ? o : null;
  } catch {
    return null;
  }
}

const isSong = (x: unknown): x is JamSong =>
  Array.isArray(x) && typeof x[0] === 'string' && typeof x[1] === 'string' && Number.isFinite(x[2]);

/** Written by another phone, so nothing in it is taken on trust. */
export function parseState(comment: string | undefined): JamState | null {
  const s = parse(comment) as Partial<JamState> | null;
  if (!s || typeof s.lead !== 'string' || !Number.isFinite(s.term)) return null;
  if (!Number.isFinite(s.pos) || !Number.isFinite(s.at)) return null;
  if (!Array.isArray(s.next) || !Array.isArray(s.members)) return null;
  const speed = Number(s.speed);
  return {
    v: VERSION,
    lead: s.lead,
    term: s.term!,
    open: s.open === true,
    add: s.add === 'ask' || s.add === 'me' ? s.add : 'all',
    ctl: s.ctl === 'all' ? 'all' : 'me',
    cur: isSong(s.cur) ? s.cur : null,
    playing: s.playing === true,
    pos: s.pos!,
    at: s.at!,
    speed: speed >= 0.5 && speed <= 2 ? speed : 1,
    dur: Number(s.dur) > 0 ? Number(s.dur) : undefined,
    next: s.next.filter(isSong).slice(0, NEXT_MAX),
    total: Number(s.total) || 0,
    members: s.members.filter(
      (m) => !!m && typeof m.key === 'string' && typeof m.user === 'string' && typeof m.list === 'string',
    ),
    pending: (Array.isArray(s.pending) ? s.pending : []).filter(
      (p) => Array.isArray(p) && typeof p[0] === 'string' && typeof p[1] === 'string',
    ),
    out: Array.isArray(s.out) ? s.out.filter((k) => typeof k === 'string') : undefined,
    reacts: Array.isArray(s.reacts)
      ? s.reacts.filter(
          (r) => Array.isArray(r) && typeof r[0] === 'string' && Number.isFinite(r[1]) && r[2] in REACTIONS && Number.isFinite(r[3]),
        )
      : undefined,
  };
}

export function parsePost(comment: string | undefined): JamPost | null {
  const p = parse(comment) as Partial<JamPost> | null;
  if (!p || !Array.isArray(p.votes) || !Array.isArray(p.asks)) return null;
  return {
    v: VERSION,
    votes: p.votes.filter((id) => typeof id === 'string'),
    asks: p.asks.filter((a) => !!a && Number.isFinite(a.n)),
    paused: p.paused === true || undefined,
    remote: p.remote === true || undefined,
    reacts: Array.isArray(p.reacts)
      ? p.reacts.filter((r) => Array.isArray(r) && Number.isFinite(r[0]) && r[1] in REACTIONS)
      : undefined,
  };
}

/** Songs at the far end go first when it does not fit. */
export function writeState(state: Omit<JamState, 'v'>): string {
  const next = state.next.slice(0, NEXT_MAX);
  let text = JSON.stringify({ v: VERSION, ...state, next });
  while (text.length > MAX_COMMENT && next.length > 0) {
    next.pop();
    text = JSON.stringify({ v: VERSION, ...state, next });
  }
  return text;
}

export function writePost(post: Omit<JamPost, 'v'>): string {
  return JSON.stringify({ v: VERSION, ...post });
}

export interface Room {
  code: string;
  state: JamState;
  /** The playlist the state was read from, and whose it is. */
  list: string;
  host: string;
  /** Last written, in the server's clock. */
  changed: number;
}

/** Milliseconds. The server writes nanoseconds, which not every parser takes. */
export function serverTime(iso: string | undefined): number {
  return Date.parse((iso ?? '').replace(/(\.\d{3})\d+/, '$1')) || 0;
}

/**
 * The rooms among a server's playlists. Two phones of one can hold a state
 * while the lead changes hands: the highest term counts, and between equals
 * the one written by who leads. Two that took over at once: the lower key, as
 * they settle it themselves.
 */
export function findRooms(lists: Playlist[]): Room[] {
  const rooms = new Map<string, Room & { own: boolean }>();
  for (const p of lists) {
    const at = parseListName(p.name);
    const state = at && parseState(p.comment);
    if (!at || !state) continue;
    const own = state.lead === at.key;
    const known = rooms.get(at.code);
    if (known && known.state.term > state.term) continue;
    if (known?.state.term === state.term && known.own && !(own && state.lead < known.state.lead)) continue;
    rooms.set(at.code, { code: at.code, state, list: p.id, host: p.owner ?? '', changed: serverTime(p.changed), own });
  }
  return [...rooms.values()].map(({ own: _own, ...room }) => room);
}

/** Without a word from the leader for this long, another phone takes over. */
const SILENT_MS = 60_000;
/** Paused there is nothing to keep going, and it may only be asleep. */
const SILENT_PAUSED_MS = 5 * 60_000;
/** Between one candidate and the next, which gives the first time to show. */
const NEXT_IN_LINE_MS = 8000;

/** Who would lead if the leader went: whoever is listening, in order of arrival.
 *  Never a remote, which would start to sound in somebody's pocket. */
export function heirs(s: Pick<JamState, 'lead' | 'members'>): JamMember[] {
  const others = s.members.filter((m) => m.key !== s.lead && !m.remote);
  return [...others.filter((m) => !m.paused), ...others.filter((m) => m.paused)];
}

/** How many of them are hearing it. */
export function listeners(members: JamMember[] | undefined): number {
  return (members ?? []).filter((m) => !m.remote).length;
}

/** How long a silence of the leader's this phone waits before taking over. */
export function takeOverAfter(s: Pick<JamState, 'lead' | 'members' | 'playing'>, key: string): number | null {
  const place = heirs(s).findIndex((m) => m.key === key);
  return place < 0 ? null : (s.playing ? SILENT_MS : SILENT_PAUSED_MS) + place * NEXT_IN_LINE_MS;
}

/** Where the song should be at `now`, the server's clock. */
export function targetPosition(s: Pick<JamState, 'pos' | 'at' | 'playing' | 'speed'>, now: number): number {
  return s.playing ? s.pos + (Math.max(0, now - s.at) / 1000) * s.speed : s.pos;
}

/**
 * Which song should be sounding at `now` and where in it: the published one,
 * or a later one when it has run out since. Index 0 is the current song, 1 the
 * first of `next`. Every phone gets through a change of song on its own this
 * way, without waiting to hear about it.
 */
export function expectedAt(
  s: Pick<JamState, 'pos' | 'at' | 'playing' | 'speed' | 'cur' | 'next' | 'dur'>,
  now: number,
  durationOf: (id: string) => number | undefined,
): { i: number; pos: number } {
  let pos = targetPosition(s, now);
  if (!s.playing || !s.cur) return { i: 0, pos };
  let i = 0;
  for (;;) {
    const id = i === 0 ? s.cur[0] : s.next[i - 1][0];
    const length = (i === 0 && s.dur) || durationOf(id);
    if (!length || pos < length) return { i, pos };
    if (i >= s.next.length) return { i, pos: length };
    pos -= length;
    i++;
  }
}

/** Where a slow correction starts, and where it is close enough to stop. */
const START_SEC = 0.025;
const STOP_SEC = 0.01;

/**
 * The rate that takes a song `off` seconds behind (or ahead, negative) back to
 * its place: a little off normal, which nobody notices and leaves no gap.
 */
export function correctionRate(off: number, correcting: boolean): number {
  const gap = Math.abs(off);
  if (gap < (correcting ? STOP_SEC : START_SEC)) return 1;
  return 1 + Math.sign(off) * Math.min(0.06, Math.max(0.01, gap / 3));
}

/** One look at the server's clock: when it was asked, answered, and what it said. */
export interface ClockSample {
  sent: number;
  got: number;
  server: number;
}

/** Server clock minus this one. The quickest answer is the one to believe. */
export function clockOffset(samples: ClockSample[]): number {
  let best: ClockSample | null = null;
  for (const s of samples) if (!best || s.got - s.sent < best.got - best.sent) best = s;
  return best ? best.server - (best.sent + best.got) / 2 : 0;
}

/** Most voted first; the rest keep the order they had. */
export function byVotes<T extends { id: string }>(songs: T[], votes: (id: string) => number): T[] {
  return songs
    .map((song, i) => ({ song, i, n: votes(song.id) }))
    .sort((a, b) => b.n - a.n || a.i - b.i)
    .map((x) => x.song);
}

/** What plays after the current one, the repeat mode taken into account. */
export function comingUp<T>(queue: T[], index: number, repeat: 'off' | 'all' | 'one'): T[] {
  if (!queue[index]) return [];
  if (repeat === 'one') return [queue[index], ...queue.slice(index + 1)];
  return repeat === 'all'
    ? [...queue.slice(index + 1), ...queue.slice(0, index + 1)]
    : queue.slice(index + 1);
}
