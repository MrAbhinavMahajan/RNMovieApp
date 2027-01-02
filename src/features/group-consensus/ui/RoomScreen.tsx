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
import {APP_SCHEME} from '@shared/config';
import {trackEvent} from '@shared/lib/analytics';
import {fill, t} from '@shared/lib/i18n';
import {spacing} from '@shared/theme/themes';
import {useCardStyle} from '@shared/theme/useCardStyle';
import {useTheme} from '@shared/theme/useTheme';
import {AttributionFooter} from '@shared/ui/AttributionFooter';
import {Button} from '@shared/ui/Button';
import {Chip} from '@shared/ui/Chip';
import {ChipRow} from '@shared/ui/ChipRow';
import {Pressable} from '@shared/ui/Pressable';
import {Screen} from '@shared/ui/Screen';
import {StateCard} from '@shared/ui/StateCard';
import {ErrorText, Heading, Text} from '@shared/ui/Text';
import {RoomController, useRoom} from '../hooks/useRoom';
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

// The views of a room, one for each status. Each has the state of the
// server, and the ones with controls have the controller.
type StageProps = {room: RoomState; controller: RoomController};

const joinUrl = (roomId: string) => `${APP_SCHEME}://room/${roomId}`;

const People = ({room}: {room: RoomState}) => (
  <View style={styles.section}>
    <Heading accessibilityLiveRegion="polite">
      {`${t('room.people')} · ${room.participants.length}`}
    </Heading>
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

// Before the first state of the server: its refusal, or the wait for it.
const Entering = ({
  errorCode,
  onLeave,
}: {
  errorCode: string | null;
  onLeave: () => void;
}) => {
  const {colors} = useTheme();
  return errorCode !== null ? (
    <View accessibilityRole="alert" accessibilityLiveRegion="polite">
      <StateCard
        title={roomErrorMessage(errorCode)}
        action={{label: t('common.back'), onPress: onLeave}}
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
};

const Lobby = ({room, controller}: StageProps) => {
  const chips = me(room)?.chips ?? [];
  return (
    <>
      <Button
        variant="secondary"
        label={t('room.share')}
        onPress={() => {
          Share.share({
            message: fill(t('room.share.message'), {url: joinUrl(room.roomId)}),
          }).catch(() => undefined);
        }}
      />
      <People room={room} />
      <View style={styles.section}>
        <Heading>{t('room.vibes.title')}</Heading>
        <ChipRow>
          {VIBE_CHIPS.map(chip => (
            <Chip
              key={chip}
              label={chipLabel(chip)}
              selected={chips.includes(chip)}
              onPress={() => controller.setChips(toggleChip(chips, chip))}
            />
          ))}
        </ChipRow>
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
};

const Voting = ({room, controller}: StageProps) => {
  const card = nextCard(room);
  return (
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
};

const Mediating = () => {
  const {colors} = useTheme();
  return (
    <View style={styles.center} accessibilityLiveRegion="polite">
      <ActivityIndicator color={colors.text.primary} />
      <Text>{t('room.mediating')}</Text>
    </View>
  );
};

const Result = ({
  room,
  onOpenMovie,
}: {
  room: RoomState;
  onOpenMovie?: OpenMovie;
}) => {
  const cardStyle = useCardStyle();
  const picks = room.result?.picks ?? [];
  if (picks.length === 0) {
    return <StateCard title={t('room.result.none')} />;
  }
  return (
    <View style={styles.section}>
      <Heading>{t('room.result.title')}</Heading>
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
        return onOpenMovie ? (
          <Pressable
            key={pick.tmdbId}
            accessibilityLabel={[pick.title, ...lines].join(', ')}
            onPress={() => onOpenMovie({id: pick.tmdbId, title: pick.title})}
            style={cardStyle}>
            {content}
          </Pressable>
        ) : (
          <View key={pick.tmdbId} accessible style={cardStyle}>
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
};

const Stage = ({
  controller,
  onOpenMovie,
  onLeave,
}: {
  controller: RoomController;
  onOpenMovie?: OpenMovie;
  onLeave: () => void;
}) => {
  const {room, errorCode} = controller;
  if (room === null) {
    return <Entering errorCode={errorCode} onLeave={onLeave} />;
  }
  switch (room.status) {
    case 'expired':
      return (
        <StateCard
          title={t('room.expired')}
          action={{label: t('common.back'), onPress: onLeave}}
        />
      );
    case 'lobby':
      return <Lobby room={room} controller={controller} />;
    case 'voting':
      return <Voting room={room} controller={controller} />;
    case 'mediating':
      return <Mediating />;
    default:
      return <Result room={room} onOpenMovie={onOpenMovie} />;
  }
};

export const RoomScreen = ({
  roomId,
  displayName,
  onOpenMovie,
  onLeave,
}: RoomScreenProps) => {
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

  return (
    <Screen title={t('room.title')} onBack={leave}>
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
        <ErrorText style={styles.notice}>
          {roomErrorMessage(errorCode)}
        </ErrorText>
      )}
      <ScrollView contentContainerStyle={styles.content}>
        <Stage
          controller={controller}
          onOpenMovie={onOpenMovie}
          onLeave={onLeave}
        />
      </ScrollView>
    </Screen>
  );
};

const styles = StyleSheet.create({
  content: {gap: spacing.lg, padding: spacing.lg},
  section: {gap: spacing.sm},
  center: {alignItems: 'center', gap: spacing.md, padding: spacing.xl},
  notice: {paddingHorizontal: spacing.lg, paddingTop: spacing.sm},
});
