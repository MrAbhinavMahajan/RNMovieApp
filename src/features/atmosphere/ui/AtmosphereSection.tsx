import React from 'react';
import {Linking, StyleSheet, View} from 'react-native';
import {trackEvent} from '@shared/lib/analytics';
import {fill, t} from '@shared/lib/i18n';
import {spacing} from '@shared/theme/themes';
import {useTheme} from '@shared/theme/useTheme';
import {Chip} from '@shared/ui/Chip';
import {Pressable} from '@shared/ui/Pressable';
import {Text} from '@shared/ui/Text';
import {useAlerts, useAtmosphere, useSetAlert} from '../api/atmosphereApi';
import {AlertKind, alertKindsOf, byKind, toggleKind} from '../model/atmosphere';

type AtmosphereSectionProps = {
  movieId: number;
  cityId: string | null;
};

const KINDS: AlertKind[] = ['theatre', 'ott'];

// The soundtrack, the books, albums and games with the feel of the movie,
// and the alerts. Each part shows when the server has it: with no answer,
// the movie page is as it was.
export const AtmosphereSection = ({
  movieId,
  cityId,
}: AtmosphereSectionProps) => {
  const {colors} = useTheme();
  const atmosphere = useAtmosphere(movieId);
  const alerts = useAlerts();
  const setAlert = useSetAlert(movieId, cityId);
  const kinds = alertKindsOf(alerts.data, movieId);
  const tracks = atmosphere.data?.tracks ?? [];
  const groups = byKind(atmosphere.data?.crossMedia ?? []);

  return (
    <View style={styles.section}>
      {alerts.data !== undefined && (
        <View style={styles.block}>
          <Text variant="title" accessibilityRole="header">
            {t('atmosphere.alert.title')}
          </Text>
          <View style={styles.chips}>
            {KINDS.map(kind => (
              <Chip
                key={kind}
                label={t(`atmosphere.alert.${kind}`)}
                selected={kinds.includes(kind)}
                onPress={() => {
                  const next = toggleKind(kinds, kind);
                  if (next.includes(kind)) {
                    trackEvent('alert_set', {kind});
                  }
                  setAlert.mutate(next);
                }}
              />
            ))}
          </View>
          {setAlert.isError && (
            <Text
              accessibilityRole="alert"
              accessibilityLiveRegion="polite"
              style={{color: colors.status.danger}}>
              {t('error.generic.subtitle')}
            </Text>
          )}
          <Text variant="caption" color="secondary">
            {t('atmosphere.alert.note')}
          </Text>
        </View>
      )}

      {tracks.length > 0 && (
        <View style={styles.block}>
          <Text variant="title" accessibilityRole="header">
            {t('atmosphere.tracks')}
          </Text>
          {tracks.map(track => {
            const line = `${track.title} · ${track.artist}`;
            const url = track.externalUrl;
            return url === null ? (
              <Text key={line}>{line}</Text>
            ) : (
              <Pressable
                key={line}
                accessibilityRole="link"
                accessibilityLabel={fill(t('atmosphere.track.open'), {
                  title: track.title,
                })}
                onPress={() => {
                  trackEvent('atmosphere_link_opened', {kind: 'track'});
                  Linking.openURL(url).catch(() => undefined);
                }}
                style={styles.link}>
                <Text style={{color: colors.action.primary}}>{line}</Text>
              </Pressable>
            );
          })}
        </View>
      )}

      {groups.length > 0 && (
        <View style={styles.block}>
          <Text variant="title" accessibilityRole="header">
            {t('atmosphere.cross')}
          </Text>
          {groups.map(group => (
            <View key={group.kind} style={styles.group}>
              <Text variant="caption" color="secondary">
                {t(`atmosphere.kind.${group.kind}`)}
              </Text>
              {group.items.map(item => (
                <View key={item.name} accessible>
                  <Text>{item.name}</Text>
                  {item.reason !== null && (
                    <Text variant="caption" color="secondary">
                      {item.reason}
                    </Text>
                  )}
                </View>
              ))}
            </View>
          ))}
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  section: {gap: spacing.lg},
  block: {gap: spacing.sm},
  group: {gap: spacing.xs},
  chips: {flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm},
  link: {justifyContent: 'center'},
});
