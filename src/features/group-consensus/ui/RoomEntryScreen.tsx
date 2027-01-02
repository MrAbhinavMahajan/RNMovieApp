import React, {useState} from 'react';
import {StyleSheet, View} from 'react-native';
import {BffError} from '@shared/lib/bff';
import {t} from '@shared/lib/i18n';
import {spacing} from '@shared/theme/themes';
import {Button} from '@shared/ui/Button';
import {Chip} from '@shared/ui/Chip';
import {ChipRow} from '@shared/ui/ChipRow';
import {FlowScreen} from '@shared/ui/FlowScreen';
import {ErrorText, Heading, Text} from '@shared/ui/Text';
import {TextField} from '@shared/ui/TextField';
import {RoomEntry, useEnterRoom} from '../hooks/useEnterRoom';
import {SERVICES} from '../model/room';

type RoomEntryScreenProps = {
  entry: RoomEntry;
  onEntered: (roomId: string, displayName: string) => void;
  onBack: () => void;
};

const NAME_MAX = 24;

export const RoomEntryScreen = ({
  entry,
  onEntered,
  onBack,
}: RoomEntryScreenProps) => {
  const isJoin = entry.mode === 'join';
  const [name, setName] = useState('');
  const [services, setServices] = useState<string[]>([]);
  // True: the host asked for a room with no service and no city.
  const [needsSource, setNeedsSource] = useState(false);
  const enter = useEnterRoom(entry, onEntered);
  const trimmed = name.trim();

  const submit = () => {
    if (trimmed === '' || enter.isPending) {
      return;
    }
    const hasNoSource =
      entry.mode === 'create' && services.length === 0 && entry.cityId === null;
    setNeedsSource(hasNoSource);
    if (!hasNoSource) {
      enter.mutate({name: trimmed, services});
    }
  };

  const errorMessage = (): string | null => {
    if (needsSource) {
      return t('room.entry.error.need');
    }
    if (!enter.isError) {
      return null;
    }
    const isDeadLink =
      isJoin && enter.error instanceof BffError && enter.error.status === 404;
    return t(isDeadLink ? 'room.entry.error.link' : 'error.generic.subtitle');
  };
  const error = errorMessage();

  return (
    <FlowScreen
      title={t(isJoin ? 'room.entry.join.title' : 'room.entry.create.title')}
      onBack={onBack}>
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
      {entry.mode === 'create' && (
        <View style={styles.section}>
          <Heading>{t('room.entry.services')}</Heading>
          <ChipRow>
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
          </ChipRow>
          <Text variant="caption" color="secondary">
            {t(
              entry.cityId === null
                ? 'room.entry.city.off'
                : 'room.entry.city.on',
            )}
          </Text>
        </View>
      )}
      {error !== null && <ErrorText>{error}</ErrorText>}
      <Button
        label={t(
          isJoin ? 'room.entry.join.action' : 'room.entry.create.action',
        )}
        onPress={submit}
        busy={enter.isPending}
      />
    </FlowScreen>
  );
};

const styles = StyleSheet.create({section: {gap: spacing.sm}});
