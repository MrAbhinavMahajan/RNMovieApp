import React, {ReactNode} from 'react';
import {Alert, ScrollView, StyleSheet, View} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {imageUrl} from '@entities/movie';
import {isLoadError} from '@shared/lib/feed';
import {t} from '@shared/lib/i18n';
import {ThemeMode, spacing, themeColors} from '@shared/theme/themes';
import {ThemePreference, useTheme, useThemeStore} from '@shared/theme/useTheme';
import {Button} from '@shared/ui/Button';
import {Icon} from '@shared/ui/Icon';
import {Pressable} from '@shared/ui/Pressable';
import {RemoteImage} from '@shared/ui/RemoteImage';
import {StateView} from '@shared/ui/StateView';
import {Text} from '@shared/ui/Text';
import {useAccount} from '../api/accountApi';
import {displayName} from '../model/account';

const AVATAR_SIZE = 96;
const PREFERENCES: ThemePreference[] = [
  'system',
  ...(Object.keys(themeColors) as ThemeMode[]),
];

type ProfileScreenProps = {
  accountId: string;
  library: ReactNode;
  onSignOut: () => void;
  isSigningOut: boolean;
  signOutFailed: boolean;
};

export const ProfileScreen = ({
  accountId,
  library,
  onSignOut,
  isSigningOut,
  signOutFailed,
}: ProfileScreenProps) => {
  const {colors, preference} = useTheme();
  const setMode = useThemeStore(state => state.setMode);
  const insets = useSafeAreaInsets();
  const account = useAccount(accountId);
  const name = account.data ? displayName(account.data) : t('common.loading');

  const confirmSignOut = () =>
    Alert.alert(t('auth.signOut.title'), t('auth.signOut.confirm'), [
      {text: t('common.cancel'), style: 'cancel'},
      {text: t('common.confirm'), style: 'destructive', onPress: onSignOut},
    ]);

  return (
    <ScrollView
      style={{backgroundColor: colors.surface.canvas}}
      contentContainerStyle={[
        styles.content,
        {paddingTop: insets.top + spacing.lg},
      ]}>
      {isLoadError(account) ? (
        <View accessibilityRole="alert" accessibilityLiveRegion="polite">
          <StateView
            title={t('profile.error')}
            actionLabel={t('common.retry')}
            onAction={account.refetch}
          />
        </View>
      ) : (
        <View style={styles.identity}>
          <RemoteImage
            uri={imageUrl(account.data?.avatarPath ?? null, 'w185')}
            fallback={name.charAt(0)}
            style={styles.avatar}
          />
          <Text variant="display" accessibilityRole="header" numberOfLines={1}>
            {name}
          </Text>
        </View>
      )}

      <View style={styles.section} accessibilityRole="radiogroup">
        <Text variant="title" accessibilityRole="header">
          {t('profile.theme')}
        </Text>
        {PREFERENCES.map(option => (
          <Pressable
            key={option}
            accessibilityRole="radio"
            accessibilityLabel={t(`profile.theme.${option}`)}
            accessibilityState={{checked: option === preference}}
            onPress={() => setMode(option)}
            style={styles.option}>
            <Icon
              name={
                option === preference
                  ? 'radio-button-checked'
                  : 'radio-button-unchecked'
              }
            />
            <Text>{t(`profile.theme.${option}`)}</Text>
          </Pressable>
        ))}
      </View>

      {library}

      <View style={styles.section}>
        {signOutFailed && (
          <Text
            accessibilityRole="alert"
            accessibilityLiveRegion="polite"
            style={{color: colors.status.danger}}>
            {t('error.generic.subtitle')}
          </Text>
        )}
        <Button
          variant="secondary"
          label={t('auth.signOut.title')}
          onPress={confirmSignOut}
          busy={isSigningOut}
        />
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  content: {gap: spacing.xl, paddingBottom: spacing.lg},
  identity: {
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
  },
  avatar: {
    width: AVATAR_SIZE,
    height: AVATAR_SIZE,
    borderRadius: AVATAR_SIZE / 2,
  },
  section: {gap: spacing.sm, paddingHorizontal: spacing.lg},
  option: {flexDirection: 'row', alignItems: 'center', gap: spacing.sm},
});
