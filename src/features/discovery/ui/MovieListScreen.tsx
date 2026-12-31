import React from 'react';
import {StyleSheet, View} from 'react-native';
import {
  MovieSource,
  OpenMovie,
  PosterGrid,
  useInfiniteMovies,
} from '@entities/movie';
import {toFeed} from '@shared/lib/feed';
import {t} from '@shared/lib/i18n';
import {useTheme} from '@shared/theme/useTheme';
import {IconButton} from '@shared/ui/IconButton';
import {ScreenHeader} from '@shared/ui/ScreenHeader';

type MovieListScreenProps = {
  title: string;
  source: MovieSource;
  onOpenMovie: OpenMovie;
  onBack: () => void;
  onSearch: () => void;
};

export const MovieListScreen = ({
  title,
  source,
  onOpenMovie,
  onBack,
  onSearch,
}: MovieListScreenProps) => {
  const {colors} = useTheme();
  const {items, ...feed} = toFeed(useInfiniteMovies(source));
  return (
    <View style={[styles.screen, {backgroundColor: colors.surface.canvas}]}>
      <ScreenHeader
        title={title}
        onBack={onBack}
        right={
          <IconButton
            icon="search"
            label={t('common.search')}
            onPress={onSearch}
          />
        }
      />
      <PosterGrid movies={items} onPressMovie={onOpenMovie} {...feed} />
    </View>
  );
};

const styles = StyleSheet.create({screen: {flex: 1}});
