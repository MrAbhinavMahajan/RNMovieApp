import React, {memo} from 'react';
import {StyleSheet} from 'react-native';
import {radius} from '@shared/theme/themes';
import {useTheme} from '@shared/theme/useTheme';
import {Icon, IconName} from '@shared/ui/Icon';
import {Pressable} from '@shared/ui/Pressable';
import {Text} from '@shared/ui/Text';
import {SeatState} from '../model/seatView';

type SeatButtonProps = {
  id: string;
  number: number;
  state: SeatState;
  icon: IconName | null;
  label: string;
  onToggle: (seatId: string) => void;
};

// Primitive props and a stable onToggle: a press on one seat renders that
// seat, not the 80 seats of the map.
export const SeatButton = memo(
  ({id, number, state, icon, label, onToggle}: SeatButtonProps) => {
    const {colors} = useTheme();
    const isSelected = state === 'selected';
    const foreground = isSelected ? colors.text.onAction : colors.text.primary;
    return (
      <Pressable
        accessibilityRole="checkbox"
        accessibilityLabel={label}
        accessibilityState={{checked: isSelected, disabled: state === 'sold'}}
        disabled={state === 'sold'}
        onPress={() => onToggle(id)}
        style={[
          styles.seat,
          {
            borderColor: colors.text.primary,
            backgroundColor: isSelected
              ? colors.action.primary
              : state === 'sold'
              ? colors.surface.placeholder
              : colors.surface.elevated,
          },
        ]}>
        {icon !== null ? (
          <Icon name={icon} size={20} color={foreground} />
        ) : (
          <Text variant="caption">{number}</Text>
        )}
      </Pressable>
    );
  },
);

const styles = StyleSheet.create({
  seat: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: radius.md,
  },
});
