-- Step 3, Task 3.5: the public Storage bucket `content` for lesson packs (R22, R24, D65).
-- Anyone can read its files through the public URL (lessons are not personal data). Only the
-- secret key (packs:upload) can write: storage.objects gets no insert, update or delete policy.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('content', 'content', true, 5242880, array['application/json'])
on conflict (id) do update
  set public = true,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;
