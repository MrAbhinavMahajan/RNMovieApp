import React, {useState} from 'react';
import {ScrollView, StyleSheet, View} from 'react-native';
import {trackEvent} from '@shared/lib/analytics';
import {BffError} from '@shared/lib/bff';
import {t} from '@shared/lib/i18n';
import {logError} from '@shared/lib/telemetry';
import {spacing} from '@shared/theme/themes';
import {useTheme} from '@shared/theme/useTheme';
import {Button} from '@shared/ui/Button';
import {Chip} from '@shared/ui/Chip';
import {ScreenHeader} from '@shared/ui/ScreenHeader';
import {Text} from '@shared/ui/Text';
import {TextField} from '@shared/ui/TextField';
import {createRoom, signInAsGuest} from '../api/roomApi';
import {SERVICES} from '../model/room';

type RoomEntryScreenProps = {
  // With a room id, the screen joins that room as a guest. Without it, the
  // screen starts a new room.
  roomId?: string;
  // True: the user has an account, and joins with it.
  signedIn: boolean;
  cityId: string | null;
  defaultName: string;
  onEntered: (roomId: string, displayName: string) => void;
  onBack: () => void;
};

const NAME_MAX = 24;

export const RoomEntryScreen = ({
  roomId,
  signedIn,
  cityId,
  defaultName,
  onEntered,
  onBack,
}: RoomEntryScreenProps) => {
  const {colors} = useTheme();
  const isJoin = roomId !== undefined;
  const [name, setName] = useState(defaultName.slice(0, NAME_MAX));
  const [services, setServices] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const trimmed = name.trim();

  const enter = async () => {
    if (trimmed === '' || busy) {
      return;
    }
    if (!isJoin && services.length === 0 && cityId === null) {
      setError(t('room.entry.error.need'));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      if (isJoin) {
        if (!signedIn) {
          await signInAsGuest(roomId);
        }
        trackEvent('room_joined', {guest: !signedIn});
        onEntered(roomId, trimmed);
      } else {
        const room = await createRoom({cityId, providerNames: services});
        trackEvent('room_created', {
          services: services.length,
          theatres: cityId !== null,
        });
        onEntered(room.roomId, trimmed);
      }
    } catch (caught) {
      logError(`Room not entered: ${caught}`);
      setError(
        isJoin && caught instanceof BffError && caught.status === 404
          ? t('room.entry.error.link')
          : t('error.generic.subtitle'),
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={[styles.screen, {backgroundColor: colors.surface.canvas}]}>
      <ScreenHeader
        title={t(isJoin ? 'room.entry.join.title' : 'room.entry.create.title')}
        onBack={onBack}
      />
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled">
        <Text color="secondary">
          {t(isJoin ? 'room.entry.join.intro' : 'room.entry.create.intro')}
        </Text>
        <TextField
          label={t('room.entry.name')}
          value={name}
          onChangeText={setName}
          maxLength={NAME_MAX}
          autoCapitalize="words"
        />
        {!isJoin && (
          <View style={styles.section}>
            <Text variant="title" accessibilityRole="header">
              {t('room.entry.services')}
            </Text>
            <View style={styles.chips}>
              {SERVICES.map(service => (
                <Chip
                  key={service.id}
                  label={service.label}
                  selected={services.includes(service.id)}
                  onPress={() =>
                    setServices(current =>
                      current.includes(service.id)
                        ? current.filter(id => id !== service.id)
                        : [...current, service.id],
                    )
                  }
                />
              ))}
            </View>
            <Text variant="caption" color="secondary">
              {t(
                cityId === null ? 'room.entry.city.off' : 'room.entry.city.on',
              )}
            </Text>
          </View>
        )}
        {error !== null && (
          <Text
            accessibilityRole="alert"
            accessibilityLiveRegion="polite"
            style={{color: colors.status.danger}}>
            {error}
          </Text>
        )}
        <Button
          label={t(
            isJoin ? 'room.entry.join.action' : 'room.entry.create.action',
          )}
          onPress={enter}
          busy={busy}
        />
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  screen: {flex: 1},
  content: {gap: spacing.lg, padding: spacing.lg},
  section: {gap: spacing.sm},
  chips: {flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm},
});
