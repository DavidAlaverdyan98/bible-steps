-- D94: one-time rename of the results of the 50 replaced lessons (25 IDs in hy and en: Simple
-- Bible levels 1-3, Deeper Bible levels 1-2) to their retired ID, e.g. sb-1-01 -> sb-1-01.old.
-- The same rule as src/domain/retiredLessons.ts: a lesson result with one of those IDs and 6 or
-- more exercises (every old lesson had 6 or 7; every new one has 5).
--
-- Local and dev projects only. NEVER run it on production (no old lessons were ever shown there).
-- It is not a migration on purpose, so `supabase db push` can never take it to production.
--
-- Order: 1) supabase/scripts/old-lessons-counts.sql (read-only)  2) this script
--        3) publish the new catalog and packs  4) install the new app build.
--
-- One statement, so all or nothing. Runs once: the backup tables are the marker; running it
-- again changes nothing.
-- Streaks, daily minutes, challenge points, accounts, lamps and purchases are not touched.

do $$
declare
  old_ids text[] := array(
    select code || '-' || l || '-0' || p
      from (values ('sb', 3), ('db', 2)) as c(code, levels),
           generate_series(1, c.levels) as l,
           generate_series(1, 5) as p
  );
  renamed integer;
  items integer;
  reset_courses integer;
begin
  if to_regclass('admin.d94_backup_lesson_results') is not null then
    raise notice 'D94: already done on this database; nothing changed.';
    return;
  end if;

  -- 1. Backups of every row this script changes (admin schema: not in the Data API).
  create table admin.d94_backup_lesson_results as
    select * from public.lesson_results
     where kind = 'lesson' and lesson_id = any(old_ids) and exercise_count >= 6;
  create table admin.d94_backup_review_items as
    select * from public.review_items
     where not deleted
       and lesson_id = any(old_ids)
       and (substring(exercise_id from '-e([0-9]+)$'))::integer < 21;
  create table admin.d94_backup_course_enrollment as
    select * from public.course_enrollment where current_lesson_id = any(old_ids);
  alter table admin.d94_backup_lesson_results enable row level security;
  alter table admin.d94_backup_review_items enable row level security;
  alter table admin.d94_backup_course_enrollment enable row level security;

  -- 2. Results: the retired ID. Minutes, dates and verdicts stay, so days and streaks don't change.
  update public.lesson_results r
     set lesson_id = r.lesson_id || '.old'
    from admin.d94_backup_lesson_results b
   where r.id = b.id;
  get diagnostics renamed = row_count;

  -- 3. Practice: the old exercises no longer exist. Marked deleted with each user's next review
  --    numbers, so phones hear about it at their next sync (D64).
  update public.review_items r
     set deleted = true, rev = top.rev + b.n
    from (select user_id, exercise_id,
                 row_number() over (partition by user_id order by exercise_id) as n
            from admin.d94_backup_review_items) b
    join (select user_id, max(rev) as rev from public.review_items group by user_id) top
      using (user_id)
   where r.user_id = b.user_id and r.exercise_id = b.exercise_id;
  get diagnostics items = row_count;

  -- 4. Current lesson: back to the course's first lesson; the next sync works it out again (D16).
  update public.course_enrollment e
     set current_lesson_id = split_part(e.current_lesson_id, '-', 1) || '-1-01'
    from admin.d94_backup_course_enrollment b
   where e.user_id = b.user_id and e.course_id = b.course_id;
  get diagnostics reset_courses = row_count;

  raise notice 'D94: renamed % results, removed % Practice items, reset % current lessons.',
    renamed, items, reset_courses;
end
$$;

