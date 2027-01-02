import type {RoomCard} from '@contracts';
import React, {useMemo, useRef} from 'react';
import {Animated, PanResponder, StyleSheet, View} from 'react-native';
import {imageUrl} from '@entities/movie';
import {fill, t} from '@shared/lib/i18n';
import {useReduceMotion} from '@shared/lib/useReduceMotion';
import {radius, spacing} from '@shared/theme/themes';
import {useTheme} from '@shared/theme/useTheme';
import {Button} from '@shared/ui/Button';
import {RemoteImage} from '@shared/ui/RemoteImage';
import {Text} from '@shared/ui/Text';

type SwipeCardProps = {
  card: RoomCard;
  onAnswer: (verdict: 1 | -1) => void;
};

// The distance of a swipe that counts as an answer.
const SWIPE_DISTANCE = 96;

// One card of the room. A swipe to the right is yes and to the left is no.
// The two buttons do the same, for a screen reader, a switch, a keyboard,
// and each person who does not want to swipe. With reduced motion the card
// does not move with the finger.
export const SwipeCard = ({card, onAnswer}: SwipeCardProps) => {
  const {colors} = useTheme();
  const reduceMotion = useReduceMotion();
  const offset = useRef(new Animated.Value(0)).current;
  const answerRef = useRef(onAnswer);
  answerRef.current = onAnswer;

  const responder = useMemo(
    () =>
      PanResponder.create({
        // A move to the side starts the swipe. A move up or down scrolls.
        onMoveShouldSetPanResponder: (_event, gesture) =>
          Math.abs(gesture.dx) > 12 &&
          Math.abs(gesture.dx) > Math.abs(gesture.dy),
        onPanResponderMove: (_event, gesture) => {
          if (!reduceMotion) {
            offset.setValue(gesture.dx);
          }
        },
        onPanResponderRelease: (_event, gesture) => {
          offset.setValue(0);
          if (Math.abs(gesture.dx) >= SWIPE_DISTANCE) {
            answerRef.current(gesture.dx > 0 ? 1 : -1);
          }
        },
        onPanResponderTerminate: () => offset.setValue(0),
      }),
    [offset, reduceMotion],
  );

  return (
    <View style={styles.wrap}>
      <Animated.View
        {...responder.panHandlers}
        style={[
          styles.card,
          {
            backgroundColor: colors.surface.elevated,
            borderColor: colors.border.subtle,
            transform: [{translateX: offset}],
          },
        ]}>
        <RemoteImage
          uri={imageUrl(card.posterPath, 'w342')}
          fallback={card.title.charAt(0)}
          style={styles.poster}
        />
        <View style={styles.text}>
          <Text variant="title" accessibilityRole="header">
            {card.title}
          </Text>
          {card.runtimeMin !== null && (
            <Text variant="caption" color="secondary">
              {fill(t('vibe.result.runtime'), {minutes: card.runtimeMin})}
            </Text>
          )}
          <Text color="secondary" numberOfLines={5}>
            {card.overview}
          </Text>
        </View>
      </Animated.View>
      <View style={styles.buttons}>
        <View style={styles.button}>
          <Button
            variant="secondary"
            label={t('room.card.no')}
            accessibilityLabel={fill(t('room.card.no.label'), {
              title: card.title,
            })}
            onPress={() => onAnswer(-1)}
          />
        </View>
        <View style={styles.button}>
          <Button
            label={t('room.card.yes')}
            accessibilityLabel={fill(t('room.card.yes.label'), {
              title: card.title,
            })}
            onPress={() => onAnswer(1)}
          />
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: {gap: spacing.md},
  card: {
    flexDirection: 'row',
    gap: spacing.md,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.md,
  },
  poster: {width: 112, aspectRatio: 2 / 3, borderRadius: radius.md},
  text: {flex: 1, gap: spacing.xs},
  buttons: {flexDirection: 'row', gap: spacing.md},
  button: {flex: 1},
});
