import React, {ReactNode} from 'react';
import {StyleSheet, View} from 'react-native';
import {useTheme} from '@shared/theme/useTheme';
import {ScreenHeader, ScreenHeaderProps} from './ScreenHeader';

type ScreenProps = ScreenHeaderProps & {children: ReactNode};

// The full screen: the background of the theme, a header, and the content.
export const Screen = ({children, ...header}: ScreenProps) => {
  const {colors} = useTheme();
  return (
    <View style={[styles.screen, {backgroundColor: colors.surface.canvas}]}>
      <ScreenHeader {...header} />
      {children}
    </View>
  );
};

const styles = StyleSheet.create({screen: {flex: 1}});
