import React from 'react';
import {ScrollView, StyleSheet, View} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {MessageKey, t} from '@shared/lib/i18n';
import {spacing} from '@shared/theme/themes';
import {useCardStyle} from '@shared/theme/useCardStyle';
import {useTheme} from '@shared/theme/useTheme';
import {Button} from '@shared/ui/Button';
import {Quotation} from '@shared/ui/Quotation';
import {ErrorText, Text} from '@shared/ui/Text';
import {Session} from '../model/session';
import {useSignIn} from '../hooks/useSignIn';
import {signInStep} from '../model/signIn';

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
  const cardStyle = useCardStyle();
  const insets = useSafeAreaInsets();
  const {state, start, openApproval, finish, restart} = useSignIn(onSignedIn);

  const isApproval = state.step === 'approval';
  const currentStep = signInStep(state);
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

      <View style={[cardStyle, styles.steps]}>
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

      {error && <ErrorText>{t(`auth.signIn.error.${error}`)}</ErrorText>}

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
      <Quotation title={t('quote.signIn')} />
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  content: {flexGrow: 1, gap: spacing.lg, paddingHorizontal: spacing.lg},
  steps: {gap: spacing.md, padding: spacing.lg},
});
