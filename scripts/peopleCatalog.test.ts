import { peopleChanges, peopleRows, type PeopleRow } from './peopleCatalog';

const people = [
  { id: 'david', lessons: ['sb-25-01', 'db-18-02', 'sb-25-02'] },
  { id: 'noah', lessons: ['db-5-01'] },
];

describe('people_lessons rows (D96)', () => {
  it('D96: each person in story order, numbered from 1', () => {
    expect(peopleRows(people, new Set(['sb-25-01', 'db-18-02', 'sb-25-02', 'db-5-01']))).toEqual([
      { person_id: 'david', position: 1, lesson_id: 'sb-25-01' },
      { person_id: 'david', position: 2, lesson_id: 'db-18-02' },
      { person_id: 'david', position: 3, lesson_id: 'sb-25-02' },
      { person_id: 'noah', position: 1, lesson_id: 'db-5-01' },
    ]);
  });

  it('D96, R23: only lessons published to the target; a person with none gets no rows', () => {
    expect(peopleRows(people, new Set(['sb-25-01', 'sb-25-02']))).toEqual([
      { person_id: 'david', position: 1, lesson_id: 'sb-25-01' },
      { person_id: 'david', position: 2, lesson_id: 'sb-25-02' },
    ]);
  });

  it('D96: publishing writes new and changed places and removes places no longer there', () => {
    const rows: PeopleRow[] = [
      { person_id: 'david', position: 1, lesson_id: 'sb-25-01' },
      { person_id: 'david', position: 2, lesson_id: 'sb-25-02' },
    ];
    const server: PeopleRow[] = [
      { person_id: 'david', position: 1, lesson_id: 'sb-25-01' },
      { person_id: 'david', position: 2, lesson_id: 'db-18-02' },
      { person_id: 'david', position: 3, lesson_id: 'sb-25-02' },
      { person_id: 'old', position: 1, lesson_id: 'sb-1-01' },
    ];
    expect(peopleChanges(rows, server)).toEqual({
      upsert: [{ person_id: 'david', position: 2, lesson_id: 'sb-25-02' }],
      remove: [
        { person_id: 'david', position: 3 },
        { person_id: 'old', position: 1 },
      ],
      unchanged: 1,
    });
  });
});
