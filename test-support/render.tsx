import React from 'react';
import ReactTestRenderer, {act} from 'react-test-renderer';
import {QueryClient, QueryClientProvider} from '@tanstack/react-query';

export const movieDto = (id: number, title = `Movie ${id}`) => ({
  id,
  title,
  overview: `Overview ${id}`,
  poster_path: `/poster${id}.jpg`,
  backdrop_path: `/backdrop${id}.jpg`,
  release_date: '2026-01-02',
  vote_average: 7.5,
  genre_ids: [1],
});

export const pageDto = (results: unknown[], page = 1, totalPages = 1) => ({
  page,
  total_pages: totalPages,
  results,
});

const turn = () =>
  act(async () => {
    await new Promise<void>(resolve => setTimeout(resolve, 0));
  });

const isIdle = (client: QueryClient) =>
  client.isFetching() === 0 && client.isMutating() === 0;

// Waits until the client has no request in progress. One response can
// start the next request, so one turn is not sufficient: a screen that
// opens after a response starts its request in the turn after. The client
// must be idle before and after one more turn.
export const settle = async (client: QueryClient) => {
  for (let turns = 0; turns < 100; turns++) {
    await turn();
    if (isIdle(client)) {
      await turn();
      if (isIdle(client)) {
        return;
      }
    }
  }
  throw new Error('The requests did not finish');
};

export const renderScreen = async (element: React.ReactElement) => {
  // The default garbage-collection timer keeps Jest open for 5 minutes.
  const client = new QueryClient({
    defaultOptions: {
      queries: {retry: false, gcTime: Infinity},
      mutations: {gcTime: Infinity},
    },
  });
  let renderer!: ReactTestRenderer.ReactTestRenderer;
  await act(() => {
    renderer = ReactTestRenderer.create(
      <QueryClientProvider client={client}>{element}</QueryClientProvider>,
    );
  });
  await settle(client);

  const byLabel = (label: string) =>
    renderer.root.findAll(
      node =>
        typeof node.props.onPress === 'function' &&
        node.props.accessibilityLabel === label,
    );

  return {
    renderer,
    byLabel,
    settle: () => settle(client),
    press: async (label: string) => {
      const [target] = byLabel(label);
      if (!target) {
        throw new Error(`No pressable element has the label "${label}"`);
      }
      await act(async () => target.props.onPress());
      await settle(client);
    },
    hasText: (text: string) =>
      renderer.root.findAll(
        node =>
          (node.type as unknown) === 'Text' &&
          [node.props.children].flat().join('') === text,
      ).length > 0,
    unmount: () => act(() => renderer.unmount()),
  };
};

// Types text in the field with the label.
export const typeIn = async (
  renderer: ReactTestRenderer.ReactTestRenderer,
  label: string,
  text: string,
) => {
  const [field] = renderer.root.findAll(
    node =>
      typeof node.props.onChangeText === 'function' &&
      node.props.accessibilityLabel === label,
  );
  if (!field) {
    throw new Error(`No field has the label "${label}"`);
  }
  await act(async () => field.props.onChangeText(text));
};
