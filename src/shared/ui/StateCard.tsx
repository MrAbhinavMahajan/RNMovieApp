import React, {useEffect} from 'react';
import {AccessibilityInfo, Platform, StyleSheet, View} from 'react-native';
import {t} from '@shared/lib/i18n';
import {Enter} from '@shared/motion/Enter';
import {iconSize, spacing} from '@shared/theme/themes';
import {useCardStyle} from '@shared/theme/useCardStyle';
import {useTheme} from '@shared/theme/useTheme';
import {Icon, IconName} from './Icon';
import {Pressable} from './Pressable';
import {Text} from './Text';

type StateCardProps = {
  title: string;
  message?: string;
  icon?: IconName;
  // With an action, the card is a button that does it.
  action?: {label: string; onPress: () => void};
};

// A state of a screen that is not its content: nothing to show, or an
// error. An icon, a title and a message, on a raised card.
export const StateCard = ({
  title,
  message,
  icon = 'movie',
  action,
}: StateCardProps) => {
  const {colors} = useTheme();
  const style = [useCardStyle(), styles.card];
  const content = (
    <>
      <Icon name={icon} size={iconSize.xl} color={colors.text.secondary} />
      <Text variant="title" style={styles.text}>
        {title}
      </Text>
      {message !== undefined && (
        <Text color="secondary" style={styles.text}>
          {message}
        </Text>
      )}
      {action !== undefined && (
        <Text variant="caption" color="link">
          {action.label}
        </Text>
      )}
    </>
  );
  return (
    <Enter style={styles.frame}>
      {action === undefined ? (
        <View style={style}>{content}</View>
      ) : (
        <Pressable
          accessibilityLabel={action.label}
          accessibilityHint={[title, message].filter(Boolean).join('. ')}
          onPress={action.onPress}
          style={style}>
          {content}
        </Pressable>
      )}
    </Enter>
  );
};

export const ErrorCard = ({onRetry}: {onRetry: () => void}) => {
  // Android reads a live region. iOS needs the announcement, and Android
  // would say the error two times with it.
  useEffect(() => {
    if (Platform.OS === 'ios') {
      AccessibilityInfo.announceForAccessibility(t('error.generic.subtitle'));
    }
  }, []);
  return (
    <View accessibilityRole="alert" accessibilityLiveRegion="polite">
      <StateCard
        icon="error-outline"
        title={t('error.generic.title')}
        message={t('error.generic.subtitle')}
        action={{label: t('common.retry'), onPress: onRetry}}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  frame: {padding: spacing.sm},
  card: {alignItems: 'center', gap: spacing.sm, padding: spacing.xl},
  text: {textAlign: 'center'},
});
