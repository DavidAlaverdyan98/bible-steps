-- Step 4, Task 4.2: social tables, row-level security, account-deletion cascades, and get_friends()
-- (R26, R28, R29, R34–R36, R38, R40; D3, D4, D20, D21, D24, D50, D71, D75).
--
-- Security model (D24): clients may only SELECT their own rows (friends' R35 data only through
-- public.get_friends()). No client insert, update or delete policies exist anywhere, and anon holds
-- no privileges on any table or function. All writes go through Edge Functions (service_role).

-- ---------------------------------------------------------------------------------------------
-- friendships: stored once per user pair with user_a < user_b (D75).
-- requested_by identifies who initiated the request (including via invite link, D20); the other
-- member must accept (R34). Decline, cancel, remove and block delete the row.
create table public.friendships (
  user_a uuid not null references auth.users (id) on delete cascade,
  user_b uuid not null references auth.users (id) on delete cascade,
  status text not null
    constraint friendships_status_check check (status in ('pending', 'accepted')),
  requested_by uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  primary key (user_a, user_b),
  constraint friendships_user_order_check check (user_a < user_b),
  constraint friendships_requested_by_member_check check (requested_by in (user_a, user_b)),
  constraint friendships_responded_at_check check (
    (status = 'pending' and responded_at is null)
    or (status = 'accepted' and responded_at is not null)
  )
);

-- Covers user_b FK cascade, RLS, and get_friends() lookups from the user_b side.
create index friendships_user_b_status_idx on public.friendships (user_b, status);
-- Covers requested_by FK cascade and sent/received request queries.
create index friendships_requested_by_idx on public.friendships (requested_by);

-- ---------------------------------------------------------------------------------------------
-- invites: stores only a SHA-256 hex digest of the invite token, never the raw code (D20, D75).
create table public.invites (
  id uuid primary key default gen_random_uuid(),
  token_hash text not null
    constraint invites_token_hash_key unique
    constraint invites_token_hash_check check (token_hash ~ '^[0-9a-f]{64}$'),
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  uses smallint not null default 0
    constraint invites_uses_check check (uses >= 0),
  max_uses smallint not null default 5
    constraint invites_max_uses_check check (max_uses between 1 and 5),
  revoked_at timestamptz,
  constraint invites_uses_le_max_check check (uses <= max_uses),
  constraint invites_expires_after_created_check check (expires_at > created_at)
);

-- Covers user_id FK cascade, RLS, and listing a user's own invites.
create index invites_user_id_idx on public.invites (user_id);

-- ---------------------------------------------------------------------------------------------
-- blocks_reports: user blocks and moderation reports (R36, R37, docs/privacy.md).
-- Blocks are deleted when either account is deleted (via target_id cascade and the BEFORE DELETE
-- trigger on auth.users below). Reports outlive a deleted reporter with reporter_id set to null.
create table public.blocks_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid references auth.users (id) on delete set null,
  target_id uuid not null references auth.users (id) on delete cascade,
  kind text not null
    constraint blocks_reports_kind_check check (kind in ('block', 'report')),
  reason text
    constraint blocks_reports_reason_check check (
      reason is null or reason in ('offensive_username', 'spam', 'other')
    ),
  note text
    constraint blocks_reports_note_length_check check (
      note is null or char_length(note) <= 200
    ),
  created_at timestamptz not null default now(),
  handled_at timestamptz,
  constraint blocks_reports_no_self_check check (reporter_id is null or reporter_id <> target_id),
  constraint blocks_reports_block_needs_reporter_check check (
    kind <> 'block' or reporter_id is not null
  ),
  constraint blocks_reports_kind_fields_check check (
    (kind = 'block' and reason is null and note is null and handled_at is null)
    or (kind = 'report' and reason is not null)
  )
);

-- One block per (blocker, target) pair; also serves forward block lookups.
create unique index blocks_reports_unique_block_idx
  on public.blocks_reports (reporter_id, target_id)
  where kind = 'block';

-- Covers target_id FK cascade, reverse block lookups, and moderation counts per reported user.
create index blocks_reports_target_kind_idx
  on public.blocks_reports (target_id, kind);

-- Covers reporter_id FK (ON DELETE SET NULL), RLS, and the before-delete trigger below.
create index blocks_reports_reporter_id_idx
  on public.blocks_reports (reporter_id)
  where reporter_id is not null;

