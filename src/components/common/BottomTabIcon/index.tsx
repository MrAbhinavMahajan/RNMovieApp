import React, {ComponentProps} from 'react';
import {View} from 'react-native';
import {TabInfo} from '@utilities/Tabs';
import {IconSize, MaterialIcon} from '../RNIcon';
import {styles} from './styles';

interface BottomTabIconProps extends TabInfo {
  label: string;
  iconName: ComponentProps<typeof MaterialIcon>['name'];
}

const BottomTabIcon = (props: BottomTabIconProps) => {
  const {focused, color, iconName} = props;

  return (
    <View style={styles.tabIconView}>
      <MaterialIcon name={iconName} size={IconSize.large} color={color} />
      {focused && <View style={[styles.indicator, {backgroundColor: color}]} />}
    </View>
  );
};

export default BottomTabIcon;
