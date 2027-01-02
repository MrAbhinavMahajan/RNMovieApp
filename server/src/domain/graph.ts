// The credits graph: movies on one side, people and companies on the other.
// A key is 'movie:9001', 'person:501' or 'company:801'.

export type Adjacency = Map<string, Set<string>>;

export const link = (adjacency: Adjacency, a: string, b: string): void => {
  if (!adjacency.has(a)) {
    adjacency.set(a, new Set());
  }
  if (!adjacency.has(b)) {
    adjacency.set(b, new Set());
  }
  adjacency.get(a)!.add(b);
  adjacency.get(b)!.add(a);
};

// Six degrees: six links from person to person, each through one movie, so
// twelve edges of this graph.
export const MAX_PATH_EDGES = 12;

// The shortest path, with a search from the two ends. Null: no path in the
// limit. With paths of the same length, the keys in order decide, so the
// answer is the same each time.
export const shortestPath = (
  adjacency: Adjacency,
  from: string,
  to: string,
  maxEdges: number = MAX_PATH_EDGES,
): string[] | null => {
  if (!adjacency.has(from) || !adjacency.has(to)) {
    return null;
  }
  if (from === to) {
    return [from];
  }
  const cameFrom = [
    new Map<string, string | null>([[from, null]]),
    new Map<string, string | null>([[to, null]]),
  ];
  let frontiers = [[from], [to]];
  const trace = (side: 0 | 1, key: string): string[] => {
    const path: string[] = [];
    for (let at: string | null = key; at !== null; at = cameFrom[side]!.get(at) ?? null) {
      path.push(at);
    }
    return path;
  };
  for (let edges = 0; edges < maxEdges; edges++) {
    // The smaller side grows.
    const side: 0 | 1 = frontiers[0]!.length <= frontiers[1]!.length ? 0 : 1;
    const other: 0 | 1 = side === 0 ? 1 : 0;
    const next: string[] = [];
    let meeting: string | null = null;
    for (const key of [...frontiers[side]!].sort()) {
      for (const neighbour of [...(adjacency.get(key) ?? [])].sort()) {
        if (cameFrom[side]!.has(neighbour)) {
          continue;
        }
        cameFrom[side]!.set(neighbour, key);
        next.push(neighbour);
        if (meeting === null && cameFrom[other]!.has(neighbour)) {
          meeting = neighbour;
        }
      }
      if (meeting !== null) {
        break;
      }
    }
    if (meeting !== null) {
      const head = trace(0, meeting).reverse();
      const tail = trace(1, meeting);
      const path = [...head, ...tail.slice(1)];
      return path.length - 1 <= maxEdges ? path : null;
    }
    if (next.length === 0) {
      return null;
    }
    frontiers = side === 0 ? [next, frontiers[1]!] : [frontiers[0]!, next];
  }
  return null;
};

// The places of the neighbours on rings around the center, in a square
// from 0 to 1. The server gives the places, so the app runs no physics and
// the picture does not move.
export const radialLayout = (count: number, perRing = 10): {x: number; y: number}[] => {
  const places: {x: number; y: number}[] = [];
  const rings = Math.max(1, Math.ceil(count / perRing));
  for (let index = 0; index < count; index++) {
    const ring = Math.floor(index / perRing);
    const inRing = Math.min(perRing, count - ring * perRing);
    const angle =
      ((index % perRing) / inRing) * 2 * Math.PI + (ring % 2) * (Math.PI / inRing) - Math.PI / 2;
    const radius = 0.22 + (0.24 * (ring + 1)) / rings;
    places.push({
      x: Math.round((0.5 + radius * Math.cos(angle)) * 1000) / 1000,
      y: Math.round((0.5 + radius * Math.sin(angle)) * 1000) / 1000,
    });
  }
  return places;
};
