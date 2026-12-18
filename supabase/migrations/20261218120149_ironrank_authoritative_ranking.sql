-- Authoritative IronRank profile/log ranking and signed-in storage support.

create or replace function public.ironrank_calculate(
  p_bodyweight_kg numeric,
  p_bench_kg numeric,
  p_squat_kg numeric,
  p_deadlift_kg numeric,
  p_ohp_kg numeric,
  p_sex text
)
returns table (
  bench_score numeric,
  squat_score numeric,
  deadlift_score numeric,
  ohp_score numeric,
  ironrank_score numeric,
  total_kg numeric,
  relative_ratio numeric,
  tier text
)
language plpgsql
security definer
set search_path = public
as $$
declare
  elite_bench numeric;
  elite_squat numeric;
  elite_deadlift numeric;
  elite_ohp numeric;
  score_bench numeric;
  score_squat numeric;
  score_deadlift numeric;
  score_ohp numeric;
  overall numeric;
begin
  if p_bodyweight_kg is null or p_bodyweight_kg not between 30 and 300 then
    raise exception 'Bodyweight must be between 30 and 300 kg';
  end if;

  if p_bench_kg is null or p_bench_kg not between 1 and 600
     or p_squat_kg is null or p_squat_kg not between 1 and 600
     or p_deadlift_kg is null or p_deadlift_kg not between 1 and 600
     or p_ohp_kg is null or p_ohp_kg not between 1 and 600 then
    raise exception 'Lift values must be between 1 and 600 kg';
  end if;

  if p_sex not in ('male', 'female') then
    raise exception 'Sex must be male or female';
  end if;

  if p_sex = 'male' then
    elite_bench := 1.60;
    elite_squat := 2.30;
    elite_deadlift := 2.80;
    elite_ohp := 1.05;
  else
    elite_bench := 1.05;
    elite_squat := 1.85;
    elite_deadlift := 2.25;
    elite_ohp := 0.70;
  end if;

  score_bench := least(100, greatest(0, (p_bench_kg / p_bodyweight_kg / elite_bench) * 100));
  score_squat := least(100, greatest(0, (p_squat_kg / p_bodyweight_kg / elite_squat) * 100));
  score_deadlift := least(100, greatest(0, (p_deadlift_kg / p_bodyweight_kg / elite_deadlift) * 100));
  score_ohp := least(100, greatest(0, (p_ohp_kg / p_bodyweight_kg / elite_ohp) * 100));

  overall := round((score_bench * 0.25 + score_squat * 0.30 + score_deadlift * 0.30 + score_ohp * 0.15)::numeric, 1);

  return query select
    round(score_bench, 1),
    round(score_squat, 1),
    round(score_deadlift, 1),
    round(score_ohp, 1),
    overall,
    p_bench_kg + p_squat_kg + p_deadlift_kg + p_ohp_kg,
    round((p_bench_kg + p_squat_kg + p_deadlift_kg + p_ohp_kg) / p_bodyweight_kg, 4),
    case
      when overall >= 95 then 'Titan'
      when overall >= 80 then 'Diamond'
      when overall >= 60 then 'Gold'
      when overall >= 40 then 'Silver'
      when overall >= 20 then 'Bronze'
      else 'Iron'
    end;
end;
$$;

revoke all on function public.ironrank_calculate(numeric,numeric,numeric,numeric,numeric,text) from public;
grant execute on function public.ironrank_calculate(numeric,numeric,numeric,numeric,numeric,text) to anon, authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'ironrank-assets',
  'ironrank-assets',
  false,
  5242880,
  array['image/jpeg','image/png','image/webp']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

alter publication supabase_realtime add table public.profiles;
alter publication supabase_realtime add table public.lift_logs;
