import React, {memo} from 'react';
import {StyleSheet, View} from 'react-native';
import {Icon, IconName} from '@shared/ui/Icon';
import {Pressable} from '@shared/ui/Pressable';
import {RemoteImage} from '@shared/ui/RemoteImage';
import {radius, spacing} from '@shared/theme/themes';
import {useTheme} from '@shared/theme/useTheme';
import {OpenMovie, imageUrl} from '../model';

export const POSTER_ASPECT_RATIO = 2 / 3;

type PosterCardProps = {
  id: number;
  title: string;
  posterPath: string | null;
  width: number;
  onPress: OpenMovie;
  badge?: IconName;
  label?: string;
};

// Primitive props, so a list update does not render the cards that did not change.
export const PosterCard = memo(
  ({id, title, posterPath, width, onPress, badge, label}: PosterCardProps) => {
    const {colors} = useTheme();
    return (
      <Pressable
        accessibilityLabel={label ?? title}
        onPress={() => onPress({id, title})}
        style={{width}}>
        <RemoteImage
          uri={imageUrl(posterPath, 'w342')}
          fallback={title.charAt(0)}
          style={[styles.poster, {width}]}
        />
        {badge !== undefined && (
          <View
            style={[styles.badge, {backgroundColor: colors.surface.elevated}]}>
            <Icon name={badge} color={colors.status.danger} />
          </View>
        )}
      </Pressable>
    );
  },
);

const styles = StyleSheet.create({
  poster: {aspectRatio: POSTER_ASPECT_RATIO, borderRadius: radius.md},
  badge: {
    position: 'absolute',
    top: spacing.xs,
    right: spacing.xs,
    borderRadius: radius.lg,
    padding: spacing.xs,
  },
});
