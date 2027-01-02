import {NavigationProp, NavigatorScreenParams} from '@react-navigation/native';
import {NativeStackScreenProps} from '@react-navigation/native-stack';
import {MovieSource} from '@entities/movie';
import {LibraryKind} from '@features/library';

export type TabParamList = {
  Home: undefined;
  Search: undefined;
  Explore: undefined;
  Profile: undefined;
};

export type RootParamList = {
  SignIn: undefined;
  MainTabs: NavigatorScreenParams<TabParamList> | undefined;
  // A shared link gives the payload. A screen in the app gives the other two.
  MovieDetails: {movieId?: number; title?: string; payload?: string};
  MovieList: {title: string; source: MovieSource};
  LibraryList: {kind: LibraryKind};
  // With a movie, the showtimes of that movie open after the selection.
  CitySelect: {movieId: number; title: string} | undefined;
  Showtimes: {movieId: number; title: string};
  // The screens from here to Checkout read the order from the booking store.
  QueueRoom: undefined;
  SeatMap: {seatsWereTaken?: boolean} | undefined;
  Concessions: undefined;
  Offers: undefined;
  Checkout: undefined;
  Ticket: {ticketId: string};
  Tickets: undefined;
  DisputeRecovery: undefined;
  // The features with a flag. A route exists when its flag is on.
  RoomEntry: undefined;
  // The screen of a room link: rn-movie-app://room/<id>.
  RoomJoin: {roomId: string};
  Room: {roomId: string; displayName: string};
  // With no node, the screen opens on the taste of the user.
  CinemaDna: {nodeKey: string; label: string} | undefined;
};

export type RootNavigation = NavigationProp<RootParamList>;

export type RouteProps<Name extends keyof RootParamList> =
  NativeStackScreenProps<RootParamList, Name>;
