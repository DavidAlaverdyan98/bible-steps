-- D84: server-only retention, independent of notification delivery (D79).
-- A 22-hour cutoff allows for the hourly interval plus one hour of scheduling margin.
create extension if not exists pg_cron;

select cron.schedule(
  'expire-push-tickets',
  '0 * * * *',
  $$delete from public.push_tickets where created_at <= now() - interval '22 hours'$$
);
