create table public.pianoear_progress (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind text not null check (kind in ('session', 'mastery', 'minutes')),
  record_id text not null check (length(record_id) between 1 and 240),
  revision bigint not null check (revision >= 0),
  payload jsonb not null check (jsonb_typeof(payload) = 'object'),
  primary key (user_id, kind, record_id)
);

alter table public.pianoear_progress enable row level security;
revoke all on public.pianoear_progress from anon, authenticated;
grant select, insert, update on public.pianoear_progress to authenticated;

create policy "Read own practice progress" on public.pianoear_progress
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Insert own practice progress" on public.pianoear_progress
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Update own practice progress" on public.pianoear_progress
  for update to authenticated using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create function public.merge_pianoear_progress(expected_user uuid, records jsonb)
returns void language sql security invoker set search_path = ''
as $$
  insert into public.pianoear_progress as stored (kind, record_id, revision, payload)
  select incoming.kind, incoming.record_id, incoming.revision, incoming.payload
  from jsonb_to_recordset(records) as incoming(kind text, record_id text, revision bigint, payload jsonb)
  where (select auth.uid()) = expected_user
  on conflict (user_id, kind, record_id) do update
  set revision = excluded.revision, payload = excluded.payload
  where excluded.revision > stored.revision;
$$;

revoke all on function public.merge_pianoear_progress(uuid, jsonb) from public, anon;
grant execute on function public.merge_pianoear_progress(uuid, jsonb) to authenticated;
