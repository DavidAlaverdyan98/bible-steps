/** D98: the people whose logos fill the Bible Heroes folder on the Courses tab, in grid order. */
export const FOLDER_PEOPLE = ['david', 'noah', 'moses', 'mary'] as const;

/**
 * Up to four people for the folder. Each of FOLDER_PEOPLE who has lessons in this build keeps their
 * place; one who doesn't is replaced by the next person after them (in `order`, wrapping round)
 * who has lessons and isn't on the folder already.
 *
 * @param order every person's id, in people.json order
 * @param shown the ids this build shows (people with lessons)
 */
export function folderPeople(order: readonly string[], shown: readonly string[]): string[] {
  const has = new Set(shown);
  const picked: string[] = FOLDER_PEOPLE.filter((id) => has.has(id));
  const result: string[] = [];
  for (const id of FOLDER_PEOPLE) {
    if (has.has(id)) {
      result.push(id);
      continue;
    }
    const start = Math.max(order.indexOf(id), 0);
    for (let step = 1; step <= order.length; step++) {
      const candidate = order[(start + step) % order.length];
      if (candidate !== undefined && has.has(candidate) && !picked.includes(candidate)) {
        picked.push(candidate);
        result.push(candidate);
        break;
      }
    }
  }
  return result;
}
