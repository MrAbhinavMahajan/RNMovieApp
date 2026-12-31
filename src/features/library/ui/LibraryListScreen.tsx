import React, {useCallback, useState} from 'react';
import {Alert, StyleSheet, View} from 'react-native';
import {OpenMovie, PosterGrid} from '@entities/movie';
import {toFeed} from '@shared/lib/feed';
import {t} from '@shared/lib/i18n';
import {spacing} from '@shared/theme/themes';
import {useTheme} from '@shared/theme/useTheme';
import {IconButton} from '@shared/ui/IconButton';
import {ScreenHeader} from '@shared/ui/ScreenHeader';
import {Text} from '@shared/ui/Text';
import {useInfiniteLibrary, useSetMembership} from '../api/libraryApi';
import {LibraryKind, libraryEmptyKey, libraryTitleKey} from '../model/library';

type LibraryListScreenProps = {
  kind: LibraryKind;
  accountId: string;
  onOpenMovie: OpenMovie;
  onBack: () => void;
};

const removeLabel = (title: string) => `${t('library.remove')}: ${title}`;

// In edit mode, a press on a movie removes it from the list.
export const LibraryListScreen = ({
  kind,
  accountId,
  onOpenMovie,
  onBack,
}: LibraryListScreenProps) => {
  const {colors} = useTheme();
  const [isEditing, setEditing] = useState(false);
  const {items, ...feed} = toFeed(useInfiniteLibrary(kind, accountId));
  const {mutate, isError: removeFailed} = useSetMembership(kind, accountId);

  // The app cannot set a rating again, so that removal needs a confirmation.
  const remove: OpenMovie = useCallback(
    ({id, title}) => {
      const run = () => mutate({movieId: id, value: false});
      if (kind !== 'rated') {
        run();
        return;
      }
      Alert.alert(title, t('library.remove.rating'), [
        {text: t('common.cancel'), style: 'cancel'},
        {text: t('library.remove'), style: 'destructive', onPress: run},
      ]);
    },
    [kind, mutate],
  );

  return (
    <View style={[styles.screen, {backgroundColor: colors.surface.canvas}]}>
      <ScreenHeader
        title={t(libraryTitleKey(kind))}
        onBack={onBack}
        right={
          <IconButton
            icon={isEditing ? 'done' : 'edit'}
            label={t(isEditing ? 'library.editDone' : 'library.edit')}
            onPress={() => setEditing(value => !value)}
          />
        }
      />
      {removeFailed && (
        <Text
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          style={[styles.error, {color: colors.status.danger}]}>
          {t('library.remove.failed')}
        </Text>
      )}
      <PosterGrid
        movies={items}
        onPressMovie={isEditing ? remove : onOpenMovie}
        badge={isEditing ? 'delete-forever' : undefined}
        cardLabel={isEditing ? removeLabel : undefined}
        emptyMessage={t(libraryEmptyKey(kind))}
        {...feed}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  screen: {flex: 1},
  error: {paddingHorizontal: spacing.lg, paddingTop: spacing.sm},
});
