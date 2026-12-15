-- Step 4, Task 4.6: Expo push tickets, kept until their receipts are checked (R40, D24, D79).
-- Server-only. A row holds the ticket ID Expo returned and the token it was sent to, so a later
-- receipt saying `DeviceNotRegistered` can delete that dead token from push_tokens. Rows are
-- dropped once checked, after 24 hours at the latest, and with the account (R28).

create table public.push_tickets (
  ticket_id text primary key
    constraint push_tickets_ticket_id_check check (char_length(ticket_id) between 1 and 128),
  user_id uuid not null references auth.users (id) on delete cascade,
  token text not null
    constraint push_tickets_token_check check (char_length(token) between 1 and 512),
  created_at timestamptz not null default now()
);

-- Covers "tickets older than 15 minutes, oldest first" and the 24-hour clean-up.
create index push_tickets_created_at_idx on public.push_tickets (created_at);

-- Covers the user_id FK cascade.
create index push_tickets_user_id_idx on public.push_tickets (user_id);

-- Server-only table: RLS enabled, no client policies, zero privileges for anon/authenticated (D24).
alter table public.push_tickets enable row level security;

revoke all on table public.push_tickets from anon, authenticated;

grant select, insert, update, delete on table public.push_tickets to service_role;
