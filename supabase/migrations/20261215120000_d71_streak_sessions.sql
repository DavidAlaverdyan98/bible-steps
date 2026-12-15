-- D71 (Dec 15, 2026): a streak day is a day with at least one accepted lesson or Practice session.
-- The daily goal no longer counts for the streak, and there are no grace days.

-- ---------------------------------------------------------------------------------------------
-- daily_activity.sessions: how many lessons and Practice sessions the server accepted that day.
-- One or more makes a streak day. A count, not minutes > 0: an accepted result may have 0 minutes.
alter table public.daily_activity
  add column sessions smallint not null default 0
    constraint daily_activity_sessions_check check (sessions >= 0);

-- Fill it for the days already recorded, from the accepted results on their stored date (D49).
update public.daily_activity a
   set sessions = c.n
  from (
    select user_id, local_date, count(*)::smallint as n
      from public.lesson_results
     where status = 'accepted'
     group by user_id, local_date
  ) c
 where a.user_id = c.user_id
   and a.local_date = c.local_date;

-- ---------------------------------------------------------------------------------------------
-- streaks: the cached replay (D4) is rewritten at each user's next sync with the new rule. Until a
-- later cleanup migration, grace_days is always 0 and last_goal_date holds the last streak day;
-- they are kept now so the functions deployed before this change keep working during the deploy.
update public.streaks set grace_days = 0 where grace_days <> 0;

comment on column public.streaks.grace_days is 'Unused since D71: always 0. To drop.';
comment on column public.streaks.last_goal_date is
  'Since D71: the last streak day (a day with an accepted session). To rename.';
