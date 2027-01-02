import React, {useEffect, useMemo, useState} from 'react';
import debounce from 'lodash/debounce';
import {createBottomTabNavigator} from '@react-navigation/bottom-tabs';
import {
  DefaultTheme,
  LinkingOptions,
  NavigationContainer,
} from '@react-navigation/native';
import {createNativeStackNavigator} from '@react-navigation/native-stack';
import {useSessionStore} from '@features/auth';
import {APP_SCHEME} from '@shared/config';
import {isBffEnabled} from '@shared/lib/bff';
import {useFlag} from '@shared/lib/flags';
import {MessageKey, t} from '@shared/lib/i18n';
import {useReduceMotion} from '@shared/motion/reduceMotion';
import {useTheme} from '@shared/theme/useTheme';
import {Icon, IconName} from '@shared/ui/Icon';
import {
  CheckoutRoute,
  CitySelectRoute,
  ConcessionsRoute,
  DisputeRecoveryRoute,
  OffersRoute,
  QueueRoomRoute,
  SeatMapRoute,
  ShowtimesRoute,
  TicketRoute,
  TicketsRoute,
} from './bookingRoutes';
import {
  CinemaDnaRoute,
  RoomEntryRoute,
  RoomJoinRoute,
  RoomRoute,
} from './featureRoutes';
import {
  ExploreRoute,
  HomeRoute,
  LibraryListRoute,
  MovieDetailsRoute,
  MovieListRoute,
  ProfileRoute,
  SearchRoute,
  SignInRoute,
  VibeSearchRoute,
} from './routes';
import {RootParamList, TabParamList} from './types';

const SEARCH_DEBOUNCE_MS = 500;

const Root = createNativeStackNavigator<RootParamList>();
const Tabs = createBottomTabNavigator<TabParamList>();
const SearchStack = createNativeStackNavigator<{SearchResults: undefined}>();

// Links that older versions shared use this path.
const linking: LinkingOptions<RootParamList> = {
  prefixes: [`${APP_SCHEME}://`],
  config: {
    initialRouteName: 'MainTabs',
    screens: {
      MovieDetails: 'MOVIE_DETAILS_SCREEN/:payload',
      RoomJoin: 'room/:roomId',
    },
  },
};

const tabIcon =
  (name: IconName) =>
  ({color, size}: {color: string; size: number}) =>
    <Icon name={name} color={color} size={size} />;

const TAB_ICONS = {
  Home: tabIcon('home'),
  Search: tabIcon('search'),
  Explore: tabIcon('smart-display'),
  Profile: tabIcon('person'),
};

const tabTitle = (name: keyof TabParamList): string =>
  t(`tabs.${name.toLowerCase()}` as MessageKey);

// The native search bar is in the header, so this tab has its own stack.
const SearchTab = () => {
  const [query, setQuery] = useState('');
  // The text that the user sent with the Search key, for the search by
  // description.
  const [submitted, setSubmitted] = useState('');
  const vibeSearch = useFlag('vibe_search');
  const setQueryLater = useMemo(
    () => debounce(setQuery, SEARCH_DEBOUNCE_MS),
    [],
  );
  useEffect(() => () => setQueryLater.cancel(), [setQueryLater]);
  return (
    <SearchStack.Navigator>
      <SearchStack.Screen
        name="SearchResults"
        options={{
          headerTitle: t('tabs.search'),
          headerLargeTitle: true,
          headerTransparent: true,
          headerBlurEffect: 'prominent',
          headerSearchBarOptions: {
            placeholder: vibeSearch
              ? t('vibe.placeholder')
              : t('common.search'),
            hideWhenScrolling: false,
            autoCapitalize: 'none',
            onChangeText: event => setQueryLater(event.nativeEvent.text),
            onSearchButtonPress: event => {
              setQueryLater.cancel();
              setQuery(event.nativeEvent.text);
              setSubmitted(event.nativeEvent.text);
            },
            onCancelButtonPress: () => {
              setQueryLater.cancel();
              setQuery('');
              setSubmitted('');
            },
          },
        }}>
        {() =>
          vibeSearch ? (
            <VibeSearchRoute typed={query} submitted={submitted} />
          ) : (
            <SearchRoute query={query} />
          )
        }
      </SearchStack.Screen>
    </SearchStack.Navigator>
  );
};

