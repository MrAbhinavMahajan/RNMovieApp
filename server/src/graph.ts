import type {
  GraphNeighbourhood,
  GraphNode,
  GraphNodeType,
  GraphPath,
  Taste,
} from '@cinema/contracts';
import type {Db} from './db/db';
import {Adjacency, link, radialLayout, shortestPath} from './domain/graph';

const GRAPH_TTL_MS = 10 * 60 * 1000;
const MAX_NEIGHBOURS = 30;
const ROLE_ORDER = ['director', 'dop', 'composer', 'editor', 'writer', 'cast', 'company'];

interface Graph {
  adjacency: Adjacency;
  labels: Map<string, string>;
  // 'movie:1|person:2' → the roles of the person in the movie.
  roles: Map<string, string[]>;
  loadedAt: number;
}

export interface GraphService {
  node: (type: GraphNodeType, id: number) => Promise<GraphNeighbourhood | null>;
  path: (from: string, to: string) => Promise<GraphPath>;
  search: (query: string) => Promise<GraphNode[]>;
  taste: (movieIds: number[]) => Promise<Taste>;
}

const toNode = (key: string, labels: Map<string, string>): GraphNode => {
  const [type, id] = key.split(':') as [GraphNodeType, string];
  return {key, type, id: Number(id), label: labels.get(key) ?? key};
};

const pairKey = (movie: string, other: string) => `${movie}|${other}`;
const sortRoles = (roles: string[]): string[] =>
  [...new Set(roles)].sort((a, b) => ROLE_ORDER.indexOf(a) - ROLE_ORDER.indexOf(b));

export const isNodeKey = (value: string): boolean =>
  /^(movie|person|company):\d{1,10}$/.test(value);

