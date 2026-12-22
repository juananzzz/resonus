/**
 * The people in a Jam, as overlapping circles with their initial. The server
 * keeps no pictures of its users, so each gets a colour of their own.
 */
import { Text, View } from 'react-native';

import { ProfileAvatar } from '@/components/ProfileAvatar';
import { useAuthStore } from '@/store/auth';
import { avatarKey } from '@/store/avatars';
import { colors, radius } from '@/theme';

const TONES = ['#FF7A59', '#2BB8A3', '#F2B33D', '#5AA9F5', '#E86FA8', '#9BC53D', '#B58CF2', '#F2784B'];

export function toneOfUser(user: string): string {
  let n = 0;
  for (const c of user) n = (n * 31 + c.charCodeAt(0)) >>> 0;
  return TONES[n % TONES.length];
}

export function JamAvatar({ user, size, ring }: { user: string; size: number; ring?: string }) {
  const auth = useAuthStore((s) => s.auth);
  const around = ring ? { borderWidth: 2, borderColor: ring, borderRadius: radius.pill } : null;
  return (
    <View style={around}>
      {auth && user === auth.username ? (
        <ProfileAvatar photoKey={avatarKey(auth)} name={user} size={size} auth={auth} />
      ) : (
        <View
          style={{
            width: size,
            height: size,
            borderRadius: radius.pill,
            backgroundColor: toneOfUser(user),
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Text style={{ color: '#141619', fontSize: size * 0.43, fontWeight: '700' }}>
            {user.charAt(0).toUpperCase()}
          </Text>
        </View>
      )}
    </View>
  );
}

/** `max` circles; the rest as a number. */
export function JamAvatars({
  users,
  size,
  ring = colors.background,
  max = 4,
}: {
  users: string[];
  size: number;
  ring?: string;
  max?: number;
}) {
  const shown = users.length > max ? users.slice(0, max - 1) : users;
  const rest = users.length - shown.length;
  return (
    <View style={{ flexDirection: 'row' }} pointerEvents="none">
      {shown.map((user, i) => (
        <View key={`${user}-${i}`} style={i > 0 && { marginLeft: -size * 0.3 }}>
          <JamAvatar user={user} size={size} ring={ring} />
        </View>
      ))}
      {rest > 0 ? (
        <View style={{ marginLeft: -size * 0.3, borderWidth: 2, borderColor: ring, borderRadius: radius.pill }}>
          <View
            style={{
              width: size,
              height: size,
              borderRadius: radius.pill,
              backgroundColor: colors.surfaceHighlight,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Text style={{ color: colors.text, fontSize: size * 0.36, fontWeight: '600' }}>{`+${rest}`}</Text>
          </View>
        </View>
      ) : null}
    </View>
  );
}
