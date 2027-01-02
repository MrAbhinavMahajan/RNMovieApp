import React, {useState} from 'react';
import {StyleSheet, View} from 'react-native';
import WebView from 'react-native-webview';
import {APP_ORIGIN} from '@shared/config';
import {getLocale, t} from '@shared/lib/i18n';
import {radius, ratio, spacing} from '@shared/theme/themes';
import {ExternalLink, openExternally} from '@shared/ui/ExternalLink';
import {Skeleton} from '@shared/ui/Skeleton';
import {StateCard} from '@shared/ui/StateCard';
import {Text} from '@shared/ui/Text';
import {useTrailerKey} from '../api/detailsApi';
import {decideNavigation, trailerHtml, trailerWatchUrl} from '../model/trailer';

export const TrailerPlayer = ({movieId}: {movieId: number}) => {
  const {data: trailerKey, isPending} = useTrailerKey(movieId);
  const [failedKey, setFailedKey] = useState<string | null>(null);
  if (isPending) {
    return <Skeleton style={styles.player} />;
  }
  if (!trailerKey) {
    return null;
  }
  const openInYouTube = () => openExternally(trailerWatchUrl(trailerKey));
  if (failedKey === trailerKey) {
    return (
      <View style={[styles.player, styles.failed]} accessibilityRole="alert">
        <StateCard
          icon="error-outline"
          title={t('details.trailer.error')}
          action={{label: t('details.trailer.open'), onPress: openInYouTube}}
        />
      </View>
    );
  }
  return (
    <View>
      <View style={styles.player} accessibilityLabel={t('details.trailer')}>
        <WebView
          source={{
            html: trailerHtml(trailerKey, getLocale()),
            baseUrl: APP_ORIGIN,
          }}
          originWhitelist={['*']}
          allowsFullscreenVideo
          allowsInlineMediaPlayback
          mediaPlaybackRequiresUserAction
          scrollEnabled={false}
          onError={() => setFailedKey(trailerKey)}
          onHttpError={() => setFailedKey(trailerKey)}
          onShouldStartLoadWithRequest={request => {
            const decision = decideNavigation(request);
            if (decision === 'external') {
              openExternally(request.url);
            }
            return decision === 'allow';
          }}
        />
      </View>
      {/* YouTube shows some errors in the player, where the app cannot see them. */}
      <ExternalLink
        url={trailerWatchUrl(trailerKey)}
        label={t('details.trailer.open')}
        style={styles.link}>
        <Text variant="caption" color="secondary">
          {t('details.trailer.open')}
        </Text>
      </ExternalLink>
    </View>
  );
};

const styles = StyleSheet.create({
  player: {
    aspectRatio: ratio.trailer,
    marginHorizontal: spacing.sm,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  failed: {justifyContent: 'center'},
  link: {alignSelf: 'flex-end', marginRight: spacing.sm},
});
