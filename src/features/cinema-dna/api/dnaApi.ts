import {
  GraphNeighbourhoodSchema,
  GraphPathSchema,
  GraphSearchSchema,
  TasteSchema,
} from '@contracts';
import type {GraphNode} from '@contracts';
import {keepPreviousData, useQuery} from '@tanstack/react-query';
import {BffError, bffRequest} from '@shared/lib/bff';

// Null data: the graph of the server does not have the node.
export const useGraphNode = (type: GraphNode['type'], id: number) =>
  useQuery({
    queryKey: ['dna', 'node', type, id],
    queryFn: async ({signal}) => {
      try {
        return GraphNeighbourhoodSchema.parse(
          await bffRequest(`/v1/graph/node/${type}/${id}`, {signal}),
        );
      } catch (error) {
        if (error instanceof BffError && error.code === 'node_not_found') {
          return null;
        }
        throw error;
      }
    },
    placeholderData: keepPreviousData,
  });

export const useGraphPath = (from: string | null, to: string | null) =>
  useQuery({
    queryKey: ['dna', 'path', from, to],
    queryFn: async ({signal}) =>
      GraphPathSchema.parse(
        await bffRequest('/v1/graph/path', {
          query: {from: from ?? '', to: to ?? ''},
          signal,
        }),
      ).path,
    enabled: from !== null && to !== null,
  });

export const useGraphSearch = (text: string) =>
  useQuery({
    queryKey: ['dna', 'search', text],
    queryFn: async ({signal}) =>
      GraphSearchSchema.parse(
        await bffRequest('/v1/graph/search', {query: {q: text}, signal}),
      ).results,
    enabled: text.trim().length >= 2,
  });

// Undefined ids: the lists of the user are not read yet.
export const useTaste = (movieIds: number[] | undefined, enabled: boolean) =>
  useQuery({
    queryKey: ['dna', 'taste', movieIds],
    queryFn: async ({signal}) =>
      TasteSchema.parse(
        await bffRequest('/v1/graph/taste', {
          method: 'POST',
          body: {movieIds: (movieIds ?? []).slice(0, 200)},
          signal,
        }),
      ),
    enabled: enabled && movieIds !== undefined,
  });
