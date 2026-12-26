-- A signed-out child phone keeps its row so a still-valid token is refused, but only the random ids
-- are needed for that. The server now clears the rest when it revokes a phone; this clears the
-- phones revoked before that.
update public.child_devices
   set label = 'Signed out', last_seen_at = null, platform = null
 where revoked_at is not null;

-- Tries are only read for 15 minutes, and one may hold an internet address. The server now clears
-- older ones itself.
delete from public.child_login_attempts where at < now() - interval '15 minutes';
