-- When an ayah last became memorized (reviews and re-posts of the same status leave it alone).
alter table public.ayah_progress add column memorized_at timestamptz;
update public.ayah_progress set memorized_at = updated_at where status = 'memorized';
