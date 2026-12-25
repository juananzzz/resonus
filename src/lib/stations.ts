/**
 * The server's radio stations, remembered on the phone: they play from their
 * own addresses, so the last list seen is still good when the server is away.
 */
import { getRadioStations, type RadioStation } from '@/api/backend';
import { hashKey } from '@/lib/localLibrary';
import { getItem, setItem } from '@/lib/storage';
import { profileScopeId, useAuthStore } from '@/store/auth';

const KEY = 'resonus.stations';

export async function loadStations(): Promise<RadioStation[]> {
  const { auth, offline } = useAuthStore.getState();
  if (!auth) return [];
  // Resolved before asking: the profile may change meanwhile.
  const key = `${KEY}.${hashKey(profileScopeId())}`;
  try {
    if (offline) throw new Error('offline');
    const stations = await getRadioStations(auth);
    void setItem(key, JSON.stringify(stations)).catch(() => {});
    return stations;
  } catch (error) {
    const kept = await getItem(key).catch(() => null);
    if (!kept) throw error;
    return JSON.parse(kept) as RadioStation[];
  }
}
