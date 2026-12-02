-- Private Supabase Storage bucket for Zhixing knowledge-card media.
-- Run once in Supabase Dashboard -> SQL Editor as a database owner.
-- New uploads are limited to 50 MB per object (the Supabase Free-plan maximum); existing objects are not rewritten.
-- Files larger than 6 MiB use TUS resumable uploads with 6 MiB chunks.
-- The project-wide Storage Settings limit must also be >= 50 MB.
-- Safe to re-run. Each Auth user may manage only objects in their own UUID folder.

begin;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'knowledge-media',
  'knowledge-media',
  false,
  52428800,
  array[
    'image/png',
    'image/jpeg',
    'image/gif',
    'image/webp',
    'image/avif',
    'image/bmp',
    'application/pdf',
    'text/plain',
    'text/csv',
    'text/markdown',
    'application/json',
    'application/zip',
    'application/gzip',
    'application/octet-stream',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/msword',
    'application/vnd.ms-excel',
    'application/vnd.ms-powerpoint'
  ]::text[]
)
on conflict (id) do update
set
  name = excluded.name,
  public = false,
  file_size_limit = 52428800,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "knowledge_media_read_own" on storage.objects;
create policy "knowledge_media_read_own"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'knowledge-media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "knowledge_media_upload_own" on storage.objects;
create policy "knowledge_media_upload_own"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'knowledge-media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "knowledge_media_update_own" on storage.objects;
create policy "knowledge_media_update_own"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'knowledge-media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'knowledge-media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "knowledge_media_delete_own" on storage.objects;
create policy "knowledge_media_delete_own"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'knowledge-media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );


-- Durable two-phase media deletion queue. Removed objects remain quarantined for
-- 24 hours, allowing other devices and the editor/Undo window to restore references.
create table if not exists public.knowledge_media_gc_queue (
  user_id uuid not null references auth.users (id) on delete cascade,
  object_path text not null,
  scheduled_at timestamptz not null default pg_catalog.now(),
  delete_after timestamptz not null,
  constraint knowledge_media_gc_queue_user_path_pk primary key (user_id, object_path),
  constraint knowledge_media_gc_queue_owned_path check (
    object_path !~ '(^|/)\.\.(/|$)'
    and pg_catalog.split_part(object_path, '/', 1) = user_id::text
    and pg_catalog.strpos(object_path, '/') > 0
    and delete_after > scheduled_at
  )
);

alter table public.knowledge_media_gc_queue enable row level security;
drop policy if exists "knowledge_media_gc_select_own" on public.knowledge_media_gc_queue;
create policy "knowledge_media_gc_select_own"
  on public.knowledge_media_gc_queue for select to authenticated
  using ((select auth.uid()) = user_id);
drop policy if exists "knowledge_media_gc_insert_own" on public.knowledge_media_gc_queue;
create policy "knowledge_media_gc_insert_own"
  on public.knowledge_media_gc_queue for insert to authenticated
  with check ((select auth.uid()) = user_id);
drop policy if exists "knowledge_media_gc_update_own" on public.knowledge_media_gc_queue;
create policy "knowledge_media_gc_update_own"
  on public.knowledge_media_gc_queue for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
drop policy if exists "knowledge_media_gc_delete_own" on public.knowledge_media_gc_queue;
create policy "knowledge_media_gc_delete_own"
  on public.knowledge_media_gc_queue for delete to authenticated
  using ((select auth.uid()) = user_id);

-- Upsert is used when an attachment is removed again. Never let a stale/offline
-- device shorten a grace period already scheduled by another device.
create or replace function public.keep_knowledge_media_gc_grace_monotonic()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    new.delete_after := greatest(new.delete_after, old.delete_after);
  end if;
  return new;
end;
$$;
drop trigger if exists knowledge_media_gc_grace_monotonic on public.knowledge_media_gc_queue;
create trigger knowledge_media_gc_grace_monotonic
  before update on public.knowledge_media_gc_queue
  for each row execute function public.keep_knowledge_media_gc_grace_monotonic();

revoke all on table public.knowledge_media_gc_queue from public, anon, authenticated, service_role;
grant select, insert, update, delete on table public.knowledge_media_gc_queue to authenticated;
comment on table public.knowledge_media_gc_queue is
  'Per-user delayed queue for Storage object deletion; rows are rechecked against workspace references after the grace period.';

commit;
