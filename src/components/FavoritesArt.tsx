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

/** The row that adds songs to Favorites: the heart with a plus on it. */
export function AddFavoriteArt({ size }: { size: number }) {
  const corner = useCoverRadius(size);
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: corner,
        backgroundColor: art.wine,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Icon name="heart" size={size * 0.56} color={art.cream} />
      <View
        style={{
          position: 'absolute',
          right: size * 0.09,
          bottom: size * 0.09,
          width: size * 0.36,
          height: size * 0.36,
          borderRadius: size * 0.18,
          backgroundColor: art.brick,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Icon name="add" size={size * 0.3} color="#fff" />
      </View>
    </View>
  );
}
