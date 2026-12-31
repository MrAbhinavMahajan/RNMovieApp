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
