-- ==================================================================
-- Astranova 2K27: phone numbers are exactly 10 digits
-- Run once in Supabase → SQL Editor → New query → paste → Run.
-- Safe to run again.
--
-- 1. Turns older saved numbers like "+919876543210" or "09876543210"
--    into "9876543210".
-- 2. From now on the profiles table only accepts exactly 10 digits.
-- ==================================================================

update public.profiles
   set phone = right(regexp_replace(phone, '\D', '', 'g'), 10)
 where phone !~ '^[0-9]{10}$'
   and regexp_replace(phone, '\D', '', 'g') ~ '^(91|0)?[0-9]{10}$';

-- Drop whatever phone check the table has (01_profiles.sql made an unnamed one).
do $$
declare c record;
begin
  for c in
    select conname from pg_constraint
     where conrelid = 'public.profiles'::regclass and contype = 'c'
       and pg_get_constraintdef(oid) ilike '%phone%'
  loop
    execute format('alter table public.profiles drop constraint %I', c.conname);
  end loop;
end $$;

-- "not valid" keeps any odd old row that could not be fixed above
-- (that player is asked to type a 10-digit number before registering);
-- every new insert and update must be exactly 10 digits.
alter table public.profiles
  add constraint profiles_phone_10_digits check (phone ~ '^[0-9]{10}$') not valid;
