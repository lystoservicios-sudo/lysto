-- Maintenance drafts and warranty revisits are created before scheduling.
-- Preserve the deadline at creation. Every dated request and actual reservation
-- must still meet its original notice period.
create or replace function private.guard_customer_booking_notice()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if tg_op='INSERT' then
    if new.contract_source='automatic_customer_request' then
      new.booking_not_before := null;
      new.booking_not_before_at := statement_timestamp() + interval '30 hours';
    else
      new.booking_not_before := private.minimum_customer_visit_date(clock_timestamp());
      new.booking_not_before_at := null;
    end if;
  elsif row(new.booking_not_before,new.booking_not_before_at)
      is distinct from row(old.booking_not_before,old.booking_not_before_at) then
    raise exception using errcode='22023', message='booking_notice_immutable';
  end if;
  if new.contract_source is null and new.preferred_date is null
      and new.preferred_time_window is null and new.booking_not_before_at is null
      and (new.status = 'draft' or new.replacement_of_request_id is not null)
      and (tg_op = 'INSERT' or old.preferred_date is null) then
    return new;
  end if;
  perform private.assert_customer_booking_date(new.preferred_date,new.booking_not_before);
  if new.booking_not_before_at is not null then
    perform private.assert_customer_booking_start(
      (new.preferred_date + substring(new.preferred_time_window from '^[0-9]{2}:[0-9]{2}')::time)
        at time zone 'America/Argentina/Buenos_Aires',
      new.booking_not_before_at);
  end if;
  return new;
end; $$;
