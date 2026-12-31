import React from 'react';
import ReactTestRenderer, {act} from 'react-test-renderer';
import App from '../src/app/App';
import {queryClient} from '../src/app/queryClient';

test('renders correctly', async () => {
  let renderer!: ReactTestRenderer.ReactTestRenderer;
  await act(() => {
    renderer = ReactTestRenderer.create(<App />);
  });

  expect(renderer.toJSON()).not.toBeNull();

  await act(() => renderer.unmount());
  queryClient.clear();
});
