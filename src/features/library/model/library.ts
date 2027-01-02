import {MessageKey} from '@shared/lib/i18n';
import {IconName} from '@shared/ui/Icon';

export type LibraryKind = 'favorites' | 'watchlist' | 'rated';

export const LIBRARY_KINDS: LibraryKind[] = ['favorites', 'watchlist', 'rated'];

export const libraryTitleKey = (kind: LibraryKind): MessageKey =>
  `library.${kind}`;

export const LIBRARY_ICONS: Record<LibraryKind, IconName> = {
  favorites: 'favorite-outline',
  watchlist: 'bookmark-outline',
  rated: 'star-outline',
};

export const libraryEmptyTitleKey = (kind: LibraryKind): MessageKey =>
  `library.${kind}.empty.title`;

export const libraryEmptyKey = (kind: LibraryKind): MessageKey =>
  `library.${kind}.empty`;
