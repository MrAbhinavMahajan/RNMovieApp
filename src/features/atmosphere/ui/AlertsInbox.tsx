import React from 'react';
import {StyleSheet, View} from 'react-native';
import {OpenMovie} from '@entities/movie';
import {t} from '@shared/lib/i18n';
import {spacing} from '@shared/theme/themes';
import {Pressable} from '@shared/ui/Pressable';
import {Text} from '@shared/ui/Text';
import {useAlerts} from '../api/atmosphereApi';
import {firedAlerts, firedMessage} from '../model/atmosphere';

// The movies of the alerts that arrived. Nothing shows with no such movie.
export const AlertsInbox = ({onOpenMovie}: {onOpenMovie: OpenMovie}) => {
  const fired = firedAlerts(useAlerts().data);
  if (fired.length === 0) {
    return null;
  }
  return (
    <View style={styles.section} accessibilityLiveRegion="polite">
      <Text variant="title" accessibilityRole="header">
        {t('atmosphere.alerts.title')}
      </Text>
      {fired.map(alert => (
        <Pressable
          key={`${alert.tmdbId}-${alert.kind}`}
          accessibilityLabel={firedMessage(alert)}
          onPress={() =>
            onOpenMovie({id: alert.tmdbId, title: alert.title ?? ''})
          }
          style={styles.row}>
          <Text>{firedMessage(alert)}</Text>
        </Pressable>
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  section: {gap: spacing.xs, paddingHorizontal: spacing.lg},
  row: {justifyContent: 'center'},
});
