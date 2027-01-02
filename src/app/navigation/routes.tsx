import React, {useCallback, useMemo} from 'react';
import {StyleSheet, View} from 'react-native';
import {useHeaderHeight} from '@react-navigation/elements';
import {
  useFocusEffect,
  useIsFocused,
  useNavigation,
} from '@react-navigation/native';
import {NativeStackScreenProps} from '@react-navigation/native-stack';
import {useBookingStore} from '@entities/booking';
import {MovieSource, OpenMovie, listSource} from '@entities/movie';
import {SignInScreen, useSessionStore, useSignOut} from '@features/auth';
import {
  ExploreScreen,
  HomeScreen,
  MovieListScreen,
  SearchScreen,
} from '@features/discovery';
import {
  LibraryActions,
  LibraryListScreen,
  LibraryRails,
} from '@features/library';
import {ProfileScreen} from '@features/profile';
import {MovieDetailsScreen, parseSharePayload} from '@features/trailers';
import {VibeSearchScreen} from '@features/vibe-search';
import {t} from '@shared/lib/i18n';
import {onPageLeaveEvent, onPageViewEvent} from '@shared/lib/telemetry';
import {useTheme} from '@shared/theme/useTheme';
import {ScreenHeader} from '@shared/ui/ScreenHeader';
import {StateView} from '@shared/ui/StateView';
import {Button} from '@shared/ui/Button';
import {withErrorBoundary} from '../ErrorBoundary';
import {BookingLinks, useOpenBooking} from './bookingRoutes';
import {MovieExtras, ProfileExtras} from './featureRoutes';
import {RootNavigation, RootParamList} from './types';

// The routes connect the slices: they give each screen its navigation
// callbacks and the parts that come from a different slice. Each route has
// its own error boundary.

type RouteProps<Name extends keyof RootParamList> = NativeStackScreenProps<
  RootParamList,
  Name
>;

const usePageTelemetry = (pageID: string) =>
  useFocusEffect(
    useCallback(() => {
      onPageViewEvent({pageID});
      return () => onPageLeaveEvent({pageID});
    }, [pageID]),
  );

// These routes render only when a user is signed in.
const useAccountId = (): string =>
  useSessionStore(state => state.accountId) ?? '';

const useMovieNavigation = () => {
  const navigation = useNavigation<RootNavigation>();
  return useMemo(() => {
    const openMovie: OpenMovie = ({id, title}) =>
      navigation.navigate('MovieDetails', {movieId: id, title});
    return {
      openMovie,
      openList: (title: string, source: MovieSource) =>
        navigation.navigate('MovieList', {title, source}),
      back: () => navigation.goBack(),
    };
  }, [navigation]);
};

export const SignInRoute = withErrorBoundary(() => {
  const signIn = useSessionStore(state => state.signIn);
  return <SignInScreen onSignedIn={signIn} />;
});

export const HomeRoute = withErrorBoundary(() => {
  usePageTelemetry('HOME_SCREEN');
  const accountId = useAccountId();
  const {openMovie, openList} = useMovieNavigation();
  return (
    <HomeScreen
      accountId={accountId}
      isFocused={useIsFocused()}
      onOpenMovie={openMovie}
      onViewAll={listId =>
        openList(t(`movies.list.${listId}`), listSource(listId, accountId))
      }
    />
  );
});

export const SearchRoute = withErrorBoundary(({query}: {query: string}) => {
  usePageTelemetry('SEARCH_SCREEN');
  const {openMovie} = useMovieNavigation();
  return (
    <SearchScreen
      query={query}
      topInset={useHeaderHeight()}
      onOpenMovie={openMovie}
    />
  );
});

// The search by description, when its flag is on. The title search is its
// fallback: it shows while the user types and when the server is down.
export const VibeSearchRoute = withErrorBoundary(
  ({typed, submitted}: {typed: string; submitted: string}) => {
    usePageTelemetry('VIBE_SEARCH_SCREEN');
    const {openMovie} = useMovieNavigation();
    const cityId = useBookingStore(state => state.cityId);
    return (
      <VibeSearchScreen
        typed={typed}
        submitted={submitted}
        cityId={cityId}
        topInset={useHeaderHeight()}
        onOpenMovie={openMovie}
        fallback={
          <SearchScreen query={typed} topInset={0} onOpenMovie={openMovie} />
        }
      />
    );
  },
);

