/**
 * What a radio station's row says about it besides its name. A station with
 * no artwork and no web page was a grey radio icon over a bare name, and two
 * of them read the same. The row now names where it comes from (its web
 * page, or failing that where it streams from) and gets a letter on a colour
 * of its own in place of the icon.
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

/** The first letter or digit of the name, for the badge. */
export function stationInitial(name: string): string {
  const m = /[\p{L}\p{N}]/u.exec(name);
  return m ? m[0].toUpperCase() : '?';
}

/** A hue that stays the same for the same name. */
export function stationHue(name: string): number {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) | 0;
  return Math.abs(h) % 360;
}
