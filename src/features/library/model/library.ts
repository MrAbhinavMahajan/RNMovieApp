import {MessageKey} from '@shared/lib/i18n';

export type LibraryKind = 'favorites' | 'watchlist' | 'rated';

export const LIBRARY_KINDS: LibraryKind[] = ['favorites', 'watchlist', 'rated'];

export const libraryTitleKey = (kind: LibraryKind): MessageKey =>
  `library.${kind}`;

export const libraryEmptyKey = (kind: LibraryKind): MessageKey =>
  `library.${kind}.empty`;
