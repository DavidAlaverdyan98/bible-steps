import type { Person } from '../people';
import { bundledCourses, bundledLessons } from '../generated/bundled';
import course from '../../../content/courses/simple-bible/course.json';
import en from '../../../content/courses/simple-bible/en/level-1/sb-1-01.json';
import hy from '../../../content/courses/simple-bible/hy/level-1/sb-1-01.json';

/* Tests only (D98): a small People of the Bible for screen tests. Four people:
   Adam and Eve (level 1) and Noah (level 2) are on the phone with two lessons each; Abraham
   (level 3) is only in the pack manifest; Moses (level 4) has no lessons yet. The lessons copy a real lesson's exercises under new
   ids and made-up titles; nothing here is Bible text. */

export const SAMPLE_PEOPLE: Person[] = [
  {
    id: 'adam-and-eve',
    order: 1,
    name: { en: 'Adam and Eve', hy: 'Ադամ և Եվա' },
    subtitle: { en: 'The first people', hy: 'Առաջին մարդիկ' },
    icon: 'leaf',
    lessons: ['pp-1-01', 'pp-1-02'],
    related: ['moses', 'noah'],
  },
  {
    id: 'noah',
    order: 2,
    name: { en: 'Noah', hy: 'Նոյ' },
    subtitle: { en: 'He built the ark', hy: 'Նա կառուցեց տապանը' },
    icon: 'ark',
    lessons: ['pp-2-01', 'pp-2-02'],
    related: ['adam-and-eve', 'abraham'],
  },
  {
    id: 'abraham',
    order: 3,
    name: { en: 'Abraham and Sarah', hy: 'Աբրահամ և Սառա' },
    subtitle: { en: "They trusted God's promise", hy: 'Նրանք վստահեցին Աստծո խոստմանը' },
    icon: 'stars',
    lessons: ['pp-3-01'],
    related: [],
  },
  {
    // No lessons yet: hidden everywhere (D98).
    id: 'moses',
    order: 4,
    name: { en: 'Moses', hy: 'Մովսես' },
    subtitle: { en: 'He led his people out', hy: 'Նա դուրս բերեց իր ժողովրդին' },
    icon: 'tablets',
    lessons: [],
    related: ['noah'],
  },
];

const sampleCourse = {
  ...course,
  id: 'bible-people',
  code: 'pp',
  title: { en: 'People of the Bible', hy: 'Աստվածաշնչի մարդիկ' },
  order: 9,
  levels: SAMPLE_PEOPLE.map((p) => ({ level: p.order, title: p.name })),
};

/** Sample lesson `pp-<level>-0<position>` in both languages, titled "Noah, second lesson". */
/** A sample lesson's title in words (no numbers on screen, R14). */
export function sampleTitle(level: number, position: number, lang: 'en' | 'hy'): string {
  const name = SAMPLE_PEOPLE.find((p) => p.order === level)?.name[lang] ?? '';
  const nth = lang === 'hy' ? ['առաջին', 'երկրորդ'] : ['first', 'second'];
  return lang === 'hy' ? `${name}, ${nth[position - 1]} դաս` : `${name}, ${nth[position - 1]} lesson`;
}

function sampleLessons(level: number, position: number): unknown[] {
  const id = `pp-${level}-0${position}`;
  return [en, hy].map((l) => ({
    ...l,
    id,
    course: 'bible-people',
    level,
    position,
    title: sampleTitle(level, position, l.lang === 'hy' ? 'hy' : 'en'),
    exercises: l.exercises.map((e, i) => ({ ...e, id: `${id}-e${i + 1}` })),
  }));
}

/** True for the real People of the Bible course or its lessons, whatever the latest import holds. */
function isRealPeople(item: unknown, key: 'id' | 'course'): boolean {
  return typeof item === 'object' && item !== null && key in item &&
    (item as Record<string, unknown>)[key] === sampleCourse.id;
}

/**
 * The app's bundle without the real People of the Bible, plus the sample people's lessons
 * (Abraham's level stays off the phone). The real lessons share the sample ids (`pp-1-01`…), so
 * they are left out: these tests must not change when real lessons are added or changed.
 */
export const SAMPLE_BUNDLE = {
  courses: [...bundledCourses.filter((c) => !isRealPeople(c, 'id')), sampleCourse],
  lessons: [
    ...bundledLessons.filter((l) => !isRealPeople(l, 'course')),
    ...[1, 2].flatMap((level) => [1, 2].flatMap((p) => sampleLessons(level, p))),
  ],
};
