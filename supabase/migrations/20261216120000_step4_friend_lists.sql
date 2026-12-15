-- Step 4, Task 4.4: the two read-only lists the Friends screens need (R34, R36, D24, D75, D77).
-- Same rules as get_friends(): SECURITY DEFINER with an empty search_path, no user-id parameter
-- (auth.uid() only), execute for authenticated only, and the fewest fields the screens need.
-- No table changes and no write policies: every change still goes through the friends function.

-- ---------------------------------------------------------------------------------------------
-- get_friend_requests(): the caller's PENDING requests only, with the other person's username
-- and avatar so S19 can show who is asking (incoming: Accept / Decline) or who they asked
-- (outgoing: Cancel). Anyone blocked in either direction is hidden (R36).
create function public.get_friend_requests()
returns table (
  user_id uuid,
  username text,
  avatar_id text,
  direction text
)
language sql
stable
security definer
set search_path = ''
as $$
  with me as (
    select auth.uid() as uid
  ),
  pending as (
    select
      case when f.user_a = me.uid then f.user_b else f.user_a end as other_id,
      case when f.requested_by = me.uid then 'outgoing' else 'incoming' end as dir,
      f.created_at
    from public.friendships f, me
    where me.uid is not null
      and me.uid in (f.user_a, f.user_b)
      and f.status = 'pending'
  )
  select p.user_id, p.username::text, p.avatar_id, pending.dir
    from pending
    join public.profiles p on p.user_id = pending.other_id
    cross join me
   where not exists (
     select 1
       from public.blocks_reports br
      where br.kind = 'block'
        and (
          (br.reporter_id = me.uid and br.target_id = pending.other_id)
          or (br.reporter_id = pending.other_id and br.target_id = me.uid)
        )
   )
   order by pending.dir, pending.created_at desc, p.user_id;
$$;

revoke all on function public.get_friend_requests() from public, anon, authenticated;
grant execute on function public.get_friend_requests() to authenticated;

-- ---------------------------------------------------------------------------------------------
-- get_blocked_users(): only the people the CALLER blocked (Settings → Blocked users, R36).
-- Never who blocked the caller: rows where the caller is the target are not read at all.
create function public.get_blocked_users()
returns table (
  user_id uuid,
  username text,
  avatar_id text
)
language sql
stable
security definer
set search_path = ''
as $$
  select p.user_id, p.username::text, p.avatar_id
    from public.blocks_reports br
    join public.profiles p on p.user_id = br.target_id
   where auth.uid() is not null
     and br.reporter_id = auth.uid()
     and br.kind = 'block'
   order by br.created_at desc, p.user_id;
$$;

revoke all on function public.get_blocked_users() from public, anon, authenticated;
grant execute on function public.get_blocked_users() to authenticated;
