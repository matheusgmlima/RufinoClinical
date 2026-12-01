-- Fixed-window counters for calls that reach third-party APIs (CEP lookup, carrier quotes), so an
-- anonymous visitor cannot burn the store's API quotas. Only the server (service role) counts.

create table private.rate_limits (
  key text primary key check (char_length(key) <= 120),
  window_start timestamptz not null,
  hits integer not null
);
alter table private.rate_limits enable row level security;

-- True while the key is within p_limit hits per p_window_seconds (and counts this hit).
create or replace function public.consume_rate_limit(p_key text, p_limit integer, p_window_seconds integer)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_hits integer;
begin
  insert into private.rate_limits as t (key, window_start, hits)
  values (p_key, now(), 1)
  on conflict (key) do update set
    hits = case when t.window_start < now() - make_interval(secs => p_window_seconds) then 1 else t.hits + 1 end,
    window_start = case when t.window_start < now() - make_interval(secs => p_window_seconds) then now() else t.window_start end
  returning hits into current_hits;
  return current_hits <= p_limit;
end;
$$;
revoke all on function public.consume_rate_limit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.consume_rate_limit(text, integer, integer) to service_role;

select cron.schedule('purge-rate-limits', '23 4 * * *', $$delete from private.rate_limits where window_start < now() - interval '1 day'$$);