// The graph is read from the database into memory, and read again after 10
// minutes. This fits a catalogue of thousands of movies in one process.
export const createGraphService = (deps: {db: Db; now?: () => number}): GraphService => {
  const {db} = deps;
  const now = deps.now ?? Date.now;
  let graph: Graph | null = null;
  let loading: Promise<Graph> | null = null;

  const load = async (): Promise<Graph> => {
    const adjacency: Adjacency = new Map();
    const labels = new Map<string, string>();
    const roles = new Map<string, string[]>();
    const [movies, people, companies, credits, movieCompanies] = await Promise.all([
      db.query<{tmdb_id: number; title: string}>(
        'SELECT tmdb_id, title FROM movies_enriched WHERE enriched_at IS NOT NULL',
      ),
      db.query<{person_id: number; name: string}>('SELECT person_id, name FROM people'),
      db.query<{company_id: number; name: string}>('SELECT company_id, name FROM companies'),
      db.query<{tmdb_id: number; person_id: number; role: string}>(
        `SELECT c.tmdb_id, c.person_id, c.role FROM credits c
         JOIN movies_enriched m ON m.tmdb_id = c.tmdb_id WHERE m.enriched_at IS NOT NULL`,
      ),
      db.query<{tmdb_id: number; company_id: number}>(
        `SELECT mc.tmdb_id, mc.company_id FROM movie_companies mc
         JOIN movies_enriched m ON m.tmdb_id = mc.tmdb_id WHERE m.enriched_at IS NOT NULL`,
      ),
    ]);
    movies.forEach(row => labels.set(`movie:${row.tmdb_id}`, row.title));
    people.forEach(row => labels.set(`person:${row.person_id}`, row.name));
    companies.forEach(row => labels.set(`company:${row.company_id}`, row.name));
    credits.forEach(row => {
      const movie = `movie:${row.tmdb_id}`;
      const person = `person:${row.person_id}`;
      link(adjacency, movie, person);
      roles.set(pairKey(movie, person), [...(roles.get(pairKey(movie, person)) ?? []), row.role]);
    });
    movieCompanies.forEach(row => {
      const movie = `movie:${row.tmdb_id}`;
      const company = `company:${row.company_id}`;
      link(adjacency, movie, company);
      roles.set(pairKey(movie, company), ['company']);
    });
    return {adjacency, labels, roles, loadedAt: now()};
  };

  const current = async (): Promise<Graph> => {
    if (graph && now() - graph.loadedAt < GRAPH_TTL_MS) {
      return graph;
    }
    loading ??= load().finally(() => {
      loading = null;
    });
    graph = await loading;
    return graph;
  };

  const rolesBetween = (g: Graph, a: string, b: string): string[] =>
    sortRoles(g.roles.get(a.startsWith('movie:') ? pairKey(a, b) : pairKey(b, a)) ?? []);

  return {
    node: async (type, id) => {
      const g = await current();
      const key = `${type}:${id}`;
      const linked = g.adjacency.get(key);
      if (!linked) {
        return null;
      }
      // The crew comes before the cast, and a company comes last.
      const all = [...linked]
        .map(neighbour => ({key: neighbour, roles: rolesBetween(g, key, neighbour)}))
        .sort(
          (a, b) =>
            ROLE_ORDER.indexOf(a.roles[0] ?? 'company') -
              ROLE_ORDER.indexOf(b.roles[0] ?? 'company') ||
            (g.labels.get(a.key) ?? '').localeCompare(g.labels.get(b.key) ?? ''),
        );
      const shown = all.slice(0, MAX_NEIGHBOURS);
      const places = radialLayout(shown.length);
      return {
        center: toNode(key, g.labels),
        neighbours: shown.map((neighbour, index) => ({
          ...toNode(neighbour.key, g.labels),
          roles: neighbour.roles,
          ...places[index]!,
        })),
        truncated: all.length > shown.length,
      };
    },

    path: async (from, to) => {
      const g = await current();
      const keys = shortestPath(g.adjacency, from, to);
      if (!keys) {
        return {path: null};
      }
      return {
        path: keys.map((key, index) => {
          const next = keys[index + 1];
          return {
            ...toNode(key, g.labels),
            linkToNext: next === undefined ? null : rolesBetween(g, key, next).join(', ') || null,
          };
        }),
      };
    },

    search: async query => {
      const g = await current();
      const text = query.trim().toLowerCase();
      if (text.length < 2) {
        return [];
      }
      // A name that starts with the text comes before a name that has it.
      return [...g.labels.entries()]
        .filter(([key, label]) => g.adjacency.has(key) && label.toLowerCase().includes(text))
        .sort(
          (a, b) =>
            Number(b[1].toLowerCase().startsWith(text)) -
              Number(a[1].toLowerCase().startsWith(text)) ||
            a[1].localeCompare(b[1]) ||
            a[0].localeCompare(b[0]),
        )
        .slice(0, 12)
        .map(([key]) => toNode(key, g.labels));
    },

    // The people who made two or more of the movies of the user. A person
    // of the crew counts more than an actor: a user knows the actors.
    taste: async movieIds => {
      const g = await current();
      const mine = [...new Set(movieIds)]
        .map(id => `movie:${id}`)
        .filter(key => g.adjacency.has(key));
      const byPerson = new Map<string, string[]>();
      mine.forEach(movie =>
        g.adjacency.get(movie)!.forEach(other => {
          if (other.startsWith('person:')) {
            byPerson.set(other, [...(byPerson.get(other) ?? []), movie]);
          }
        }),
      );
      const clusters = [...byPerson.entries()]
        .filter(([, movies]) => movies.length >= 2)
        .map(([person, movies]) => {
          const roles = sortRoles(movies.flatMap(movie => rolesBetween(g, movie, person)));
          const weight = movies.length * (roles.some(role => role !== 'cast') ? 1.5 : 1);
          return {person, movies, roles, weight};
        })
        .sort((a, b) => b.weight - a.weight || a.person.localeCompare(b.person))
        .slice(0, 10);
      return {
        clusters: clusters.map(cluster => ({
          person: toNode(cluster.person, g.labels),
          roles: cluster.roles,
          movies: cluster.movies.sort().map(movie => ({
            tmdbId: Number(movie.split(':')[1]),
            title: g.labels.get(movie) ?? movie,
          })),
        })),
        known: mine.length,
      };
    },
  };
};
