import React from 'react';
import {StyleSheet, View} from 'react-native';
import {t} from '@shared/lib/i18n';
import {spacing} from '@shared/theme/themes';
import {IconButton} from './IconButton';
import {Text} from './Text';

type StepperProps = {
  label: string;
  value: number;
  min?: number;
  max: number;
  onChange: (value: number) => void;
};

export const Stepper = ({
  label,
  value,
  min = 0,
  max,
  onChange,
}: StepperProps) => (
  <View
    accessible={false}
    accessibilityRole="adjustable"
    accessibilityLabel={label}
    accessibilityValue={{min, max, now: value}}
    style={styles.stepper}>
    <IconButton
      icon="remove"
      label={`${t('common.decrease')}: ${label}`}
      onPress={() => onChange(Math.max(min, value - 1))}
    />
    <Text variant="title" accessibilityLabel={`${label}: ${value}`}>
      {value}
    </Text>
    <IconButton
      icon="add"
      label={`${t('common.increase')}: ${label}`}
      onPress={() => onChange(Math.min(max, value + 1))}
    />
  </View>
);

const styles = StyleSheet.create({
  stepper: {flexDirection: 'row', alignItems: 'center', gap: spacing.sm},
});