export const ExploreRoute = withErrorBoundary(() => {
  usePageTelemetry('EXPLORE_SCREEN');
  const {openMovie} = useMovieNavigation();
  return <ExploreScreen onOpenMovie={openMovie} />;
});

export const MovieListRoute = withErrorBoundary(
  ({route, navigation}: RouteProps<'MovieList'>) => {
    usePageTelemetry('MOVIE_VIEW_ALL_SCREEN');
    const {openMovie, back} = useMovieNavigation();
    return (
      <MovieListScreen
        title={route.params.title}
        source={route.params.source}
        onOpenMovie={openMovie}
        onBack={back}
        // popTo goes back to the tabs. navigate would put a second copy of
        // the tabs on top of this screen.
        onSearch={() => navigation.popTo('MainTabs', {screen: 'Search'})}
      />
    );
  },
);

// A shared link that does not name a movie.
const InvalidLink = ({onBack}: {onBack: () => void}) => {
  const {colors} = useTheme();
  return (
    <View style={[styles.screen, {backgroundColor: colors.surface.canvas}]}>
      <ScreenHeader title="" onBack={onBack} />
      <View accessibilityRole="alert" style={styles.message}>
        <StateView
          title={t('link.invalid.title')}
          message={t('link.invalid.subtitle')}
        />
      </View>
    </View>
  );
};

export const MovieDetailsRoute = withErrorBoundary(
  ({route, navigation}: RouteProps<'MovieDetails'>) => {
    usePageTelemetry('MOVIE_DETAILS_SCREEN');
    const accountId = useAccountId();
    const {openMovie, openList, back} = useMovieNavigation();
    const openBooking = useOpenBooking();
    const {payload, movieId: paramId, title: paramTitle = ''} = route.params;
    const link = payload ? parseSharePayload(payload) : null;
    const movieId = link?.movieId ?? paramId;
    const title = link?.title ?? paramTitle;

    if (movieId === undefined) {
      return (
        <InvalidLink
          onBack={() =>
            navigation.canGoBack() ? back() : navigation.popTo('MainTabs')
          }
        />
      );
    }
    return (
      <MovieDetailsScreen
        movieId={movieId}
        title={title}
        actions={<LibraryActions accountId={accountId} movieId={movieId} />}
        primaryAction={
          <>
            <Button
              label={t('booking.book')}
              onPress={() => openBooking(movieId, title)}
            />
            <MovieExtras movieId={movieId} title={title} />
          </>
        }
        onBack={back}
        onOpenMovie={openMovie}
        onViewAllSimilar={() =>
          openList(t('movies.list.similar'), {kind: 'similar', movieId})
        }
      />
    );
  },
);

export const ProfileRoute = withErrorBoundary(() => {
  usePageTelemetry('PROFILE_SCREEN');
  const accountId = useAccountId();
  const navigation = useNavigation<RootNavigation>();
  const {openMovie} = useMovieNavigation();
  const {signOut, isSigningOut, signOutFailed} = useSignOut();
  return (
    <ProfileScreen
      accountId={accountId}
      onSignOut={signOut}
      isSigningOut={isSigningOut}
      signOutFailed={signOutFailed}
      library={
        <>
          <BookingLinks />
          <ProfileExtras onOpenMovie={openMovie} />
          <LibraryRails
            accountId={accountId}
            onOpenMovie={openMovie}
            onViewAll={kind => navigation.navigate('LibraryList', {kind})}
          />
        </>
      }
    />
  );
});

export const LibraryListRoute = withErrorBoundary(
  ({route}: RouteProps<'LibraryList'>) => {
    usePageTelemetry('PROFILE_VIEW_ALL_SCREEN');
    const {openMovie, back} = useMovieNavigation();
    return (
      <LibraryListScreen
        kind={route.params.kind}
        accountId={useAccountId()}
        onOpenMovie={openMovie}
        onBack={back}
      />
    );
  },
);

const styles = StyleSheet.create({
  screen: {flex: 1},
  message: {flex: 1, justifyContent: 'center'},
});
