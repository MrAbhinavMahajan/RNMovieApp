import React from 'react';
import {StyleProp, StyleSheet, View, ViewStyle} from 'react-native';
import {radius} from '@shared/theme/themes';
import {useTheme} from '@shared/theme/useTheme';

type SkeletonProps = {style?: StyleProp<ViewStyle>};

export const Skeleton = ({style}: SkeletonProps) => {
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

export const Skeletons = ({count, style}: SkeletonProps & {count: number}) => (
  <>
    {Array.from({length: count}, (_, index) => (
      <Skeleton key={index} style={style} />
    ))}
  </>
);

const styles = StyleSheet.create({block: {borderRadius: radius.md}});
