import {StyleSheet} from 'react-native';
import {radius, spacing} from './themes';
import {useTheme} from './useTheme';

// The raised box of a summary, a ticket, a review. A style after it can change
// each value.
export const useCardStyle = () => {
  const {colors} = useTheme();
  return [
    styles.card,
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
    borderWidth: 1,
    borderRadius: radius.md,
  },
});
