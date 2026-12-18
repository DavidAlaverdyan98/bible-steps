-- Backlog fix (D24, D78): only joined members can read a challenge row via PostgREST.
-- Members who left (including a creator who left) and invited/stale-invited rows cannot read it
-- directly (valid invitations are returned by Edge Functions after block/friendship checks).

drop policy "Users read their own challenges" on public.challenges;

create policy "Users read their own challenges" on public.challenges
  for select to authenticated
  using (
    exists (
      select 1
        from public.challenge_members m
       where m.challenge_id = challenges.id
         and m.user_id = (select auth.uid())
         and m.status = 'joined'
    )
  );
