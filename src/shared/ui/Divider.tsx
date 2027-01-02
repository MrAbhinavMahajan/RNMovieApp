import React from 'react';
import {StyleSheet, View} from 'react-native';
import {hiddenFromScreenReader} from '@shared/lib/a11y';
import {useTheme} from '@shared/theme/useTheme';

// The thin line between two groups of a card or a list.
export const Divider = () => {
  const {colors} = useTheme();
  return (
    <View
      {...hiddenFromScreenReader}
      style={[styles.line, {backgroundColor: colors.border.subtle}]}
    />
  );
};

const styles = StyleSheet.create({
  line: {height: StyleSheet.hairlineWidth, alignSelf: 'stretch'},
});
