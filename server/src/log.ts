export interface Logger {
  info: (message: string, data?: Record<string, unknown>) => void;
  warn: (message: string, data?: Record<string, unknown>) => void;
  error: (message: string, data?: Record<string, unknown>) => void;
}

const write =
  (level: string) =>
  (message: string, data: Record<string, unknown> = {}): void => {
    process.stdout.write(
      `${JSON.stringify({level, at: new Date().toISOString(), message, ...data})}\n`,
    );
  };

export const jsonLogger: Logger = {
  info: write('info'),
  warn: write('warn'),
  error: write('error'),
};

export const silentLogger: Logger = {
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined,
};
