type PageEvent = {pageID: string; name?: string};

export interface TelemetrySink {
  log: (level: 'debug' | 'error', message: string) => void;
  event: (event: PageEvent & {eventType: string}) => void;
}

let sink: TelemetrySink | undefined;

// A release build sends nothing until the app sets a sink.
export const setTelemetrySink = (value: TelemetrySink | undefined): void => {
  sink = value;
};

const print = (tag: string, data: unknown): void => {
  if (__DEV__) {
    console.log(tag, data);
  }
};

export const logDebug = (message: string): void => {
  print('[DEBUG]', message);
  sink?.log('debug', message);
};

export const logError = (message: string): void => {
  print('[ERROR]', message);
  sink?.log('error', message);
};

const track = (event: PageEvent, eventType: string): void => {
  const data = {...event, eventType};
  print('[ANALYTICS]', data);
  sink?.event(data);
};

export const onPageViewEvent = (event: PageEvent) => track(event, 'VIEWED');
export const onPageLeaveEvent = (event: PageEvent) => track(event, 'LEAVE');
export const onPageClickEvent = (event: PageEvent) => track(event, 'CLICK');

// An error that no screen caught goes to the log and the sink, then to the
// handler that was there before: the red screen of a debug build, and the
// end of the app in a release build.
export const reportUncaughtErrors = (): void => {
  const previous = ErrorUtils.getGlobalHandler();
  ErrorUtils.setGlobalHandler((error, isFatal) => {
    const message = error instanceof Error ? error.message : String(error);
    logError(`Uncaught${isFatal ? ' fatal' : ''} error: ${message}`);
    previous(error, isFatal);
  });
};
