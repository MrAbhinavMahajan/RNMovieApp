import {
  logError,
  onPageViewEvent,
  setTelemetrySink,
} from '../src/shared/lib/telemetry';

test('telemetry goes to the sink of the app', () => {
  const sink = {log: jest.fn(), event: jest.fn()};
  setTelemetrySink(sink);

  logError('failed');
  onPageViewEvent({pageID: 'HOME_SCREEN'});
  setTelemetrySink(undefined);
  logError('not sent');

  expect(sink.log.mock.calls).toEqual([['error', 'failed']]);
  expect(sink.event).toHaveBeenCalledWith({
    pageID: 'HOME_SCREEN',
    eventType: 'VIEWED',
  });
});
