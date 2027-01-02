import React, {useMemo, useState} from 'react';
import {StyleSheet, View} from 'react-native';
import {useNavigation} from '@react-navigation/native';
import {useBookingStore} from '@entities/booking';
import {OpenMovie} from '@entities/movie';
import {CompanionSheet, hasWatchedTicket} from '@features/ai-companion';
import {AlertsInbox, AtmosphereSection} from '@features/atmosphere';
import {useSessionStore} from '@features/auth';
import {DnaScreen} from '@features/cinema-dna';
import {RoomEntryScreen, RoomScreen} from '@features/group-consensus';
import {useLibrary} from '@features/library';
import {useFlag} from '@shared/lib/flags';
import {t} from '@shared/lib/i18n';
import {spacing} from '@shared/theme/themes';
import {Button} from '@shared/ui/Button';
import {withErrorBoundary} from '../ErrorBoundary';
import {RootNavigation, RouteProps} from './types';

// The routes and the entry points of the features that have a flag. A
// feature whose flag is off has no route and no button.

const useSignedIn = (): boolean =>
  useSessionStore(state => state.accountId !== null);

const useOpenMovie = (): OpenMovie => {
  const navigation = useNavigation<RootNavigation>();
  return ({id, title}) =>
    navigation.navigate('MovieDetails', {movieId: id, title});
};

// Goes back, or to the first screen when the room opened from a link.
const useLeave = () => {
  const navigation = useNavigation<RootNavigation>();
  const signedIn = useSignedIn();
  return () => {
    if (navigation.canGoBack()) {
      navigation.goBack();
    } else {
      navigation.reset({
        index: 0,
        routes: [{name: signedIn ? 'MainTabs' : 'SignIn'}],
      });
    }
  };
};

export const RoomEntryRoute = withErrorBoundary(
  ({navigation}: RouteProps<'RoomEntry'>) => (
    <RoomEntryScreen
      signedIn
      cityId={useBookingStore(state => state.cityId)}
      defaultName=""
      onEntered={(roomId, displayName) =>
        navigation.replace('Room', {roomId, displayName})
      }
      onBack={() => navigation.goBack()}
    />
  ),
);

// The screen of a room link. A user with no account joins as a guest.
export const RoomJoinRoute = withErrorBoundary(
  ({route, navigation}: RouteProps<'RoomJoin'>) => {
    const signedIn = useSignedIn();
    const leave = useLeave();
    return (
      <RoomEntryScreen
        roomId={route.params.roomId}
        signedIn={signedIn}
        cityId={null}
        defaultName=""
        onEntered={(roomId, displayName) =>
          navigation.replace('Room', {roomId, displayName})
        }
        onBack={leave}
      />
    );
  },
);

export const RoomRoute = withErrorBoundary(({route}: RouteProps<'Room'>) => {
  const signedIn = useSignedIn();
  const leave = useLeave();
  const openMovie = useOpenMovie();
  return (
    <RoomScreen
      roomId={route.params.roomId}
      displayName={route.params.displayName}
      onOpenMovie={signedIn ? openMovie : undefined}
      onLeave={leave}
    />
  );
});

export const CinemaDnaRoute = withErrorBoundary(
  ({route, navigation}: RouteProps<'CinemaDna'>) => {
    const accountId = useSessionStore(state => state.accountId) ?? '';
    const openMovie = useOpenMovie();
    const rated = useLibrary('rated', accountId);
    const favorites = useLibrary('favorites', accountId);
    // A list that failed counts as empty, so the other list still gives a taste.
    const settled =
      (rated.data !== undefined || rated.isError) &&
      (favorites.data !== undefined || favorites.isError);
    const tasteMovieIds = useMemo(
      () =>
        settled
          ? [
              ...new Set(
                [...(rated.data ?? []), ...(favorites.data ?? [])].map(
                  movie => movie.id,
                ),
              ),
            ]
          : undefined,
      [settled, rated.data, favorites.data],
    );
    return (
      <DnaScreen
        startKey={route.params?.nodeKey}
        startLabel={route.params?.label}
        tasteMovieIds={tasteMovieIds}
        onOpenMovie={openMovie}
        onBack={() => navigation.goBack()}
      />
    );
  },
);

// The parts of the movie page that come from the new features.
export const MovieExtras = ({
  movieId,
  title,
}: {
  movieId: number;
  title: string;
}) => {
  const navigation = useNavigation<RootNavigation>();
  const companion = useFlag('ai_companion');
  const dna = useFlag('cinema_dna');
  const atmosphere = useFlag('atmosphere');
  const cityId = useBookingStore(state => state.cityId);
  const tickets = useBookingStore(state => state.tickets);
  const [companionOpen, setCompanionOpen] = useState(false);
  if (!companion && !dna && !atmosphere) {
    return null;
  }
  return (
    <>
      {companion && (
        <Button
          variant="secondary"
          label={t('companion.open')}
          onPress={() => setCompanionOpen(true)}
        />
      )}
      {dna && (
        <Button
          variant="secondary"
          label={t('dna.open')}
          onPress={() =>
            navigation.navigate('CinemaDna', {
              nodeKey: `movie:${movieId}`,
              label: title,
            })
          }
        />
      )}
      {atmosphere && <AtmosphereSection movieId={movieId} cityId={cityId} />}
      {/* The sheet opens a socket, so it exists when open only. */}
      {companion && companionOpen && (
        <CompanionSheet
          movieId={movieId}
          visible
          watched={hasWatchedTicket(tickets, title, Date.now())}
          onClose={() => setCompanionOpen(false)}
        />
      )}
    </>
  );
};

// The entries of the Profile tab for the new features.
export const ProfileExtras = ({onOpenMovie}: {onOpenMovie: OpenMovie}) => {
  const navigation = useNavigation<RootNavigation>();
  const rooms = useFlag('group_consensus');
  const dna = useFlag('cinema_dna');
  const atmosphere = useFlag('atmosphere');
  if (!rooms && !dna && !atmosphere) {
    return null;
  }
  return (
    <>
      {atmosphere && <AlertsInbox onOpenMovie={onOpenMovie} />}
      {(rooms || dna) && (
        <View style={styles.links}>
          {rooms && (
            <Button
              variant="secondary"
              label={t('profile.together')}
              onPress={() => navigation.navigate('RoomEntry')}
            />
          )}
          {dna && (
            <Button
              variant="secondary"
              label={t('profile.taste')}
              onPress={() => navigation.navigate('CinemaDna')}
            />
          )}
        </View>
      )}
    </>
  );
};

const styles = StyleSheet.create({
  links: {gap: spacing.sm, paddingHorizontal: spacing.lg},
});
