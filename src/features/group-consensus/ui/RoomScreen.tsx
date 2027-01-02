import {VIBE_CHIPS} from '@contracts';
import type {RoomState} from '@contracts';
import React, {useEffect, useRef} from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  ScrollView,
  Share,
  StyleSheet,
  View,
} from 'react-native';
import {OpenMovie} from '@entities/movie';
import {trackEvent} from '@shared/lib/analytics';
import {fill, t} from '@shared/lib/i18n';
import {radius, spacing} from '@shared/theme/themes';
import {useTheme} from '@shared/theme/useTheme';
import {AttributionFooter} from '@shared/ui/AttributionFooter';
import {Button} from '@shared/ui/Button';
import {Chip} from '@shared/ui/Chip';
import {Pressable} from '@shared/ui/Pressable';
import {ScreenHeader} from '@shared/ui/ScreenHeader';
import {StateView} from '@shared/ui/StateView';
import {Text} from '@shared/ui/Text';
import {useRoom} from '../hooks/useRoom';
import {
  answeredCount,
  chipLabel,
  fitPercent,
  isHost,
  me,
  nextCard,
  personLabel,
  roomErrorMessage,
  toggleChip,
  whereLabel,
} from '../model/room';
import {SwipeCard} from './SwipeCard';

type RoomScreenProps = {
  roomId: string;
  displayName: string;
  // Undefined for a guest: a guest has no movie pages.
  onOpenMovie?: OpenMovie;
  onLeave: () => void;
};

const joinUrl = (roomId: string) => `rn-movie-app://room/${roomId}`;

const People = ({room}: {room: RoomState}) => (
  <View style={styles.section}>
    <Text
      variant="title"
      accessibilityRole="header"
      accessibilityLiveRegion="polite">
      {`${t('room.people')} · ${room.participants.length}`}
    </Text>
    {room.participants.map(person => (
      <Text key={person.id} color="secondary">
        {room.status === 'voting'
          ? fill(t('room.progress'), {
              name: personLabel(room, person),
              done: person.swiped,
              total: room.deck.length,
            })
          : personLabel(room, person)}
      </Text>
    ))}
  </View>
);

