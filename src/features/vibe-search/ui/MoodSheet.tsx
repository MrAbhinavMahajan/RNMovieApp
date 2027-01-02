import type {MoodName} from '@contracts';
import {MoodSchema} from '@contracts';
import React from 'react';
import {ScrollView, StyleSheet, View} from 'react-native';
import {fill, t} from '@shared/lib/i18n';
import {radius, spacing} from '@shared/theme/themes';
import {useTheme} from '@shared/theme/useTheme';
import {Pressable} from '@shared/ui/Pressable';
import {Sheet} from '@shared/ui/Sheet';
import {Skeleton} from '@shared/ui/Skeleton';
import {ErrorView} from '@shared/ui/StateView';
import {Text} from '@shared/ui/Text';
import {useMoods} from '../api/vibeApi';
import {moodLabel} from '../model/vibe';

type MoodSheetProps = {
  visible: boolean;
  selected: MoodName | null;
  onSelect: (mood: MoodName | null) => void;
  onClose: () => void;
};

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
      accessibilityState={{selected}}
      onPress={onPress}
      style={[
        styles.row,
        {borderColor: selected ? colors.action.primary : colors.border.subtle},
      ]}>
      {/* The name says the mood. The colors are for the eye only. */}
      <View
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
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
      {moods.isError && moods.data === undefined ? (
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
          {moods.data === undefined ? (
            <Skeleton style={styles.skeleton} />
          ) : (
            moods.data.flatMap(item => {
              // A mood that this version of the app does not know is left out.
              const mood = MoodSchema.safeParse(item.mood);
              return mood.success
                ? [
                    <Row
                      key={item.mood}
                      label={moodLabel(item.mood)}
                      detail={fill(t('vibe.mood.count'), {count: item.count})}
                      swatches={item.swatches}
                      selected={selected === mood.data}
                      onPress={() => choose(mood.data)}
                    />,
                  ]
                : [];
            })
          )}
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
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.sm,
  },
  strip: {
    flexDirection: 'row',
    width: 64,
    height: 36,
    borderWidth: 1,
    borderRadius: radius.md,
    overflow: 'hidden',
  },
  band: {flex: 1},
  rowText: {flex: 1},
  skeleton: {height: 56, borderRadius: radius.md},
});
