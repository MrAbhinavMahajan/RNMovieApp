import type {GraphNeighbourhood, GraphNode} from '@contracts';
import {MessageKey, fill, t} from '@shared/lib/i18n';

export type DnaTab = 'explore' | 'path' | 'taste';

export const roleLabel = (role: string): string =>
  t(`dna.role.${role}` as MessageKey) ?? role;

export const rolesLabel = (roles: string[]): string =>
  roles.map(roleLabel).join(', ');

// What a screen reader says for a node that a press opens.
export const openLabel = (node: {label: string}, detail?: string): string =>
  [fill(t('dna.node.open'), {label: node.label}), detail]
    .filter(part => part !== undefined)
    .join(', ');

export const parseNodeKey = (
  key: string,
): {type: GraphNode['type']; id: number} | null => {
  const match = /^(movie|person|company):(\d+)$/.exec(key);
  return match
    ? {type: match[1] as GraphNode['type'], id: Number(match[2])}
    : null;
};

// The neighbours in groups of one role, in the order of the server: the
// same content as the picture, for a screen reader and for the list view.
export const groupByRole = (
  neighbours: GraphNeighbourhood['neighbours'],
): {role: string; nodes: GraphNeighbourhood['neighbours']}[] => {
  const groups = new Map<string, GraphNeighbourhood['neighbours']>();
  neighbours.forEach(node => {
    const role = node.roles[0] ?? 'company';
    groups.set(role, [...(groups.get(role) ?? []), node]);
  });
  return Array.from(groups, ([role, nodes]) => ({role, nodes}));
};

// The line from the center of the picture to a node: where its middle is,
// how long it is, and its angle. A line is a thin View with a rotation, so
// the picture needs no drawing package.
export const edgeGeometry = (
  node: {x: number; y: number},
  size: number,
): {left: number; top: number; length: number; angle: string} => {
  const dx = (node.x - 0.5) * size;
  const dy = (node.y - 0.5) * size;
  const length = Math.hypot(dx, dy);
  return {
    left: size / 2 + dx / 2 - length / 2,
    top: size / 2 + dy / 2,
    length,
    angle: `${Math.atan2(dy, dx)}rad`,
  };
};
