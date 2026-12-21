-- Quran Lock on a child's iPhone (ADR 0027). A paired phone records whether it is an Android phone
-- or an iPhone, and the lock settings record the iPhone's strength (a Firm lock uses Screen Time's
-- child authorization, a Soft lock the individual one). Both are set by the server only: the new
-- columns inherit the tables' server-only privileges, so no grant is added here. The phone also
-- reports a new tamper type when the Screen Time permission is taken away.

alter table public.child_devices
  add column platform text check (platform in ('android', 'ios'));

alter table public.quran_lock_settings
  add column ios_strength text check (ios_strength in ('firm', 'soft'));

alter table public.quran_lock_tamper drop constraint quran_lock_tamper_type_check;
alter table public.quran_lock_tamper add constraint quran_lock_tamper_type_check
  check (type in ('usage_access_revoked', 'overlay_revoked', 'service_stopped', 'screen_time_revoked'));
