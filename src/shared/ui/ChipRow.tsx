import React from 'react';
import {StyleSheet, View, ViewProps} from 'react-native';
import {spacing} from '@shared/theme/themes';

// Chips or buttons in a row that goes to the next line when it is full.
export const ChipRow = ({style, ...rest}: ViewProps) => (
  <View style={[styles.row, style]} {...rest} />
);

const styles = StyleSheet.create({
  row: {flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm},
});
