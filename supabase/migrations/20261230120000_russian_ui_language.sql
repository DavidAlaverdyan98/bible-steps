-- D99: Russian is the third app language. A profile may now save 'ru' as its app language; the
-- check keeps every other value out, as before. No data changes: existing rows are 'hy', 'en' or
-- null, which the new check still allows. The list matches src/domain/languages.ts.
alter table public.profiles
  drop constraint profiles_ui_language_check,
  add constraint profiles_ui_language_check check (ui_language in ('hy', 'en', 'ru'));
