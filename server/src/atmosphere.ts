import type {Alerts, Atmosphere} from '@cinema/contracts';
import type {Adapters} from './adapters/registry';
import type {Db} from './db/db';
import type {CrossMedia} from './db/repo';
import type {Logger} from './log';

const STREAMING_OFFERS = "('flatrate', 'free', 'ads')";

export interface AlertRequest {
  kinds: ('theatre' | 'ott')[];
  cityId?: string;
  providerNames: string[];
}

export interface AtmosphereService {
  // Null: the pipeline did not see the movie.
  atmosphere: (tmdbId: number) => Promise<Atmosphere | null>;
  setAlert: (
    principalId: string,
    tmdbId: number,
    region: string,
    request: AlertRequest,
  ) => Promise<void>;
  removeAlert: (principalId: string, tmdbId: number) => Promise<void>;
  alerts: (principalId: string) => Promise<Alerts>;
  // Checks each alert that did not fire, and returns the alerts that fired
  // now. The delivery to a phone is not built: the app reads `alerts`.
  runAlerts: () => Promise<{principalId: string; tmdbId: number; kind: string}[]>;
}

export const createAtmosphereService = (deps: {
  db: Db;
  adapters: Adapters;
  log: Logger;
  now?: () => number;
}): AtmosphereService => {
  const {db, adapters, log} = deps;
  const now = deps.now ?? Date.now;
  return {
    atmosphere: async tmdbId => {
      const [movie] = await db.query<{
        title: string;
        cross_media: CrossMedia[] | null;
        degraded: string[];
      }>(
        `SELECT title, cross_media, degraded FROM movies_enriched
         WHERE tmdb_id = $1 AND enriched_at IS NOT NULL`,
        [tmdbId],
      );
      if (!movie) {
        return null;
      }
      const degraded: string[] = movie.degraded.filter(
        name => name === 'tastedive' || name === 'llm:atmosphere',
      );
      let tracks: Atmosphere['tracks'] = [];
      try {
        tracks = await adapters.music.soundtrack(tmdbId, movie.title);
      } catch (error) {
        degraded.push('music');
        log.warn('soundtrack not read', {tmdbId, error: String(error)});
      }
      return {tmdbId, tracks, crossMedia: movie.cross_media ?? [], degraded};
    },

    setAlert: async (principalId, tmdbId, region, {kinds, cityId, providerNames}) => {
      await db.transaction(async tx => {
        await tx.query('DELETE FROM drop_alerts WHERE principal_id = $1 AND tmdb_id = $2', [
          principalId,
          tmdbId,
        ]);
        for (const kind of new Set(kinds)) {
          await tx.query(
            `INSERT INTO drop_alerts (principal_id, tmdb_id, kind, region, city_id, provider_names)
             VALUES ($1, $2, $3, $4, $5, $6::text[])`,
            [principalId, tmdbId, kind, region, cityId ?? null, providerNames],
          );
        }
      });
    },

    removeAlert: async (principalId, tmdbId) => {
      await db.query('DELETE FROM drop_alerts WHERE principal_id = $1 AND tmdb_id = $2', [
        principalId,
        tmdbId,
      ]);
    },

    alerts: async principalId => {
      const rows = await db.query<{
        tmdb_id: number;
        title: string | null;
        kind: 'theatre' | 'ott';
        fired_at: Date | string | null;
      }>(
        `SELECT a.tmdb_id, m.title, a.kind, a.fired_at FROM drop_alerts a
         LEFT JOIN movies_enriched m ON m.tmdb_id = a.tmdb_id
         WHERE a.principal_id = $1
         ORDER BY a.fired_at DESC NULLS LAST, a.created_at DESC, a.tmdb_id, a.kind`,
        [principalId],
      );
      return {
        alerts: rows.map(row => ({
          tmdbId: row.tmdb_id,
          title: row.title,
          kind: row.kind,
          firedAt: row.fired_at === null ? null : new Date(row.fired_at).toISOString(),
        })),
      };
    },

    runAlerts: async () => {
      const open = await db.query<{
        principal_id: string;
        tmdb_id: number;
        kind: 'theatre' | 'ott';
        region: string | null;
        city_id: string | null;
        provider_names: string[];
      }>(
        `SELECT principal_id, tmdb_id, kind, region, city_id, provider_names
         FROM drop_alerts WHERE fired_at IS NULL ORDER BY principal_id, tmdb_id, kind`,
      );
      if (open.length === 0) {
        return [];
      }
      let nowPlaying: number[] | null = null;
      try {
        nowPlaying = await adapters.tmdb.listIds('now_playing');
      } catch (error) {
        log.warn('theatre list not read: the theatre alerts wait', {error: String(error)});
      }
      const today = new Date(now()).toISOString().slice(0, 10);
      const fired: {principalId: string; tmdbId: number; kind: string}[] = [];
      for (const alert of open) {
        let isThere = false;
        try {
          if (alert.kind === 'theatre') {
            if (nowPlaying?.includes(alert.tmdb_id)) {
              isThere =
                alert.city_id === null ||
                (await adapters.showtimes.nowPlaying(alert.city_id, today, [alert.tmdb_id]))
                  .length > 0;
            }
          } else {
            const patterns = alert.provider_names.map(
              name => `%${name.replace(/[\\%_]/g, c => `\\${c}`)}%`,
            );
            isThere =
              (
                await db.query(
                  `SELECT 1 FROM watch_availability w
                   WHERE w.tmdb_id = $1 AND w.region = $2 AND w.offer IN ${STREAMING_OFFERS}
                     AND (cardinality($3::text[]) = 0 OR lower(w.provider_name) LIKE ANY($3::text[]))
                   LIMIT 1`,
                  [alert.tmdb_id, alert.region ?? 'IN', patterns],
                )
              ).length > 0;
          }
        } catch (error) {
          log.warn('alert not checked', {tmdbId: alert.tmdb_id, error: String(error)});
        }
        if (isThere) {
          await db.query(
            `UPDATE drop_alerts SET fired_at = $4
             WHERE principal_id = $1 AND tmdb_id = $2 AND kind = $3 AND fired_at IS NULL`,
            [alert.principal_id, alert.tmdb_id, alert.kind, new Date(now()).toISOString()],
          );
          fired.push({principalId: alert.principal_id, tmdbId: alert.tmdb_id, kind: alert.kind});
        }
      }
      return fired;
    },
  };
};
