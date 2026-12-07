/** Logo and display name of each kind of server a profile can sign in to. */
const SERVERS: Record<string, { name: string; logo: number }> = {
  navidrome: { name: 'Navidrome', logo: require('@/assets/images/servers/navidrome.png') },
  opensubsonic: { name: 'OpenSubsonic', logo: require('@/assets/images/servers/opensubsonic.png') },
  jellyfin: { name: 'Jellyfin', logo: require('@/assets/images/servers/jellyfin.png') },
  ampache: { name: 'Ampache', logo: require('@/assets/images/servers/ampache.png') },
};

export function serverLogo(type?: string): number {
  return (SERVERS[type ?? ''] ?? SERVERS.navidrome).logo;
}

export function serverName(type?: string): string {
  return (SERVERS[type ?? ''] ?? SERVERS.opensubsonic).name;
}
