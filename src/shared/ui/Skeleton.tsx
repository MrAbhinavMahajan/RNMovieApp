import React from 'react';
import {StyleProp, StyleSheet, View, ViewStyle} from 'react-native';
import {radius} from '@shared/theme/themes';
import {useTheme} from '@shared/theme/useTheme';

export const Skeleton = ({style}: {style?: StyleProp<ViewStyle>}) => {
  const {colors} = useTheme();
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        styles.block,
        {backgroundColor: colors.surface.placeholder},
        style,
      ]}
    />
  );
};

const styles = StyleSheet.create({block: {borderRadius: radius.md}});
