begin;
-- Blank details are allowed; supplied links must still identify the same property.
create or replace function public.prepare_agreement() returns trigger language plpgsql set search_path = public as $$
begin
  new.ta_reference := coalesce(nullif(trim(new.ta_reference), ''), 'TA-' || gen_random_uuid()::text);
  new.status := coalesce(new.status, 'preparation');
  new.payment_status := coalesce(new.payment_status, 'pending');
  new.stamping_due_days := coalesce(new.stamping_due_days, 14);
  if new.unit_id is not null and not exists (
    select 1 from units where id = new.unit_id and property_id is not distinct from new.property_id
  ) then raise exception 'Unit must belong to the selected property'; end if;
  new.stamping_due_date := new.stamping_submission_date + new.stamping_due_days;
  return new;
end $$;
notify pgrst, 'reload schema';
commit;
