-- People of the Bible (D96): each person's lessons in story order, so `sync` can accept a lesson
-- that a person's list opens even when its course road hasn't reached it (R29, D96).
--
-- Written only by `catalog:publish` (secret key), like lessons_catalog. Read only by Edge
-- Functions (service role): the app has its own copy in content/people.json, so clients get no
-- privilege at all (D24). No foreign key to lessons_catalog: rows are republished independently,
-- and sync ignores a lesson the catalog doesn't have.
--
-- A new table only: no existing table, column or row changes, so app versions from before D96
-- work with this database exactly as before.

create table public.people_lessons (
  person_id text not null
    constraint people_lessons_person_id_check check (person_id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  position smallint not null constraint people_lessons_position_check check (position >= 1),
  lesson_id text not null
    constraint people_lessons_lesson_id_check check (lesson_id ~ '^[a-z]{2,3}-[0-9]+-[0-9]{2,}$'),
  primary key (person_id, position)
);

comment on table public.people_lessons is
  'D96: People of the Bible, each person''s lessons in story order. Written by catalog:publish.';

alter table public.people_lessons enable row level security;
-- No policies: no client reads or writes this table.

revoke all on table public.people_lessons from public, anon, authenticated;
grant select, insert, update, delete on table public.people_lessons to service_role;