const MainTabs = () => {
  const {colors} = useTheme();
  return (
    <Tabs.Navigator
      screenOptions={({route}) => ({
        headerShown: false,
        tabBarHideOnKeyboard: true,
        tabBarInactiveTintColor: colors.text.secondary,
        tabBarLabel: tabTitle(route.name),
        tabBarIcon: TAB_ICONS[route.name],
      })}>
      <Tabs.Screen name="Home" component={HomeRoute} />
      <Tabs.Screen name="Search" component={SearchTab} />
      <Tabs.Screen name="Explore" component={ExploreRoute} />
      <Tabs.Screen name="Profile" component={ProfileRoute} />
    </Tabs.Navigator>
  );
};

// The signed-in screens do not exist for a signed-out user, so no route
// or link can open them. A link that arrives then is kept, and it opens
// after the sign-in ('lastUnhandled').
export const RootNavigator = () => {
  const {colors, isDark} = useTheme();
  const reduceMotion = useReduceMotion();
  const isSignedIn = useSessionStore(state => state.accountId !== null);
  const rooms = useFlag('group_consensus');
  const cinemaDna = useFlag('cinema_dna');
  const theme = useMemo(
    () => ({
      ...DefaultTheme,
      dark: isDark,
      colors: {
        ...DefaultTheme.colors,
        primary: colors.action.primary,
        background: colors.surface.canvas,
        card: colors.surface.elevated,
        text: colors.text.primary,
        border: colors.border.subtle,
      },
    }),
    [colors, isDark],
  );
  return (
    <NavigationContainer linking={linking} theme={theme}>
      <Root.Navigator
        UNSTABLE_routeNamesChangeBehavior="lastUnhandled"
        screenOptions={{headerShown: false, orientation: 'portrait'}}>
        {isSignedIn ? (
          <>
            <Root.Screen
              name="MainTabs"
              component={MainTabs}
              options={{animation: reduceMotion ? 'none' : 'fade'}}
            />
            <Root.Screen
              name="MovieDetails"
              component={MovieDetailsRoute}
              getId={({params}) => params.payload ?? String(params.movieId)}
              options={{
                animation: reduceMotion ? 'none' : 'fade_from_bottom',
              }}
            />
            <Root.Screen name="MovieList" component={MovieListRoute} />
            <Root.Screen name="LibraryList" component={LibraryListRoute} />
            <Root.Screen name="CitySelect" component={CitySelectRoute} />
            <Root.Screen name="Showtimes" component={ShowtimesRoute} />
            <Root.Screen name="QueueRoom" component={QueueRoomRoute} />
            <Root.Screen name="SeatMap" component={SeatMapRoute} />
            <Root.Screen name="Concessions" component={ConcessionsRoute} />
            <Root.Screen name="Offers" component={OffersRoute} />
            <Root.Screen name="Checkout" component={CheckoutRoute} />
            <Root.Screen name="Ticket" component={TicketRoute} />
            <Root.Screen name="Tickets" component={TicketsRoute} />
            <Root.Screen
              name="DisputeRecovery"
              component={DisputeRecoveryRoute}
            />
            {rooms && (
              <>
                <Root.Screen name="RoomEntry" component={RoomEntryRoute} />
                <Root.Screen name="RoomJoin" component={RoomJoinRoute} />
                <Root.Screen name="Room" component={RoomRoute} />
              </>
            )}
            {cinemaDna && (
              <Root.Screen name="CinemaDna" component={CinemaDnaRoute} />
            )}
          </>
        ) : (
          <>
            <Root.Screen
              name="SignIn"
              component={SignInRoute}
              options={{animation: reduceMotion ? 'none' : 'slide_from_bottom'}}
            />
            {/* A room link opens for a guest with no account. The app has no
                flags before a sign-in: the server refuses the link when the
                rooms are off. */}
            {isBffEnabled() && (
              <>
                <Root.Screen name="RoomJoin" component={RoomJoinRoute} />
                <Root.Screen name="Room" component={RoomRoute} />
              </>
            )}
          </>
        )}
      </Root.Navigator>
    </NavigationContainer>
  );
};
