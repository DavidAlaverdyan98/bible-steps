-- Backlog hardening (D76): allow hourly rate-limit events for create_invite, block, and report
-- attempts (including unknown-target reports) in social_rate_events.

alter table public.social_rate_events
  drop constraint social_rate_events_kind_check;

alter table public.social_rate_events
  add constraint social_rate_events_kind_check
    check (
      kind in ('request', 'search', 'decline', 'cancel', 'challenge', 'invite', 'block', 'report')
    );
