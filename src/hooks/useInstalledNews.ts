/**
 * The news of the version installed, on demand: what Settings › About ›
 * What's new and the screen after an update open. Without any (no network, or
 * a release with none) the releases page instead.
 */
import Constants from 'expo-constants';
import { useState } from 'react';
import { Linking } from 'react-native';

import { queryClient } from '@/lib/query';
import { fetchWhatsNew, type WhatsNew } from '@/lib/whatsNew';

const RELEASES = 'https://github.com/juananzzz/resonus/releases';

export function useInstalledNews() {
  const version = Constants.expoConfig?.version;
  const [news, setNews] = useState<WhatsNew | null>(null);
  const [loading, setLoading] = useState(false);
  async function open() {
    if (!version || loading) return;
    setLoading(true);
    const found = await queryClient
      .fetchQuery({ queryKey: ['whatsNew', version], queryFn: () => fetchWhatsNew(version), staleTime: Infinity })
      .catch(() => null);
    setLoading(false);
    if (found) setNews(found);
    else void Linking.openURL(RELEASES);
  }
  return { news, open, close: () => setNews(null) };
}
