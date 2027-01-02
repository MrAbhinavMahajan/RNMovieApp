import {
  GraphNeighbourhoodSchema,
  GraphPathSchema,
  GraphSearchSchema,
  TasteSchema,
} from '@contracts';
import type {GraphNode} from '@contracts';
import {keepPreviousData, useQuery} from '@tanstack/react-query';
import {BffError} from '@shared/lib/bff';
import {bffRead} from '@shared/lib/bffRead';

// Null data: the graph of the server does not have the node.
export const useGraphNode = (type: GraphNode['type'], id: number) =>
  useQuery({
    queryKey: ['dna', 'node', type, id],
    queryFn: async ({signal}) => {
      try {
        return await bffRead(
          GraphNeighbourhoodSchema,
          `/v1/graph/node/${type}/${id}`,
          {signal},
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
      (
        await bffRead(GraphPathSchema, '/v1/graph/path', {
          query: {from: from ?? '', to: to ?? ''},
          signal,
        })
      ).path,
    enabled: from !== null && to !== null,
  });

export const useGraphSearch = (text: string) =>
  useQuery({
    queryKey: ['dna', 'search', text],
    queryFn: async ({signal}) =>
      (
        await bffRead(GraphSearchSchema, '/v1/graph/search', {
          query: {q: text},
          signal,
        })
      ).results,
    enabled: text.trim().length >= 2,
  });

// Undefined ids: the lists of the user are not read yet.
export const useTaste = (movieIds: number[] | undefined) =>
  useQuery({
    queryKey: ['dna', 'taste', movieIds],
    queryFn: ({signal}) =>
      bffRead(TasteSchema, '/v1/graph/taste', {
        method: 'POST',
        body: {movieIds: (movieIds ?? []).slice(0, 200)},
        signal,
      }),
    enabled: movieIds !== undefined,
  });
