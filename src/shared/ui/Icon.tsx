import React, {ComponentProps} from 'react';
import MaterialIcon from '@react-native-vector-icons/material-icons';
import {useTheme} from '@shared/theme/useTheme';

export type IconName = ComponentProps<typeof MaterialIcon>['name'];

type IconProps = {name: IconName; size?: number; color?: string};

export const Icon = ({name, size = 24, color}: IconProps) => {
  const {colors} = useTheme();
  return (
    <MaterialIcon
      name={name}
      size={size}
      color={color ?? colors.text.primary}
    />
  );
};
