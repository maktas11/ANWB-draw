-- Run in a new Supabase project's SQL editor. Enable anonymous sign-ins in Auth.
create table public.characters(id text primary key, owner uuid not null references auth.users(id), payload jsonb not null check(octet_length(payload::text)<2000000));
create table public.backgrounds(room integer primary key check(room between 0 and 2), owner uuid not null references auth.users(id), image text not null check(octet_length(image)<2000000));
create table public.reports(id bigint generated always as identity primary key, character_id text not null, reason text not null check(length(reason) between 1 and 500), owner uuid not null references auth.users(id), created_at timestamptz default now());
create table public.reactions(id bigint generated always as identity primary key, character_id text not null, emoji text not null check(emoji in ('👋','❤️','🙌')), owner uuid not null references auth.users(id), created_at timestamptz default now());
alter table public.characters enable row level security;
alter table public.backgrounds enable row level security;
alter table public.reports enable row level security;
alter table public.reactions enable row level security;
create policy "read characters" on public.characters for select to authenticated using(true);
create policy "create own" on public.characters for insert to authenticated with check(owner=auth.uid());
create policy "edit own" on public.characters for update to authenticated using(owner=auth.uid()) with check(owner=auth.uid());
create policy "delete own" on public.characters for delete to authenticated using(owner=auth.uid());
create policy "read backgrounds" on public.backgrounds for select to authenticated using(true);
create policy "create backgrounds" on public.backgrounds for insert to authenticated with check(owner=auth.uid());
-- Shared backgrounds are intentionally collaborative.
create policy "replace backgrounds" on public.backgrounds for update to authenticated using(true) with check(owner=auth.uid());
create policy "submit report" on public.reports for insert to authenticated with check(owner=auth.uid());
create policy "read reactions" on public.reactions for select to authenticated using(true);
create policy "send reaction" on public.reactions for insert to authenticated with check(owner=auth.uid());
alter publication supabase_realtime add table public.characters,public.backgrounds,public.reactions;
-- Moderation: use the protected Supabase table editor to inspect reports and remove content.
-- Never expose the service-role key. Configure CAPTCHA/rate limits before opening public writes.
