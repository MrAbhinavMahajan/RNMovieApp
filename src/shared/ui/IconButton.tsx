import React from 'react';
import {StyleSheet} from 'react-native';
import {Icon, IconName} from './Icon';
import {Pressable} from './Pressable';

type IconButtonProps = {
  icon: IconName;
  label: string;
  onPress: () => void;
  color?: string;
};

export const IconButton = ({icon, label, onPress, color}: IconButtonProps) => (
  <Pressable accessibilityLabel={label} onPress={onPress} style={styles.button}>
    <Icon name={icon} color={color} />
  </Pressable>
);

const styles = StyleSheet.create({
  button: {alignItems: 'center', justifyContent: 'center'},
});
