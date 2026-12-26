-- D94, read-only: what supabase/scripts/retire-old-lessons.sql would change. Changes nothing.
-- One query, so the Supabase SQL editor shows all of it. "users" counts distinct accounts.

with old(lesson_id) as (
  select code || '-' || l || '-0' || p
    from (values ('sb', 3), ('db', 2)) as c(code, levels),
         generate_series(1, c.levels) as l,
         generate_series(1, 5) as p
)
select 'results to rename' as what, count(*) as rows, count(distinct user_id) as users
  from public.lesson_results
 where kind = 'lesson' and lesson_id in (select lesson_id from old) and exercise_count >= 6
union all
select 'Practice items to remove', count(*), count(distinct user_id)
  from public.review_items
 where not deleted and lesson_id in (select lesson_id from old)
   and (substring(exercise_id from '-e([0-9]+)$'))::integer < 21
union all
select 'current lessons to reset', count(*), count(distinct user_id)
  from public.course_enrollment where current_lesson_id in (select lesson_id from old)
union all
select 'accounts on this project', count(*), count(*) from auth.users
union all
select 'already done (1 = yes)', count(*), null
  from pg_tables where schemaname = 'admin' and tablename = 'd94_backup_lesson_results';
