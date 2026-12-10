import type { Course, Exercise, Lesson } from './schema';

export type FieldText = { field: string; value: string };

/** The strings of an exercise that appear on screen, with their field paths. */
function exerciseTexts(e: Exercise, at: string): FieldText[] {
  const f = (name: string, value: string) => ({ field: `${at}.${name}`, value });
  const own: FieldText[] = [f('explain', e.explain)];
  switch (e.type) {
    case 'multiple_choice':
      return [f('prompt', e.prompt), ...e.options.map((o, i) => f(`options.${i}`, o)), ...own];
    case 'true_false':
      return [f('statement', e.statement), ...own];
    case 'match_pairs':
      return [
        f('prompt', e.prompt),
        ...e.pairs.flatMap((p, i) => [f(`pairs.${i}.left`, p.left), f(`pairs.${i}.right`, p.right)]),
        ...own,
      ];
    case 'order_events':
      return [f('prompt', e.prompt), ...e.items.map((item, i) => f(`items.${i}`, item)), ...own];
    case 'fill_gap':
      return [f('text', e.text), ...e.options.map((o, i) => f(`options.${i}`, o)), ...own];
  }
}

/** Every user-visible string of a course or lesson (never ids, passageRef or meta). */
export const userTexts = {
  course(course: Course): FieldText[] {
    return [
      { field: 'title.hy', value: course.title.hy },
      { field: 'title.en', value: course.title.en },
      { field: 'description.hy', value: course.description.hy },
      { field: 'description.en', value: course.description.en },
      ...course.levels.flatMap((l, i) => [
        { field: `levels.${i}.title.hy`, value: l.title.hy },
        { field: `levels.${i}.title.en`, value: l.title.en },
        ...(l.about
          ? [
              { field: `levels.${i}.about.hy`, value: l.about.hy },
              { field: `levels.${i}.about.en`, value: l.about.en },
            ]
          : []),
      ]),
    ];
  },
  lesson(lesson: Lesson): FieldText[] {
    return [
      { field: 'title', value: lesson.title },
      { field: 'passageLabel', value: lesson.passageLabel },
      { field: 'summary', value: lesson.summary },
      ...(lesson.reflection === undefined ? [] : [{ field: 'reflection', value: lesson.reflection }]),
      ...lesson.exercises.flatMap((e, i) => exerciseTexts(e, `exercises.${i}`)),
    ];
  },
};
