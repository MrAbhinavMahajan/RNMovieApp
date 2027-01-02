import React from 'react';
import {StyleSheet} from 'react-native';
import {Icon, IconName} from './Icon';
import {Pressable, ScalePressable} from './Pressable';

type IconButtonProps = {
  icon: IconName;
  label: string;
  onPress: () => void;
  color?: string;
  // 'scale': the button gets smaller under the finger.
  feedback?: 'scale';
};

export const IconButton = ({
  icon,
  label,
  onPress,
  color,
  feedback,
}: IconButtonProps) => {
  const Target = feedback === 'scale' ? ScalePressable : Pressable;
  return (
    <Target accessibilityLabel={label} onPress={onPress} style={styles.button}>
      <Icon name={icon} color={color} />
    </Target>
  );
};

const styles = StyleSheet.create({
  button: {alignItems: 'center', justifyContent: 'center'},
});
