/**
 * Minimal structured logger.
 * In production it emits JSON lines (ready for any log drain).
 * In development it prints human readable, colourised output.
 */

const LEVELS = { debug: 10, info: 20, warn: 30, error: 40, silent: 100 };
const activeLevel = LEVELS[process.env.LOG_LEVEL] ?? (process.env.NODE_ENV === 'test' ? LEVELS.silent : LEVELS.info);
const isJson = process.env.NODE_ENV === 'production';

const COLOURS = {
  debug: '\x1b[90m',
  info: '\x1b[36m',
  warn: '\x1b[33m',
  error: '\x1b[31m',
  reset: '\x1b[0m',
};

function write(level, message, meta) {
  if (LEVELS[level] < activeLevel) return;
  const time = new Date().toISOString();

  if (isJson) {
    // eslint-disable-next-line no-console
    console[level === 'debug' ? 'log' : level](
      JSON.stringify({ time, level, msg: message, ...(meta ? { meta } : {}) }),
    );
    return;
  }

  const tag = `${COLOURS[level]}${level.toUpperCase().padEnd(5)}${COLOURS.reset}`;
  const suffix = meta ? ` \x1b[90m${JSON.stringify(meta)}\x1b[0m` : '';
  // eslint-disable-next-line no-console
  console[level === 'debug' ? 'log' : level](`${tag} ${message}${suffix}`);
}

export const logger = {
  debug: (message, meta) => write('debug', message, meta),
  info: (message, meta) => write('info', message, meta),
  warn: (message, meta) => write('warn', message, meta),
  error: (message, meta) => write('error', message, meta),
};

export default logger;
