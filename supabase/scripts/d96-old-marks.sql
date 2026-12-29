-- D96, read-only: "kept open up to" marks (course_enrollment.current_lesson_id) that still point
-- at one of the 50 lessons replaced in D94. Changes nothing; safe on any project.
--
-- D96 ignores such a mark unless the lesson just before it is done again (by a new result, not a
-- retired `.old` one), so an old mark never opens the new lessons. "ignored" rows are the marks
-- D96 drops; "counted" rows are harmless (a first lesson, or progress the user made again).
-- One query, so the Supabase SQL editor shows all of it. "users" counts distinct accounts.

with old(lesson_id) as (
  select code || '-' || l || '-0' || p
    from (values ('sb', 3), ('db', 2)) as c(code, levels),
         generate_series(1, c.levels) as l,
         generate_series(1, 5) as p
),
ordered as (
  select lesson_id, course_id,
         lag(lesson_id) over (partition by course_id order by level, position) as before_id
    from public.lessons_catalog
),
marks as (
  select e.user_id, o.before_id,
         exists (
           select 1 from public.lesson_results r
            where r.user_id = e.user_id and r.kind = 'lesson' and r.lesson_id = o.before_id
              and r.status in ('accepted', 'progress_only')
         ) as before_done
    from public.course_enrollment e
    join ordered o on o.lesson_id = e.current_lesson_id and o.course_id = e.course_id
   where e.current_lesson_id in (select lesson_id from old)
)
select 'marks on a replaced lesson' as what, count(*) as rows, count(distinct user_id) as users
  from marks
union all
select 'ignored by D96: the lesson before is not done again', count(*), count(distinct user_id)
  from marks where before_id is not null and not before_done
union all
select 'counted: a first lesson, or the lesson before is done again', count(*),
       count(distinct user_id)
  from marks where before_id is null or before_done
union all
select 'marks on a lesson the catalog lacks (ignored by D96)', count(*), count(distinct user_id)
  from public.course_enrollment e
 where not exists (select 1 from public.lessons_catalog c
                    where c.lesson_id = e.current_lesson_id and c.course_id = e.course_id)
union all
select 'old results not retired yet (run retire-old-lessons.sql first)', count(*),
       count(distinct user_id)
  from public.lesson_results
 where kind = 'lesson' and lesson_id in (select lesson_id from old) and exercise_count >= 6;