-- Covers the moderation dashboard view of unhandled reports (Task 4.7).
create index blocks_reports_open_reports_idx
  on public.blocks_reports (created_at)
  where kind = 'report' and handled_at is null;

-- Delete blocks created by a user being deleted before ON DELETE SET NULL runs on reporter_id,
-- so reports are kept (anonymised) while blocks are removed with either account (privacy.md, D75).
create function public.handle_deleted_user_blocks()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.blocks_reports
   where reporter_id = old.id
     and kind = 'block';
  return old;
end;
$$;

revoke all on function public.handle_deleted_user_blocks() from public, anon, authenticated;

create trigger on_auth_user_deleted_blocks
  before delete on auth.users
  for each row execute function public.handle_deleted_user_blocks();

-- ---------------------------------------------------------------------------------------------
-- challenges: 7-day cooperative group goals (R38, D21).
-- created_by is SET NULL on delete so remaining members keep their challenge if the creator
-- deletes their account (R28, Task 4.8).
create table public.challenges (
  id uuid primary key default gen_random_uuid(),
  created_by uuid references auth.users (id) on delete set null,
  target_points integer not null
    constraint challenges_target_points_check check (target_points between 1 and 500),
  starts_at timestamptz not null default now(),
  ends_at timestamptz not null,
  status text not null default 'active'
    constraint challenges_status_check check (status in ('active', 'completed', 'ended')),
  constraint challenges_window_check check (ends_at > starts_at)
);

-- Covers created_by FK (ON DELETE SET NULL) and RLS.
create index challenges_created_by_idx
  on public.challenges (created_by)
  where created_by is not null;

-- Covers active challenge expiry checks.
create index challenges_active_ends_at_idx
  on public.challenges (ends_at)
  where status = 'active';

