import { noOrphan } from './noOrphan';

describe('noOrphan', () => {
  it('joins a short last word to the one before it', () => {
    expect(noOrphan('Դասն ավարտված է')).toBe('Դասն ավարտված\u00A0է');
    expect(noOrphan('All done up!')).toBe('All done\u00A0up!');
  });

  it('leaves longer last words, single words and empty text alone', () => {
    expect(noOrphan('Lesson complete')).toBe('Lesson complete');
    expect(noOrphan('Урок пройден')).toBe('Урок пройден');
    expect(noOrphan('Done')).toBe('Done');
    expect(noOrphan('')).toBe('');
  });
});
