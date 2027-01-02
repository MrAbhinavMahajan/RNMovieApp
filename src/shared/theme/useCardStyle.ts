import {StyleSheet} from 'react-native';
import {radius, spacing, stroke} from './themes';
import {useTheme} from './useTheme';

// The raised box of a summary, a ticket, a review, a state. A style after it
// can change each value.
export const useCardStyle = () => {
  const {colors, elevation} = useTheme();
  return [
    styles.card,
    elevation.raised,
    {
      backgroundColor: colors.surface.elevated,
      borderColor: colors.border.subtle,
    },
  ];
};

const styles = StyleSheet.create({
  card: {
    gap: spacing.xs,
    padding: spacing.md,
    borderWidth: stroke.thin,
    borderRadius: radius.md,
  },
});
