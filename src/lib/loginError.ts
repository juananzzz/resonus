/**
 * What went wrong when signing in, in words for somebody setting the app up.
 *
 * The API layers throw what is true for a request in general ("Could not
 * connect to the server", "Network error (404)", a JSON parse error when an
 * address answers with a web page). At sign in each of these has one likely
 * cause and one thing to try, and that is what the person needs to read.
 *
 * `translate` turns an English message into the one the API layer threw: they
 * translate at throw time, so a Spanish phone gets the Spanish text.
 */
export type LoginProblem = 'unreachable' | 'credentials' | 'tokenUnsupported' | 'notMusicServer' | 'apiKey';

/** Subsonic's "wrong username or password". */
const ERR_CREDENTIALS = 40;
/** Subsonic's "token authentication not supported for LDAP users". */
const ERR_TOKEN_UNSUPPORTED = 41;
/** OpenSubsonic: API keys not supported (42) or this one is invalid (44). */
const ERR_API_KEY = new Set([42, 44]);

export function loginProblem(e: unknown, translate: (english: string) => string): LoginProblem | null {
  if (!(e instanceof Error)) return null;
  const { code, network } = e as Error & { code?: unknown; network?: unknown };
  const is = (english: string) => e.message === translate(english) || e.message === english;
  if (code === ERR_TOKEN_UNSUPPORTED) return 'tokenUnsupported';
  if (typeof code === 'number' && ERR_API_KEY.has(code)) return 'apiKey';
  if (code === ERR_CREDENTIALS || is('Wrong username or password')) return 'credentials';
  if (network === true || is('Could not connect to the server') || is('Server took too long to respond')) {
    return 'unreachable';
  }
  // A web page where the API should be, or nothing at that path.
  if (e.name === 'SyntaxError' || is('Unexpected server response') || /^Network error \(4\d\d\)$/.test(e.message)) {
    return 'notMusicServer';
  }
  return null;
}

/** For an address typed with no scheme, where only https was tried. */
export const HTTPS_ONLY_TEXT =
  "Can't reach the server over https. If yours uses http, type http:// in front of the address.";

/** The English text for each problem (translated where it is shown). */
export const LOGIN_PROBLEM_TEXT: Record<LoginProblem, string> = {
  unreachable:
    "Can't reach the server. Check the address and the port and, if the server is at home, that you're on the same network.",
  credentials: 'Wrong username or password',
  tokenUnsupported:
    "This server doesn't take the usual sign in. Turn on plain-text password authentication under Advanced.",
  notMusicServer: "That address doesn't answer like a music server. Check it, and the port.",
  apiKey: "The server didn't accept that API key. Check it, or create a new one in your server's settings.",
};
