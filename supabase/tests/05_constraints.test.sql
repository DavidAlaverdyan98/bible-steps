-- The database refuses values the rules don't allow, even from an Edge Function (D1, D11, D13, D71).
begin;
create extension if not exists pgtap with schema extensions;

-- Start from an empty catalog (catalog:publish may have filled it); rolled back at the end.
delete from public.lessons_catalog;

select plan(12);

insert into auth.users (id, aud, role, email)
values ('11111111-1111-1111-1111-111111111111', 'authenticated', 'authenticated', 'a@test.local');

select throws_ok(
  $$update public.profiles set daily_goal_minutes = 7
     where user_id = '11111111-1111-1111-1111-111111111111'$$,
  '23514', null, 'D1: a daily goal of 7 is refused');

select lives_ok(
  $$update public.profiles set daily_goal_minutes = 20
     where user_id = '11111111-1111-1111-1111-111111111111'$$,
  'D1: a daily goal of 20 is allowed');

select throws_ok(
  $$update public.profiles set ui_language = 'fr'
     where user_id = '11111111-1111-1111-1111-111111111111'$$,
  '23514', null, 'R26, D99: only hy, en and ru are app languages');

select lives_ok(
  $$update public.profiles set ui_language = 'ru'
     where user_id = '11111111-1111-1111-1111-111111111111'$$,
  'D99: Russian can be saved as the app language');

select throws_ok(
  $$insert into public.daily_activity (user_id, local_date, minutes, goal_minutes)
    values ('11111111-1111-1111-1111-111111111111', '2026-12-09', 4, 12)$$,
  '23514', null, 'D1: a day keeps a goal of 5, 10, 15 or 20 only');

select throws_ok(
  $$insert into public.daily_activity (user_id, local_date, minutes, sessions, goal_minutes)
    values ('11111111-1111-1111-1111-111111111111', '2026-12-09', 4, -1, 10)$$,
  '23514', null, 'D71: a day never has fewer than 0 sessions');

select throws_ok(
  $$insert into public.lessons_catalog
      (lesson_id, course_id, level, position, est_minutes, exercise_count, version, status)
    values ('sb-1-01', 'simple-bible', 1, 1, 4, 6, 1, 'published')$$,
  '23514', null, 'Catalog status is draft, in_review or approved');

-- lesson_results: status, kind, a lesson needs its ID, and each result is stored once.
create temporary table base_result as
select '11111111-1111-1111-1111-111111111111'::uuid as user_id,
       'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid as client_result_id;

select throws_ok(
  $$insert into public.lesson_results (user_id, client_result_id, kind, lesson_id, course_id,
      started_at, finished_at, local_date, minutes, exercise_count, mistakes, status)
    select user_id, client_result_id, 'lesson', 'sb-1-01', 'simple-bible', now(), now(),
      '2026-12-09', 4, 6, 0, 'maybe' from base_result$$,
  '23514', null, 'D11: a verdict is accepted, progress_only or rejected');

select throws_ok(
  $$insert into public.lesson_results (user_id, client_result_id, kind, lesson_id, course_id,
      started_at, finished_at, local_date, minutes, exercise_count, mistakes, status)
    select user_id, client_result_id, 'quiz', 'sb-1-01', 'simple-bible', now(), now(),
      '2026-12-09', 4, 6, 0, 'accepted' from base_result$$,
  '23514', null, 'A result is a lesson or a practice session');

select throws_ok(
  $$insert into public.lesson_results (user_id, client_result_id, kind, lesson_id, course_id,
      started_at, finished_at, local_date, minutes, exercise_count, mistakes, status)
    select user_id, client_result_id, 'lesson', null, 'simple-bible', now(), now(),
      '2026-12-09', 4, 6, 0, 'accepted' from base_result$$,
  '23514', null, 'A lesson result names its lesson');

select lives_ok(
  $$insert into public.lesson_results (user_id, client_result_id, kind, lesson_id, course_id,
      started_at, finished_at, local_date, minutes, exercise_count, mistakes, status)
    select user_id, client_result_id, 'lesson', 'sb-1-01', 'simple-bible', now(), now(),
      '2026-12-09', 4, 6, 0, 'accepted' from base_result$$,
  'D13: the first copy of a result is stored');

select throws_ok(
  $$insert into public.lesson_results (user_id, client_result_id, kind, lesson_id, course_id,
      started_at, finished_at, local_date, minutes, exercise_count, mistakes, status)
    select user_id, client_result_id, 'lesson', 'sb-1-01', 'simple-bible', now(), now(),
      '2026-12-09', 4, 6, 0, 'accepted' from base_result$$,
  '23505', null, 'D13: the same result can''t be stored twice');

select * from finish();
rollback;
