import React, {useEffect} from 'react';
import {AppState, StatusBar} from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import {ThemeVeil} from '@shared/motion/ThemeVeil';
import {ToastHost} from '@shared/ui/Toast';
import {
  QueryClientProvider,
  focusManager,
  onlineManager,
} from '@tanstack/react-query';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import {recoverPayment, useBookingStore} from '@entities/booking';
import {expireSession, getAccessToken, useSessionStore} from '@features/auth';
import {dropEvents, flushEvents} from '@shared/lib/analytics';
import {configureBff, resetBffSession} from '@shared/lib/bff';
import {refreshFlags, resetFlags} from '@shared/lib/flags';
import {configureHttp} from '@shared/lib/http';
import {reportUncaughtErrors} from '@shared/lib/telemetry';
import {useTheme} from '@shared/theme/useTheme';
import {OfflineBanner} from '@shared/ui/OfflineBanner';
import {ErrorBoundary} from './ErrorBoundary';
import {RootNavigator} from './navigation/RootNavigator';
import {queryClient} from './queryClient';

configureHttp({
  baseUrl: 'https://api.themoviedb.org',
  getToken: async auth =>
    auth === 'user' ? getAccessToken() : process.env.TMDB_READ_ACCESS_TOKEN,
  onUnauthorized: expireSession,
});

// The server of the new features. Without BFF_BASE_URL the app has no
// server, each flag is off, and the app is as it was.
configureBff({
  baseUrl: process.env.BFF_BASE_URL,
  getTmdbToken: getAccessToken,
});

reportUncaughtErrors();

onlineManager.setEventListener(setOnline =>
  NetInfo.addEventListener(state => setOnline(!!state.isConnected)),
);

// Stale data is read again when the app comes back to the foreground.
focusManager.setEventListener(setFocused => {
  const subscription = AppState.addEventListener('change', state =>
    setFocused(state === 'active'),
  );
  return () => subscription.remove();
});

const App = () => {
  const {isDark} = useTheme();
  const accountId = useSessionStore(state => state.accountId);

  // One account must not see the cached data or the tickets of a different
  // account.
  useEffect(() => {
    if (accountId === null) {
      queryClient.clear();
      useBookingStore.getState().reset();
      dropEvents();
      resetBffSession();
      resetFlags();
    }
  }, [accountId]);

  // The flags are read at the sign-in, and again when the app comes back
  // to the foreground after their time limit.
  useEffect(() => {
    if (accountId === null) {
      return;
    }
    // A payment with no answer at the last end of the app.
    recoverPayment();
    refreshFlags(true);
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') {
        refreshFlags();
      } else {
        // The app can end in the background, so the events go now.
        flushEvents();
      }
    });
    return () => subscription.remove();
  }, [accountId]);

  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <ErrorBoundary>
          <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
          <OfflineBanner />
          <RootNavigator />
          <ThemeVeil />
          <ToastHost />
        </ErrorBoundary>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
};

export default App;
