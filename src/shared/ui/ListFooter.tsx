import React from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  StyleSheet,
  View,
} from 'react-native';
import {Feed} from '@shared/lib/feed';
import {t} from '@shared/lib/i18n';
import {spacing} from '@shared/theme/themes';
import {useTheme} from '@shared/theme/useTheme';
import {Button} from './Button';

type ListFooterProps = Pick<
  Feed,
  'isFetchingNextPage' | 'nextPageFailed' | 'onEndReached'
>;

// The end of a paged list: a spinner for the next page, or a retry when it failed.
export const ListFooter = ({
  isFetchingNextPage,
  nextPageFailed,
  onEndReached,
}: ListFooterProps) => {
  const {colors} = useTheme();
  if (isFetchingNextPage) {
    return (
      <ActivityIndicator
        accessibilityLabel={t('common.loading')}
        color={colors.text.primary}
        style={styles.footer}
      />
    );
  }
  return nextPageFailed ? (
    <View style={styles.footer}>
      <Button
        variant="secondary"
        label={t('common.retry')}
        onPress={onEndReached}
      />
    </View>
  ) : null;
};

// The props of a FlatList that shows a feed: paging, refresh, and the footer.
export const feedListProps = (feed: Omit<Feed, 'isError'>) => ({
  onEndReached: feed.onEndReached,
  onEndReachedThreshold: 2,
  refreshControl: (
    <RefreshControl refreshing={feed.isRefreshing} onRefresh={feed.onRefresh} />
  ),
  ListFooterComponent: <ListFooter {...feed} />,
});

const styles = StyleSheet.create({
  footer: {alignItems: 'center', padding: spacing.lg},
});
