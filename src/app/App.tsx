import React, {useEffect} from 'react';
import {AppState, StatusBar} from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import {
  QueryClientProvider,
  focusManager,
  onlineManager,
} from '@tanstack/react-query';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import {useBookingStore} from '@entities/booking';
import {expireSession, getAccessToken, useSessionStore} from '@features/auth';
import {configureHttp} from '@shared/lib/http';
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
  const {mode} = useTheme();
  const accountId = useSessionStore(state => state.accountId);

  // One account must not see the cached data or the tickets of a different
  // account.
  useEffect(() => {
    if (accountId === null) {
      queryClient.clear();
      useBookingStore.getState().reset();
    }
  }, [accountId]);

  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <ErrorBoundary>
          <StatusBar
            barStyle={
              mode === 'light-editorial' ? 'dark-content' : 'light-content'
            }
          />
          <OfflineBanner />
          <RootNavigator />
        </ErrorBoundary>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
};

export default App;
