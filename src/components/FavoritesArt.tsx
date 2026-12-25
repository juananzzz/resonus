/** The picture of Favorites: a cream heart on the palette's brick. */
import { View } from 'react-native';

import Icon from '@/components/Icon';
import { art } from '@/lib/artPalette';
import { useCoverRadius } from './Cover';

/** `square` for when a container rounds it from outside. */
export function FavoritesArt({ size, square }: { size: number; square?: boolean }) {
  const corner = useCoverRadius(size);
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: square ? 0 : corner,
        backgroundColor: art.brick,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Icon name="heart" size={size * 0.5} color={art.cream} />
    </View>
  );
}
