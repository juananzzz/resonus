/** The address a person recognises: the host alone, without `www.`. */
export function stationHost(url: string | undefined): string | undefined {
  if (!url) return undefined;
  const m = /^[a-z][a-z0-9+.-]*:\/\/(?:[^@/?#]*@)?([^/:?#]+)/i.exec(url.trim());
  const host = m?.[1]?.toLowerCase().replace(/^www\./, '');
  return host || undefined;
}
