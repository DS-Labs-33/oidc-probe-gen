type LogLevel = 'debug' | 'info' | 'warn' | 'error';

const shouldLog = process.env.NODE_ENV !== 'production';

function write(level: LogLevel, message: string, context?: unknown) {
  if (!shouldLog && level !== 'error') {
    return;
  }

  const payload = context ? [message, context] : [message];

  if (level === 'error') {
    // eslint-disable-next-line no-console
    console.error(...payload);
    return;
  }

  if (level === 'warn') {
    // eslint-disable-next-line no-console
    console.warn(...payload);
    return;
  }

  // eslint-disable-next-line no-console
  console.info(...payload);
}

export const logger = {
  debug: (message: string, context?: unknown) => write('debug', message, context),
  info: (message: string, context?: unknown) => write('info', message, context),
  warn: (message: string, context?: unknown) => write('warn', message, context),
  error: (message: string, context?: unknown) => write('error', message, context),
};
