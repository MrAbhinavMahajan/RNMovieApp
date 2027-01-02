import React, {ComponentRef, ReactNode, useRef} from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {imageUrl} from '@entities/movie';
import {isLoadError} from '@shared/lib/feed';
import {t} from '@shared/lib/i18n';
import {ThemeMode, size, spacing, themeColors} from '@shared/theme/themes';
import {ThemePreference, useTheme, useThemeStore} from '@shared/theme/useTheme';
import {Icon} from '@shared/ui/Icon';
import {Pressable} from '@shared/ui/Pressable';
import {Quotation} from '@shared/ui/Quotation';
import {RadioRow} from '@shared/ui/RadioRow';
import {RemoteImage} from '@shared/ui/RemoteImage';
import {useScrollTop} from '@shared/ui/ScrollTopButton';
import {StateCard} from '@shared/ui/StateCard';
import {ErrorText, Heading, Text} from '@shared/ui/Text';
import {useAccount} from '../api/accountApi';
import {displayName} from '../model/account';

const AVATAR_SIZE = size.avatar;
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

  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const top = useScrollTop(animated =>
    scrollRef.current?.scrollTo({y: 0, animated}),
  );

  return (
    <View style={[styles.screen, {backgroundColor: colors.surface.canvas}]}>
      <ScrollView
        ref={scrollRef}
        {...top.listProps}
        contentContainerStyle={[
          styles.content,
          {paddingTop: insets.top + spacing.lg},
        ]}>
        {isLoadError(account) ? (
          <View accessibilityRole="alert" accessibilityLiveRegion="polite">
            <StateCard
              icon="error-outline"
              title={t('profile.error')}
              action={{label: t('common.retry'), onPress: account.refetch}}
            />
          </View>
        ) : (
          <View style={styles.identity}>
            <RemoteImage
              uri={imageUrl(account.data?.avatarPath ?? null, 'w185')}
              fallback={name.charAt(0)}
              style={styles.avatar}
            />
            <Text
              variant="display"
              accessibilityRole="header"
              numberOfLines={1}>
              {name}
            </Text>
          </View>
        )}

        <View style={styles.section} accessibilityRole="radiogroup">
          <Heading>{t('profile.theme')}</Heading>
          {PREFERENCES.map(option => (
            <RadioRow
              key={option}
              label={t(`profile.theme.${option}`)}
              checked={option === preference}
              onPress={() => setMode(option)}
            />
          ))}
        </View>

        {library}

        {signOutFailed && (
          <ErrorText style={styles.notice}>
            {t('error.generic.subtitle')}
          </ErrorText>
        )}
        <Pressable
          accessibilityLabel={t('auth.signOut.title')}
          accessibilityState={{busy: isSigningOut, disabled: isSigningOut}}
          disabled={isSigningOut}
          onPress={confirmSignOut}
          style={[styles.signOut, {backgroundColor: colors.surface.elevated}]}>
          <Text variant="title" color="danger" style={styles.grow}>
            {t('auth.signOut.title')}
          </Text>
          {isSigningOut ? (
            <ActivityIndicator color={colors.status.danger} />
          ) : (
            <Icon name="logout" color={colors.status.danger} />
          )}
        </Pressable>
        <Quotation title={t('quote.profile')} />
      </ScrollView>
      {top.button}
    </View>
  );
};

const styles = StyleSheet.create({
  screen: {flex: 1},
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
  notice: {paddingHorizontal: spacing.lg},
  signOut: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  grow: {flex: 1},
});
