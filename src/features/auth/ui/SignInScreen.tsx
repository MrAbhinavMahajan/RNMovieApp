import React from 'react';
import {ScrollView, StyleSheet, View} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {MessageKey, t} from '@shared/lib/i18n';
import {radius, spacing} from '@shared/theme/themes';
import {useTheme} from '@shared/theme/useTheme';
import {Button} from '@shared/ui/Button';
import {Text} from '@shared/ui/Text';
import {Session} from '../model/session';
import {useSignIn} from '../hooks/useSignIn';

const STEP_KEYS: MessageKey[] = [
  'auth.signIn.step.start',
  'auth.signIn.step.approve',
  'auth.signIn.step.finish',
];

type SignInScreenProps = {
  onSignedIn: (session: Session) => Promise<void>;
};

export const SignInScreen = ({onSignedIn}: SignInScreenProps) => {
  const {colors} = useTheme();
  const insets = useSafeAreaInsets();
  const {state, start, openApproval, finish, restart} = useSignIn(onSignedIn);

  const isApproval = state.step === 'approval';
  const isOpened = state.step === 'exchanging' || (isApproval && state.opened);
  const currentStep = isOpened ? 2 : isApproval ? 1 : 0;
  const error =
    state.step === 'idle' || state.step === 'approval'
      ? state.error
      : undefined;
  const primaryAction = [
    {label: t('auth.signIn.action.start'), onPress: start},
    {label: t('auth.signIn.action.approve'), onPress: openApproval},
    {label: t('auth.signIn.action.finish'), onPress: finish},
  ][currentStep];

  return (
    <ScrollView
      style={{backgroundColor: colors.surface.canvas}}
      contentContainerStyle={[
        styles.content,
        {
          paddingTop: insets.top + spacing.xl,
          paddingBottom: insets.bottom + spacing.xl,
        },
      ]}>
      <Text variant="display" accessibilityRole="header">
        {t('auth.signIn.title')}
      </Text>
      <Text color="secondary">{t('auth.signIn.intro')}</Text>

      <View
        style={[
          styles.steps,
          {
            backgroundColor: colors.surface.elevated,
            borderColor: colors.border.subtle,
          },
        ]}>
        {STEP_KEYS.map((key, index) => {
          const isDone = index < currentStep;
          const isCurrent = index === currentStep;
          return (
            <Text
              key={key}
              variant={isCurrent ? 'title' : 'body'}
              color={isCurrent ? 'primary' : 'secondary'}
              accessibilityState={{selected: isCurrent}}
              accessibilityLabel={
                isDone ? `${t(key)}, ${t('auth.signIn.step.done')}` : undefined
              }>
              {isDone ? '✓' : `${index + 1}.`} {t(key)}
            </Text>
          );
        })}
      </View>

      {error && (
        <Text
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          style={{color: colors.status.danger}}>
          {t(`auth.signIn.error.${error}`)}
        </Text>
      )}

      <Button
        label={primaryAction.label}
        onPress={primaryAction.onPress}
        busy={state.step === 'requesting' || state.step === 'exchanging'}
      />
      {isApproval && state.opened && (
        <Button
          variant="secondary"
          label={t('auth.signIn.action.approve')}
          onPress={openApproval}
        />
      )}
      {isApproval && (
        <Button
          variant="secondary"
          label={t('auth.signIn.action.restart')}
          onPress={restart}
        />
      )}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  content: {flexGrow: 1, gap: spacing.lg, paddingHorizontal: spacing.lg},
  steps: {
    borderWidth: 1,
    borderRadius: radius.md,
    gap: spacing.md,
    padding: spacing.lg,
  },
});
