-- Explicit execute grants for browser/API ranking calls.
revoke all on function public.ironrank_calculate(numeric,numeric,numeric,numeric,numeric,text) from public;
grant execute on function public.ironrank_calculate(numeric,numeric,numeric,numeric,numeric,text) to anon, authenticated;
