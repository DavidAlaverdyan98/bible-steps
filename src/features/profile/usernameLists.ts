import offensiveData from '@/domain/data/offensive.json';
import reservedData from '@/domain/data/reserved.json';
import type { UsernameLists } from '@/domain/username.ts';

/** R37, D19: shipped offensive and reserved word lists for live username checks on the phone. */
export const USERNAME_LISTS: UsernameLists = {
  offensive: offensiveData,
  reserved: reservedData,
};
