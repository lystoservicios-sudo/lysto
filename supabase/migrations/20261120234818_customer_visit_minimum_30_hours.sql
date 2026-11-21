-- Existing requests retain their date-based deadline. New customer contracts
-- retain the exact deadline established by the server at submission.
alter table public.service_requests add column booking_not_before_at timestamptz;
comment on column public.service_requests.booking_not_before_at is
  'Immutable earliest visit instant for new automatic customer requests.';

create function private.assert_customer_booking_start(p_start timestamptz, p_minimum timestamptz)
returns void language plpgsql immutable security invoker set search_path='' as $$
begin
  if p_minimum is not null and (p_start is null or p_start < p_minimum) then
    raise exception using errcode='22023', message='booking_notice_required';
  end if;
end; $$;
revoke all on function private.assert_customer_booking_start(timestamptz,timestamptz) from public,anon,authenticated,service_role;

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
  perform private.assert_customer_booking_date(new.preferred_date,new.booking_not_before);
  if new.booking_not_before_at is not null then
    perform private.assert_customer_booking_start(
      (new.preferred_date + substring(new.preferred_time_window from '^[0-9]{2}:[0-9]{2}')::time)
        at time zone 'America/Argentina/Buenos_Aires',
      new.booking_not_before_at);
  end if;
  return new;
end; $$;

create or replace function private.guard_customer_reservation_notice()
returns trigger language plpgsql security definer set search_path='' as $$
declare v_minimum date; v_minimum_at timestamptz;
begin
  select r.booking_not_before,r.booking_not_before_at into v_minimum,v_minimum_at
    from public.jobs j join public.service_requests r on r.id=j.request_id where j.id=new.job_id;
  perform private.assert_customer_booking_date(
    (new.starts_at at time zone 'America/Argentina/Buenos_Aires')::date,v_minimum);
  perform private.assert_customer_booking_start(new.starts_at,v_minimum_at);
  return new;
end; $$;

-- Both the preview and the final preparation call this function. Preserve the
-- deployed definition, including actor, tariff and eligibility checks.
do $migration$
declare
  v_source text := pg_get_functiondef('private.read_customer_request_context(uuid,uuid,uuid,jsonb)'::regprocedure);
  v_previous text := $old$(p_input->>'preferredDate')::date < private.minimum_customer_visit_date(clock_timestamp())$old$;
begin
  if (length(v_source)-length(replace(v_source,v_previous,'')))/length(v_previous) <> 1 then
    raise exception 'Unexpected customer request booking predicate';
  end if;
  execute replace(v_source,v_previous,$new$v_start < statement_timestamp() + interval '30 hours'$new$);
end; $migration$;