-- ---------------------------------------------------------------------------------------------
-- challenge_members: each member's invite/join state and contribution (R38, R39, D21).
create table public.challenge_members (
  challenge_id uuid not null references public.challenges (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  status text not null
    constraint challenge_members_status_check check (status in ('invited', 'joined', 'left')),
  joined_at timestamptz,
  points integer not null default 0
    constraint challenge_members_points_check check (points >= 0),
  primary key (challenge_id, user_id),
  constraint challenge_members_state_check check (
    (status <> 'joined' or joined_at is not null)
    and (status <> 'invited' or (joined_at is null and points = 0))
  )
);

-- Covers user_id FK cascade, RLS, the 3-active-challenges cap (D21), and sync updates.
create index challenge_members_user_status_idx
  on public.challenge_members (user_id, status);

-- ---------------------------------------------------------------------------------------------
-- push_tokens: Expo push tokens per user/device for challenge notifications (R40).
create table public.push_tokens (
  user_id uuid not null references auth.users (id) on delete cascade,
  token text not null
    constraint push_tokens_token_check check (char_length(token) between 1 and 512),
  platform text not null
    constraint push_tokens_platform_check check (platform in ('ios', 'android')),
  updated_at timestamptz not null default now(),
  primary key (user_id, token)
);

-- Covers deleting dead tokens reported by Expo push receipts (Task 4.6).
create index push_tokens_token_idx on public.push_tokens (token);

-- ---------------------------------------------------------------------------------------------
-- Row-level security: SELECT only, own rows only (D24). No client write policies anywhere.
alter table public.friendships enable row level security;
alter table public.invites enable row level security;
alter table public.blocks_reports enable row level security;
alter table public.challenges enable row level security;
alter table public.challenge_members enable row level security;
alter table public.push_tokens enable row level security;

create policy "Users read their own friendships" on public.friendships
  for select to authenticated
  using ((select auth.uid()) in (user_a, user_b));

create policy "Users read their own invites" on public.invites
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy "Users read their own blocks and reports" on public.blocks_reports
  for select to authenticated
  using (reporter_id = (select auth.uid()));

create policy "Users read their own challenges" on public.challenges
  for select to authenticated
  using (
    created_by = (select auth.uid())
    or exists (
      select 1
        from public.challenge_members m
       where m.challenge_id = challenges.id
         and m.user_id = (select auth.uid())
    )
  );

create policy "Users read their own challenge memberships" on public.challenge_members
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy "Users read their own push tokens" on public.push_tokens
  for select to authenticated
  using (user_id = (select auth.uid()));

-- Table privileges: anon gets nothing; authenticated may only SELECT; service_role writes (D24).
revoke all on table
  public.friendships, public.invites, public.blocks_reports,
  public.challenges, public.challenge_members, public.push_tokens
  from anon, authenticated;

grant select on table
  public.friendships, public.invites, public.blocks_reports,
  public.challenges, public.challenge_members, public.push_tokens
  to authenticated;

grant select, insert, update, delete on table
  public.friendships, public.invites, public.blocks_reports,
  public.challenges, public.challenge_members, public.push_tokens
  to service_role;

-- ---------------------------------------------------------------------------------------------
-- get_friends(): returns ONLY the R35 fields for accepted friends of auth.uid(), hiding anyone
-- blocked in either direction (R35, R36, D71, D75).
-- current_streak reads the D4 cache in public.streaks and decays stale caches to 0 when the
-- friend has missed an unprotected day in their saved time zone (no grace days, D71; travel
-- protection respected per D3/D50).
create function public.get_friends()
returns table (
  friend_id uuid,
  username text,
  avatar_id text,
  current_streak integer,
  active_course_ids text[]
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_rec record;
  v_today date;
begin
  if v_uid is null then
    return;
  end if;

  for v_rec in
    with accepted as (
      select f.user_b as fid
        from public.friendships f
       where f.user_a = v_uid
         and f.status = 'accepted'
      union all
      select f.user_a as fid
        from public.friendships f
       where f.user_b = v_uid
         and f.status = 'accepted'
    ),
    visible as (
      select a.fid
        from accepted a
       where not exists (
         select 1
           from public.blocks_reports br
          where br.kind = 'block'
            and (
              (br.reporter_id = v_uid and br.target_id = a.fid)
              or (br.reporter_id = a.fid and br.target_id = v_uid)
            )
       )
    )
    select
      p.user_id as fid,
      p.username::text as uname,
      p.avatar_id as aid,
      p.time_zone as tz,
      s.current as cached_streak,
      s.last_goal_date as last_streak_date,
      coalesce(
        (
          select array_agg(e.course_id order by e.added_at, e.course_id)
            from public.course_enrollment e
           where e.user_id = p.user_id
             and e.active = true
        ),
        '{}'::text[]
      ) as courses
    from visible v
    join public.profiles p on p.user_id = v.fid
    left join public.streaks s on s.user_id = p.user_id
    order by lower(p.username::text) nulls last, p.user_id
  loop
    -- Guard AT TIME ZONE so an empty or Postgres-unrecognised IANA zone on one friend's profile
    -- falls back to UTC rather than failing get_friends() for all of their friends.
    if v_rec.tz is null or v_rec.tz = '' then
      v_today := (now() at time zone 'UTC')::date;
    else
      begin
        v_today := (now() at time zone v_rec.tz)::date;
      exception
        when invalid_parameter_value then
          v_today := (now() at time zone 'UTC')::date;
      end;
    end if;

    friend_id := v_rec.fid;
    username := v_rec.uname;
    avatar_id := v_rec.aid;
    active_course_ids := v_rec.courses;

    -- Conservative D50 cache-decay check: treats any protected zero-session day in [T-7, T-2] as
    -- consuming the 7-day cooldown (if that day happened while streak was 0, this conservatively
    -- shows 0 for up to 1 day until the friend's next sync replays the full streak).
    if v_rec.cached_streak is null or v_rec.cached_streak = 0 or v_rec.last_streak_date is null then
      current_streak := 0;
    elsif v_rec.last_streak_date >= (v_today - 1) then
      current_streak := v_rec.cached_streak;
    elsif v_rec.last_streak_date = (v_today - 2)
      and exists (
        select 1
          from public.daily_activity da
         where da.user_id = v_rec.fid
           and da.local_date = (v_today - 1)
           and da.protected
      )
      and not exists (
        select 1
          from public.daily_activity da2
         where da2.user_id = v_rec.fid
           and da2.local_date between (v_today - 7) and (v_today - 2)
           and da2.protected
           and da2.sessions = 0
      ) then
      current_streak := v_rec.cached_streak;
    else
      current_streak := 0;
    end if;

    return next;
  end loop;
end;
$$;

revoke all on function public.get_friends() from public, anon, authenticated;
grant execute on function public.get_friends() to authenticated;
