import React, {memo} from 'react';
import {Animated, StyleSheet, View} from 'react-native';
import {Enter} from '@shared/motion/Enter';
import {useExit} from '@shared/motion/useExit';
import {radius, ratio, spacing} from '@shared/theme/themes';
import {useTheme} from '@shared/theme/useTheme';
import {Icon, IconName} from '@shared/ui/Icon';
import {ScalePressable} from '@shared/ui/Pressable';
import {RemoteImage} from '@shared/ui/RemoteImage';
import {OpenMovie, imageUrl} from '../model';

type PosterCardProps = {
  id: number;
  title: string;
  posterPath: string | null;
  width: number;
  onPress: OpenMovie;
  badge?: IconName;
  label?: string;
  // The side that the card comes in from.
  enterFrom?: 'left' | 'right';
  // True when a press takes the card out of its list: the card fades
  // out, then `onPress` runs.
  exitOnPress?: boolean;
};

// Primitive props, so a list update does not render the cards that did not change.
export const PosterCard = memo(
  ({
    id,
    title,
    posterPath,
    width,
    onPress,
    badge,
    label,
    enterFrom = 'right',
    exitOnPress = false,
  }: PosterCardProps) => {
    const {colors} = useTheme();
    const {exit, style: exitStyle} = useExit();
    const press = () => onPress({id, title});
    return (
      <Enter from={enterFrom}>
        <Animated.View style={exitStyle}>
          <ScalePressable
            accessibilityLabel={label ?? title}
            onPress={exitOnPress ? () => exit(press) : press}
            style={{width}}>
            <RemoteImage
              uri={imageUrl(posterPath, 'w342')}
              fallback={title.charAt(0)}
              style={[styles.poster, {width}]}
            />
            {badge !== undefined && (
              <View
                style={[
                  styles.badge,
                  {backgroundColor: colors.surface.elevated},
                ]}>
                <Icon name={badge} color={colors.status.danger} />
              </View>
            )}
          </ScalePressable>
        </Animated.View>
      </Enter>
    );
  },
);

const styles = StyleSheet.create({
  poster: {aspectRatio: ratio.poster, borderRadius: radius.md},
  badge: {
    position: 'absolute',
    top: spacing.xs,
    right: spacing.xs,
    borderRadius: radius.lg,
    padding: spacing.xs,
  },
});
