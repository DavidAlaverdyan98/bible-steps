-- Step 3, Task 3.4: the review queue (R16–R20, D15, D17, D64).

-- ---------------------------------------------------------------------------------------------
-- lessons_catalog lists each lesson's exercise IDs, so sync can delete the review items of
-- exercises that were removed (D17). Rows published before this column have '{}' until the next
-- catalog:publish; an empty list deletes nothing.
alter table public.lessons_catalog
  add column exercise_ids text[] not null default '{}';

-- ---------------------------------------------------------------------------------------------
-- review_items: one row per exercise a user got wrong (R16). Written only by sync.
-- rev is a per-user counter: every change gets the next number, so a phone asks only for what
-- changed since the last number it saw (D64). A removed exercise's row is kept as `deleted`, so a
-- phone that missed the change still hears about it.
create table public.review_items (
  user_id uuid not null references auth.users (id) on delete cascade,
  exercise_id text not null,
  course_id text not null,
  lesson_id text not null,
  level smallint not null constraint review_items_level_check check (level between 1 and 5),
  due_date date not null,
  last_reviewed_at timestamptz not null,
  rev bigint not null constraint review_items_rev_check check (rev >= 1),
  deleted boolean not null default false,
  primary key (user_id, exercise_id)
);

-- sync reads the changes after a phone's cursor, and counts what is due today.
create index review_items_user_rev_idx on public.review_items (user_id, rev);

alter table public.review_items enable row level security;

create policy "Users read their own review items" on public.review_items
  for select to authenticated using (user_id = (select auth.uid()));

revoke all on table public.review_items from anon, authenticated;
grant select on table public.review_items to authenticated;
grant select, insert, update, delete on table public.review_items to service_role;
