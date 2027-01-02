import type {MoodName} from '@contracts';
import {MoodSchema} from '@contracts';
import React from 'react';
import {ScrollView, StyleSheet, View} from 'react-native';
import {isLoadError} from '@shared/lib/feed';
import {fill, t} from '@shared/lib/i18n';
import {radius, spacing, stroke} from '@shared/theme/themes';
import {useTheme} from '@shared/theme/useTheme';
import {Pressable} from '@shared/ui/Pressable';
import {Sheet} from '@shared/ui/Sheet';
import {Skeleton} from '@shared/ui/Skeleton';
import {ErrorView} from '@shared/ui/StateView';
import {Text} from '@shared/ui/Text';
import {hiddenFromScreenReader} from '@shared/ui/a11y';
import {useMoods} from '../api/vibeApi';
import {moodLabel} from '../model/vibe';

type MoodSheetProps = {
  visible: boolean;
  selected: MoodName | null;
  onSelect: (mood: MoodName | null) => void;
  onClose: () => void;
};

const STRIP_WIDTH = 64;
const STRIP_HEIGHT = 36;

type RowProps = {
  label: string;
  detail?: string;
  swatches?: string[];
  selected: boolean;
  onPress: () => void;
};

const Row = ({label, detail, swatches = [], selected, onPress}: RowProps) => {
  const {colors} = useTheme();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={detail ? `${label}, ${detail}` : label}
      accessibilityState={{checked: selected}}
      onPress={onPress}
      style={[
        styles.row,
        {borderColor: selected ? colors.action.primary : colors.border.subtle},
      ]}>
      {/* The name says the mood. The colors are for the eye only. */}
      <View
        {...hiddenFromScreenReader}
        style={[styles.strip, {borderColor: colors.border.subtle}]}>
        {swatches.map((hex, index) => (
          <View
            key={`${hex}-${index}`}
            style={[styles.band, {backgroundColor: hex}]}
          />
        ))}
      </View>
      <View style={styles.rowText}>
        <Text variant="title">{label}</Text>
        {detail !== undefined && <Text color="secondary">{detail}</Text>}
      </View>
    </Pressable>
  );
};

// The moods that have a movie, each with the colors of one of its movies.
export const MoodSheet = ({
  visible,
  selected,
  onSelect,
  onClose,
}: MoodSheetProps) => {
  const moods = useMoods();
  const choose = (mood: MoodName | null) => {
    onSelect(mood);
    onClose();
  };
  return (
    <Sheet
      visible={visible}
      title={t('vibe.mood.label')}
      closeLabel={t('vibe.mood.close')}
      onClose={onClose}>
      {isLoadError(moods) ? (
        <ErrorView onRetry={moods.refetch} />
      ) : (
        <ScrollView
          accessibilityRole="radiogroup"
          accessibilityLabel={t('vibe.mood.label')}
          contentContainerStyle={styles.list}>
          <Row
            label={t('vibe.mood.any')}
            selected={selected === null}
            onPress={() => choose(null)}
          />
          {moods.data === undefined && <Skeleton style={styles.skeleton} />}
          {moods.data?.map(item => {
            // A mood that this version of the app does not know is left out.
            const mood = MoodSchema.safeParse(item.mood).data;
            return (
              mood && (
                <Row
                  key={mood}
                  label={moodLabel(mood)}
                  detail={fill(t('vibe.mood.count'), {count: item.count})}
                  swatches={item.swatches}
                  selected={selected === mood}
                  onPress={() => choose(mood)}
                />
              )
            );
          })}
        </ScrollView>
      )}
    </Sheet>
  );
};

const styles = StyleSheet.create({
  list: {gap: spacing.sm, paddingVertical: spacing.md},
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    borderWidth: stroke.thin,
    borderRadius: radius.md,
    padding: spacing.sm,
  },
  strip: {
    flexDirection: 'row',
    width: STRIP_WIDTH,
    height: STRIP_HEIGHT,
    borderWidth: stroke.thin,
    borderRadius: radius.md,
    overflow: 'hidden',
  },
  band: {flex: 1},
  rowText: {flex: 1},
  skeleton: {height: 56, borderRadius: radius.md},
});
