import React, {ReactNode} from 'react';
import {StyleSheet, View} from 'react-native';
import {Enter} from '@shared/motion/Enter';
import {radius, ratio, size, spacing} from '@shared/theme/themes';
import {Pressable} from '@shared/ui/Pressable';
import {RemoteImage} from '@shared/ui/RemoteImage';
import {Skeletons} from '@shared/ui/Skeleton';
import {Text} from '@shared/ui/Text';
import {imageUrl} from '../model';

const POSTER_WIDTH = size.poster.row;

type PosterRowProps = {
  title: string;
  posterPath: string | null;
  // What a screen reader says. Without it, the title.
  label?: string;
  onPress: () => void;
  // The lines under the title.
  children: ReactNode;
};

// A movie in a list of results: its poster, its title, and the lines that
// the list adds.
export const PosterRow = ({
  title,
  posterPath,
  label = title,
  onPress,
  children,
}: PosterRowProps) => (
  <Enter from="left">
    <Pressable accessibilityLabel={label} onPress={onPress} style={styles.row}>
      <RemoteImage
        uri={imageUrl(posterPath, 'w185')}
        fallback={title.charAt(0)}
        style={styles.poster}
      />
      <View style={styles.text}>
        <Text variant="title" numberOfLines={1}>
          {title}
        </Text>
        {children}
      </View>
    </Pressable>
  </Enter>
);

export const PosterRowSkeletons = ({count}: {count: number}) => (
  <Skeletons count={count} style={styles.poster} />
);

const styles = StyleSheet.create({
  row: {flexDirection: 'row', gap: spacing.md},
  poster: {
    width: POSTER_WIDTH,
    aspectRatio: ratio.poster,
    borderRadius: radius.md,
  },
  text: {flex: 1, gap: spacing.xs},
});
