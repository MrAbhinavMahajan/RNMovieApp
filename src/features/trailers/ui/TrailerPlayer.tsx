import React, {useState} from 'react';
import {Linking, StyleSheet, View} from 'react-native';
import WebView from 'react-native-webview';
import {APP_ORIGIN} from '@shared/config';
import {getLocale, t} from '@shared/lib/i18n';
import {radius} from '@shared/theme/themes';
import {Pressable} from '@shared/ui/Pressable';
import {Skeleton} from '@shared/ui/Skeleton';
import {StateView} from '@shared/ui/StateView';
import {Text} from '@shared/ui/Text';
import {useTrailerKey} from '../api/detailsApi';
import {decideNavigation, trailerHtml, trailerWatchUrl} from '../model/trailer';

const openExternally = (url: string) => {
  // The promise rejects when no app can open the URL.
  Linking.openURL(url).catch(() => undefined);
};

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
        <StateView
          title={t('details.trailer.error')}
          actionLabel={t('details.trailer.open')}
          onAction={openInYouTube}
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
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={t('details.trailer.open')}
        onPress={openInYouTube}
        style={styles.link}>
        <Text variant="caption" color="secondary">
          {t('details.trailer.open')}
        </Text>
      </Pressable>
    </View>
  );
};

const styles = StyleSheet.create({
  player: {aspectRatio: 16 / 9, borderRadius: radius.none},
  failed: {justifyContent: 'center'},
  link: {alignSelf: 'flex-end', justifyContent: 'center'},
});
