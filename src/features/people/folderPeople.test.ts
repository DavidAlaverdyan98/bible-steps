import { FOLDER_PEOPLE, folderPeople } from './folderPeople';

const ORDER = ['adam', 'noah', 'abraham', 'moses', 'ruth', 'david', 'solomon', 'mary', 'peter'];

describe('folderPeople (D98: the four logos on the Bible Heroes folder)', () => {
  it('D98: shows David, Noah, Moses and Mary, in that order, when all have lessons', () => {
    expect(FOLDER_PEOPLE).toEqual(['david', 'noah', 'moses', 'mary']);
    expect(folderPeople(ORDER, ORDER)).toEqual(['david', 'noah', 'moses', 'mary']);
  });

  it('D98: a missing person is replaced by the next person after them who has lessons', () => {
    const shown = ORDER.filter((id) => id !== 'moses' && id !== 'ruth');
    expect(folderPeople(ORDER, shown)).toEqual(['david', 'noah', 'solomon', 'mary']);
  });

  it('D98: a replacement is never someone already on the folder, and the search wraps around', () => {
    const shown = ['adam', 'noah', 'moses', 'david'];
    expect(folderPeople(ORDER, shown)).toEqual(['david', 'noah', 'moses', 'adam']);
  });

  it('D98: with fewer than four people, shows only those', () => {
    expect(folderPeople(ORDER, ['peter'])).toEqual(['peter']);
    expect(folderPeople(ORDER, [])).toEqual([]);
  });
});
