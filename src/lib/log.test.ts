import { createLogger } from './log';

function fakeSink() {
  return { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() };
}

describe('createLogger', () => {
  it('writes every level when enabled', () => {
    const sink = fakeSink();
    const logger = createLogger(true, sink);
    logger.debug('a');
    logger.info('b', 1);
    logger.warn('c');
    logger.error('d');
    expect(sink.debug).toHaveBeenCalledWith('a');
    expect(sink.info).toHaveBeenCalledWith('b', 1);
    expect(sink.warn).toHaveBeenCalledWith('c');
    expect(sink.error).toHaveBeenCalledWith('d');
  });

  it('is silent when disabled, as in production', () => {
    const sink = fakeSink();
    const logger = createLogger(false, sink);
    logger.debug('a');
    logger.info('b');
    logger.warn('c');
    logger.error('d');
    for (const fn of Object.values(sink)) expect(fn).not.toHaveBeenCalled();
  });
});