export const RoomScreen = ({
  roomId,
  displayName,
  onOpenMovie,
  onLeave,
}: RoomScreenProps) => {
  const {colors} = useTheme();
  const controller = useRoom(roomId, displayName);
  const {room, connection, errorCode} = controller;
  const people = room?.participants.length ?? 0;
  const firstPick = room?.result?.picks[0]?.title;
  const status = room?.status;
  const announced = useRef({people: 0, done: false});

  // A screen reader hears a new person, and the result.
  useEffect(() => {
    if (people > announced.current.people && announced.current.people > 0) {
      AccessibilityInfo.announceForAccessibility(
        fill(t('room.people.count'), {count: people}),
      );
    }
    announced.current.people = people;
  }, [people]);
  useEffect(() => {
    if (status === 'done' && !announced.current.done) {
      announced.current.done = true;
      trackEvent('room_result_seen', {picks: firstPick === undefined ? 0 : 1});
      AccessibilityInfo.announceForAccessibility(
        firstPick === undefined
          ? t('room.result.none')
          : fill(t('room.result.ready'), {title: firstPick}),
      );
    }
  }, [status, firstPick]);

  const leave = () => {
    controller.leave();
    onLeave();
  };

  let body: React.ReactNode;
  if (room === null) {
    body =
      errorCode !== null ? (
        <View accessibilityRole="alert" accessibilityLiveRegion="polite">
          <StateView
            title={roomErrorMessage(errorCode)}
            actionLabel={t('common.back')}
            onAction={onLeave}
          />
        </View>
      ) : (
        <View style={styles.center}>
          <ActivityIndicator
            accessibilityLabel={t('live.connecting')}
            color={colors.text.primary}
          />
        </View>
      );
  } else if (room.status === 'expired') {
    body = (
      <StateView
        title={t('room.expired')}
        actionLabel={t('common.back')}
        onAction={onLeave}
      />
    );
  } else if (room.status === 'lobby') {
    const chips = me(room)?.chips ?? [];
    body = (
      <>
        <Button
          variant="secondary"
          label={t('room.share')}
          onPress={() => {
            Share.share({
              message: fill(t('room.share.message'), {url: joinUrl(roomId)}),
            }).catch(() => undefined);
          }}
        />
        <People room={room} />
        <View style={styles.section}>
          <Text variant="title" accessibilityRole="header">
            {t('room.vibes.title')}
          </Text>
          <View style={styles.chips}>
            {VIBE_CHIPS.map(chip => (
              <Chip
                key={chip}
                label={chipLabel(chip)}
                selected={chips.includes(chip)}
                onPress={() => controller.setChips(toggleChip(chips, chip))}
              />
            ))}
          </View>
        </View>
        {isHost(room) ? (
          <Button label={t('room.start')} onPress={controller.start} />
        ) : (
          <Text color="secondary" accessibilityLiveRegion="polite">
            {t('room.start.wait')}
          </Text>
        )}
      </>
    );
  } else if (room.status === 'voting') {
    const card = nextCard(room);
    body = (
      <>
        {card !== null ? (
          <>
            <Text color="secondary" accessibilityLiveRegion="polite">
              {fill(t('room.card.position'), {
                position: answeredCount(room) + 1,
                total: room.deck.length,
              })}
            </Text>
            <SwipeCard
              key={card.tmdbId}
              card={card}
              onAnswer={verdict => controller.swipe(card.tmdbId, verdict)}
            />
            <Text variant="caption" color="secondary">
              {t('room.card.hint')}
            </Text>
          </>
        ) : (
          <Text accessibilityLiveRegion="polite">{t('room.waiting')}</Text>
        )}
        <People room={room} />
        {isHost(room) && (
          <Button
            variant="secondary"
            label={t('room.finish')}
            onPress={controller.finish}
          />
        )}
      </>
    );
  } else if (room.status === 'mediating') {
    body = (
      <View style={styles.center} accessibilityLiveRegion="polite">
        <ActivityIndicator color={colors.text.primary} />
        <Text>{t('room.mediating')}</Text>
      </View>
    );
  } else {
    const picks = room.result?.picks ?? [];
    body =
      picks.length === 0 ? (
        <StateView title={t('room.result.none')} />
      ) : (
        <View style={styles.section}>
          <Text variant="title" accessibilityRole="header">
            {t('room.result.title')}
          </Text>
          {picks.map((pick, index) => {
            const lines = [
              whereLabel(pick),
              pick.rationale,
              fill(t('room.result.fit'), {percent: fitPercent(pick.minFit)}),
            ].filter(Boolean);
            const content = (
              <>
                <Text variant="title">{`${index + 1}. ${pick.title}`}</Text>
                {lines.map(line => (
                  <Text key={line} color="secondary">
                    {line}
                  </Text>
                ))}
              </>
            );
            const style = [
              styles.pick,
              {
                backgroundColor: colors.surface.elevated,
                borderColor: colors.border.subtle,
              },
            ];
            return onOpenMovie ? (
              <Pressable
                key={pick.tmdbId}
                accessibilityLabel={[pick.title, ...lines].join(', ')}
                onPress={() =>
                  onOpenMovie({id: pick.tmdbId, title: pick.title})
                }
                style={style}>
                {content}
              </Pressable>
            ) : (
              <View key={pick.tmdbId} accessible style={style}>
                {content}
              </View>
            );
          })}
          {/* The movies are of TMDB, and the streaming services of JustWatch. */}
          <AttributionFooter
            lines={[
              t('attribution.tmdb'),
              ...(picks.some(pick => pick.streamingOn.length > 0)
                ? [t('attribution.justwatch')]
                : []),
            ]}
          />
        </View>
      );
  }

  return (
    <View style={[styles.screen, {backgroundColor: colors.surface.canvas}]}>
      <ScreenHeader title={t('room.title')} onBack={leave} />
      {connection === 'offline' && (
        <Text
          color="secondary"
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          style={styles.notice}>
          {t('live.offline')}
        </Text>
      )}
      {room !== null && errorCode !== null && (
        <Text
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          style={[styles.notice, {color: colors.status.danger}]}>
          {roomErrorMessage(errorCode)}
        </Text>
      )}
      <ScrollView contentContainerStyle={styles.content}>{body}</ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  screen: {flex: 1},
  content: {gap: spacing.lg, padding: spacing.lg},
  section: {gap: spacing.sm},
  chips: {flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm},
  center: {alignItems: 'center', gap: spacing.md, padding: spacing.xl},
  notice: {paddingHorizontal: spacing.lg, paddingTop: spacing.sm},
  pick: {
    gap: spacing.xs,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
  },
});
