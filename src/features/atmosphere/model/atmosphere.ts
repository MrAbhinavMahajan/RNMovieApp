import type {Alerts, Atmosphere} from '@contracts';
import {fill, t} from '@shared/lib/i18n';

export type AlertKind = 'theatre' | 'ott';

// The kinds of alert that the user has for one movie.
export const alertKindsOf = (
  alerts: Alerts['alerts'] | undefined,
  movieId: number,
): AlertKind[] =>
  (alerts ?? [])
    .filter(alert => alert.tmdbId === movieId)
    .map(alert => alert.kind);

export const toggleKind = (kinds: AlertKind[], kind: AlertKind): AlertKind[] =>
  kinds.includes(kind) ? kinds.filter(item => item !== kind) : [...kinds, kind];

// The alerts whose movie arrived, the newest first.
export const firedAlerts = (alerts: Alerts['alerts'] | undefined) =>
  (alerts ?? []).filter(alert => alert.firedAt !== null);

export const firedMessage = (alert: Alerts['alerts'][number]): string =>
  fill(t(`atmosphere.alert.fired.${alert.kind}`), {
    title: alert.title ?? '',
  });

// The books, albums and games in groups of one kind, in a fixed order.
export const byKind = (
  items: Atmosphere['crossMedia'],
): {kind: 'book' | 'music' | 'game'; items: Atmosphere['crossMedia']}[] =>
  (['book', 'music', 'game'] as const)
    .map(kind => ({kind, items: items.filter(item => item.kind === kind)}))
    .filter(group => group.items.length > 0);
