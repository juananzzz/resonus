/**
 * What a radio station's row says about it besides its name. A station with
 * no web page was a bare name; the row now names where it comes from: its web
 * page, or failing that where it streams from.
 */

/** The address a person recognises: the host alone, without `www.`. */
export function stationHost(url: string | undefined): string | undefined {
  if (!url) return undefined;
  const m = /^[a-z][a-z0-9+.-]*:\/\/(?:[^@/?#]*@)?([^/:?#]+)/i.exec(url.trim());
  const host = m?.[1]?.toLowerCase().replace(/^www\./, '');
  return host || undefined;
}

/** The station's line: its web page's host, else its stream's. */
export function stationSubtitle(homePageUrl: string | undefined, streamUrl: string | undefined): string | undefined {
  return stationHost(homePageUrl) ?? stationHost(streamUrl);
}

