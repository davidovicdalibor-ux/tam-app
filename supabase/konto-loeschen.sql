-- TAM: "Konto löschen" direkt in der App/Website (Pflicht für den Apple App Store und Google Play).
-- Einmal im Supabase SQL Editor ausführen. Wiederholbar.
-- Löscht den angemeldeten Benutzer. Profil, Inserate, Nachrichten, Freischaltungen und
-- Traumwohnung-Alarm hängen per "on delete cascade" daran und verschwinden mit.
-- Die Zahlungsbelege selbst bleiben bei Stripe gespeichert (Aufbewahrungspflicht).

create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Nicht angemeldet';
  end if;
  delete from auth.users where id = auth.uid();
end;
$$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
