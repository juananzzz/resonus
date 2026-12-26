import { hasScheme, isPrivateHost, normalizeUrl } from '@/lib/serverUrls';
import { withDeadline } from './deadline';

const PROBE_MS = 4000;

/** Does anything answer there? Sent with no account: only the scheme is in question. */
async function answers(url: string): Promise<boolean> {
  try {
    const status = await withDeadline(PROBE_MS, async (signal) => (await fetch(`${url}/`, { signal })).status);
    // What an https port says to plain http.
    return status !== 400;
  } catch {
    return false;
  }
}

/**
 * The address to sign in at, from what was typed. With no scheme it is https,
 * except on a private network, where servers often speak plain http: there
 * both are tried and https wins if it answers. A public address never falls
 * back to http by itself, since the account would then travel in the clear.
 */
export async function resolveServerUrl(typed: string): Promise<string> {
  const https = normalizeUrl(typed);
  if (hasScheme(typed) || !isPrivateHost(https)) return https;
  const http = https.replace(/^https:/i, 'http:');
  const plain = answers(http);
  if (await answers(https)) return https;
  return (await plain) ? http : https;
}
