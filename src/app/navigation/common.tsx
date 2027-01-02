import React, {ReactNode, useCallback, useMemo} from 'react';
import {StyleSheet, View} from 'react-native';
import {useFocusEffect, useNavigation} from '@react-navigation/native';
import {MovieSource, OpenMovie} from '@entities/movie';
import {onPageLeaveEvent, onPageViewEvent} from '@shared/lib/telemetry';
import {spacing} from '@shared/theme/themes';
import {RootNavigation} from './types';

// The navigation that the routes of more than one file use.

// Says when the user sees a screen and when the user goes from it.
export const usePageTelemetry = (pageID: string) =>
  useFocusEffect(
    useCallback(() => {
      onPageViewEvent({pageID});
      return () => onPageLeaveEvent({pageID});
    }, [pageID]),
  );

export const useMovieNavigation = () => {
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

// The buttons of the Profile tab that open a different screen.
export const ProfileLinks = ({children}: {children: ReactNode}) => (
  <View style={styles.links}>{children}</View>
);

const styles = StyleSheet.create({
  links: {gap: spacing.sm, paddingHorizontal: spacing.lg},
});
