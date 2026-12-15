-- Step 4, Task 4.1: usernames, preset avatars, and challenge push mute (R26, R37, D19, D74).
-- Existing RLS on public.profiles (SELECT own row only, no client writes, D24) covers these columns.

create extension if not exists citext with schema extensions;

alter table public.profiles
  add column username extensions.citext unique
    constraint profiles_username_format_check check (
      username is null or (
        length(username::text) between 3 and 20
        and username::text ~ '^[A-Za-z0-9_.]+$'
        and left(username::text, 1) <> '.'
        and right(username::text, 1) <> '.'
        and position('..' in username::text) = 0
      )
    ),
  add column avatar_id text
    constraint profiles_avatar_id_check check (
      avatar_id is null or avatar_id in (
        'sunrise', 'hills', 'waves', 'star', 'leaf', 'compass', 'arch', 'diamond',
        'rings', 'stripes', 'mosaic', 'petals', 'horizon', 'prism', 'moon', 'clouds'
      )
    ),
  add column challenge_push_muted boolean not null default false;
