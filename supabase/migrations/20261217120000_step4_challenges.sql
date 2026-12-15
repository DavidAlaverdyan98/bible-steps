-- Step 4, Task 4.5: weekly group challenges (R28, R38, R39, D21, D24, D78).
-- These tables hold no data yet on any cloud project; this only adds a column, a rate-limit kind
-- and a clean-up trigger.

-- ---------------------------------------------------------------------------------------------
-- invited_at: pending invitations are listed in the order they were sent (D78).
alter table public.challenge_members
  add column invited_at timestamptz not null default now();

-- Covers the per-challenge member reads in sync and the challenges function.
create index challenge_members_challenge_status_idx
  on public.challenge_members (challenge_id, status);

-- ---------------------------------------------------------------------------------------------
-- D78: at most 10 challenge creates and invites an hour per user, counted in social_rate_events.
alter table public.social_rate_events
  drop constraint social_rate_events_kind_check;
alter table public.social_rate_events
  add constraint social_rate_events_kind_check
    check (kind in ('request', 'search', 'decline', 'cancel', 'challenge'));

-- ---------------------------------------------------------------------------------------------
-- When a member row is deleted (account deletion, R28):
--   * if it was the creator (or the creator is already gone), pending invitations are cancelled:
--     only the creator could invite, and an invitee joining without them would join strangers;
--   * a challenge with no joined member left is deleted (its rows cascade).
-- SECURITY DEFINER because account deletion runs as the auth admin role (as the blocks trigger).
create function public.handle_challenge_member_deleted()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  creator uuid;
  found_challenge boolean;
begin
  select true, c.created_by
    into found_challenge, creator
    from public.challenges c
   where c.id = old.challenge_id
     for no key update; -- the challenge first, as every function does (no deadlock with join)
  if found_challenge is null then
    return null; -- the challenge itself is being deleted
  end if;

  if creator is null or creator = old.user_id then
    delete from public.challenge_members
     where challenge_id = old.challenge_id
       and status = 'invited';
  end if;

  if not exists (
    select 1
      from public.challenge_members m
     where m.challenge_id = old.challenge_id
       and m.status = 'joined'
  ) then
    delete from public.challenges where id = old.challenge_id;
  end if;
  return null;
end;
$$;

revoke all on function public.handle_challenge_member_deleted() from public, anon, authenticated;

create trigger on_challenge_member_deleted
  after delete on public.challenge_members
  for each row execute function public.handle_challenge_member_deleted();
