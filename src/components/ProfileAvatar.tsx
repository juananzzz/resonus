/**
 * A profile's round picture: its photo on this phone, else the server's
 * (Jellyfin), else its initial on the accent.
 */
import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';

import { userImageUrl } from '@/api/jellyfin';
import type { SubsonicAuth } from '@/api/subsonic';
import Icon from '@/components/Icon';
import { serverLogo } from '@/lib/serverLogo';
import { useAvatars } from '@/store/avatars';
import { colors, radius, themed, useTheme } from '@/theme';

export function ProfileAvatar({
  photoKey,
  name,
  serverType,
  size,
  dim,
  ringColor,
  auth,
}: {
  /** From `avatarKey`. */
  photoKey: string;
  /** Its first letter stands in without a photo; none means the local profile. */
  name?: string;
  /** Draws the server's logo as a badge. */
  serverType?: string;
  size: number;
  /** Offline: grey instead of the accent. */
  dim?: boolean;
  /** What is behind the badge, so its ring cuts it out. */
  ringColor?: string;
  /** The profile's account, for a picture its server keeps (Jellyfin). */
  auth?: SubsonicAuth | null;
}) {
  const { accent } = useTheme();
  const photo = useAvatars((s) => s.photos[photoKey]);
  const hydrate = useAvatars((s) => s.hydrate);
  const version = useAvatars((s) => s.serverVersion[photoKey]);
  const remote =
    !photo && auth?.serverType === 'jellyfin' ? userImageUrl(auth, Math.round(size * 3), version) : undefined;
  // A user with no picture answers 404: the initial stays.
  const [failed, setFailed] = useState<string | null>(null);
  const source = photo ?? (remote && failed !== remote ? remote : undefined);
  useEffect(() => {
    void hydrate();
  }, [hydrate]);
  const badge = Math.round(size * 0.4);
  return (
    <View style={{ width: size, height: size }}>
      {source ? (
        <Image
          source={{ uri: source }}
          onError={() => remote && setFailed(remote)}
          style={{ width: size, height: size, borderRadius: radius.pill, opacity: dim ? 0.6 : 1 }}
          contentFit="cover"
        />
      ) : (
        <View
          style={[
            styles.fallback,
            { width: size, height: size, backgroundColor: dim ? colors.surfaceHighlight : accent },
          ]}
        >
          {name ? (
            <Text style={{ color: dim ? colors.text : colors.onAccent, fontSize: size * 0.43, fontWeight: '700' }}>
              {name.charAt(0).toUpperCase()}
            </Text>
          ) : (
            <Icon name="phone-portrait-outline" size={size * 0.45} color={dim ? colors.text : colors.onAccent} />
          )}
        </View>
      )}
      {serverType ? (
        <View
          style={[
            styles.badge,
            { width: badge, height: badge, borderColor: ringColor ?? colors.surface, right: -size * 0.04, bottom: -size * 0.04 },
          ]}
        >
          <Image source={serverLogo(serverType)} style={{ width: badge * 0.55, height: badge * 0.55 }} contentFit="contain" />
        </View>
      ) : null}
    </View>
  );
}

const styles = themed((colors) => ({
  fallback: { borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  badge: {
    position: 'absolute',
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceHighlight,
    borderWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
