-- Exercise the real direct-assignment and checkout functions entirely in one
-- transaction. No technician sign-in, payment provider call or email delivery.
begin;
select plan(6);

do $$
declare
  v_owner_id uuid:=gen_random_uuid();
  v_customer_id uuid:=gen_random_uuid();
  v_professional_id uuid:=gen_random_uuid();
  v_address_id uuid:=gen_random_uuid();
  v_equipment_id uuid:=gen_random_uuid();
  v_category_id uuid; v_issue_id uuid;
  v_day date:=private.minimum_customer_visit_date(clock_timestamp())+7;
  v_starts_at timestamptz:=(v_day+time '10:00') at time zone 'America/Argentina/Buenos_Aires';
  v_admin jsonb; v_customer jsonb; v_input jsonb; v_saved jsonb; v_sent jsonb;
  v_customer_view jsonb; v_summary jsonb; v_confirmed jsonb; v_checkout public.marketplace_checkouts%rowtype;
  v_replayed public.marketplace_checkouts%rowtype; v_q public.service_quotes%rowtype;
  v_event private.outbox_events%rowtype; v_delivery jsonb;
  v_case private.financial_exception_cases%rowtype;
begin
  -- Mirror the server-side session checks, including the owner's verified factor.
  insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data) values
    (v_owner_id,'direct-assignment-owner@example.invalid',now(),'{"app_role":"admin"}'),
    (v_customer_id,'direct-assignment-customer@example.invalid',now(),'{"app_role":"customer"}'),
    (v_professional_id,'direct-assignment-tech@example.invalid',now(),'{"app_role":"professional"}');
  insert into auth.mfa_factors(id,user_id,factor_type,status,secret,created_at,updated_at)
    values(v_owner_id,v_owner_id,'totp','verified','sql-fixture-not-an-auth-secret',now(),now());
  insert into auth.sessions(id,user_id,aal,factor_id,created_at,updated_at) values
    (v_owner_id,v_owner_id,'aal2',v_owner_id,now(),now()),
    (v_customer_id,v_customer_id,'aal1',null,now(),now());
  insert into public.profiles(id,auth_user_id,role,email,first_name,last_name)
    select id,id,(raw_app_meta_data->>'app_role')::public.user_role,email,'Direct','Assignment'
    from auth.users where id in (v_owner_id,v_customer_id,v_professional_id);
  insert into public.admin_profiles(id,profile_id) values(v_owner_id,v_owner_id);
  insert into private.admin_profile_permissions(admin_profile_id,permission) values(v_owner_id,'owner');
  insert into public.customer_profiles(id,profile_id) values(v_customer_id,v_customer_id);
  insert into public.professional_profiles(id,profile_id,status,base_location)
    values(v_professional_id,v_professional_id,'approved','CABA zona de ensayo');
  v_admin=jsonb_build_object('sub',v_owner_id,'session_id',v_owner_id,'role','authenticated','aal','aal2','app_metadata',jsonb_build_object('app_role','admin'));
  v_customer=jsonb_build_object('sub',v_customer_id,'session_id',v_customer_id,'role','authenticated','aal','aal1','app_metadata',jsonb_build_object('app_role','customer'));

  -- Use the same service catalog with or without seed.sql.
  insert into public.service_categories(slug,name)
    values('aire_acondicionado','Aire acondicionado') on conflict(slug) do nothing;
  select id into strict v_category_id from public.service_categories where slug='aire_acondicionado' and active;
  insert into public.service_issue_types(category_id,slug,name)
    values(v_category_id,'mantenimiento','Mantenimiento') on conflict(category_id,slug) do nothing;
  select id into strict v_issue_id from public.service_issue_types where category_id=v_category_id and slug='mantenimiento' and active;

  -- The technician covers this customer's city and has a free slot after the minimum notice.
  insert into public.customer_addresses(id,customer_id,street,number,city,province,property_type)
    values(v_address_id,v_customer_id,'Dirección de ensayo','123','CABA','Buenos Aires','house');
  insert into public.customer_equipment(id,customer_id,address_id,category_id,nickname)
    values(v_equipment_id,v_customer_id,v_address_id,v_category_id,'Aire de prueba');
  insert into public.professional_service_categories(professional_id,category_id,approved)
    values(v_professional_id,v_category_id,true);
  insert into public.professional_tools(professional_id,tool_code,tool_label,has_tool)
    values(v_professional_id,'fixture_tool','Herramienta de prueba',true);
  insert into public.professional_service_zones(professional_id,zone_slug,zone_name)
    values(v_professional_id,'caba','CABA');
  insert into public.professional_availability(professional_id,weekday,start_time,end_time)
    values(v_professional_id,extract(dow from v_day)::integer,'08:00','17:00');
  insert into public.mp_split_connected_accounts(seller_id,mercado_pago_user_id,encrypted_access_token,access_token_expires_at,created_at,updated_at)
    values(v_professional_id::text,'456789','fixture-only-not-a-token',now()+interval '1 hour',now(),now());

  v_input=jsonb_build_object('id',gen_random_uuid(),'expectedVersion',0,'action','draft','customerId',v_customer_id,
    'addressId',v_address_id,'equipmentId',v_equipment_id,'categoryId',v_category_id,'issueTypeId',v_issue_id,
    'professionalId',v_professional_id,'serviceTitle','Verificación transaccional sin persistencia',
    'description','Servicio de comprobación que se revierte en esta misma transacción; no enviar ni cobrar.',
    'startsAt',v_starts_at,'durationMinutes',60,'travelBufferMinutes',0,'total',100.05,
    'commission',jsonb_build_object('mode','percentage','value',17.5));
  perform set_config('request.jwt.claims',v_admin::text,true);
  v_saved=public.save_admin_service_request(v_input);
  if v_saved->>'state' is distinct from 'draft' then raise exception 'Draft not saved'; end if;
  begin perform public.save_admin_service_request(v_input); raise exception 'Stale draft must fail'; exception when serialization_failure then null; end;
  v_input=v_input||jsonb_build_object('action','send','expectedVersion',(v_saved->>'version')::integer);
  begin perform public.save_admin_service_request(v_input||'{"equipmentId":null}'::jsonb);
    raise exception 'A request without equipment must not be sent'; exception when invalid_parameter_value then null; end;
  v_sent=public.save_admin_service_request(v_input);
  if v_sent->>'state' is distinct from 'sent' or public.save_admin_service_request(v_input)->>'jobId' is distinct from v_sent->>'jobId' then raise exception 'Send must be idempotent'; end if;
  begin perform public.save_admin_service_request(v_input||'{"total":200}'::jsonb); raise exception 'Sent money must be immutable'; exception when serialization_failure then null; end;
  if exists(select 1 from public.assignment_offers where job_id=(v_sent->>'jobId')::uuid) then
    raise exception 'Administrative dispatch must not create a technician acceptance offer'; end if;
  if not exists(select 1 from public.jobs where id=(v_sent->>'jobId')::uuid and status='confirmed'
      and professional_id=v_professional_id and automatic_assignment_at is not null and accepted_at is null and assignment_version=1) then
    raise exception 'The technician must be assigned directly without individual acceptance'; end if;
  if not exists(select 1 from public.job_schedule_reservations where job_id=(v_sent->>'jobId')::uuid
      and professional_id=v_professional_id and state='confirmed' and version=1) then
    raise exception 'Dispatch must reserve the agreed visit'; end if;
  begin perform public.save_admin_service_request(v_input||jsonb_build_object('id',gen_random_uuid(),'expectedVersion',0));
    raise exception 'Concurrent requests must not reserve the same technician and time';
  exception when invalid_parameter_value then
    if sqlerrm<>'professional_ineligible_or_unavailable' then raise; end if;
  end;
  begin
    insert into public.service_requests(customer_id,category_id,issue_type_id,address_id,equipment_id,status,replacement_of_request_id)
      select customer_id,category_id,issue_type_id,address_id,equipment_id,'draft',id from public.service_requests where id=(v_sent->>'requestId')::uuid;
    raise exception 'Direct administrative replacement must retain a reviewable contract';
  exception when invalid_parameter_value then
    if sqlerrm<>'administrative_replacement_requires_new_request' then raise; end if;
  end;
  begin
    perform public.request_professional_replacement((v_sent->>'jobId')::uuid,'Verificar bloqueo de reemplazo anterior al consentimiento',1);
    select * into v_case from private.financial_exception_cases where job_id=(v_sent->>'jobId')::uuid and kind='professional_replacement';
    perform public.resolve_financial_exception(v_case.id,v_case.version,'La solicitud personalizada debe gestionarse con una nueva solicitud administrativa.');
    raise exception 'Manual requests must not lose their contract through a pre-consent replacement';
  exception when invalid_parameter_value then
    if sqlerrm<>'administrative_replacement_requires_new_request' then raise; end if;
  end;
  select * into v_event from private.outbox_events where aggregate_id=(v_sent->>'jobId')::uuid
    and event_type='job.confirmed' and channel='email'
    and recipient_profile_id=(select profile_id from public.customer_profiles where id=v_customer_id) limit 1;
  if not found then raise exception 'Customer payment-ready email intent must exist'; end if;
  v_delivery=private.outbox_recipient(v_event);
  if v_delivery->'context'->>'audience' is distinct from 'customer'
    or v_delivery->'context'->>'eventType' is distinct from 'job.confirmed'
    or v_delivery->'context'->>'aggregateId' is distinct from v_sent->>'jobId' then
    raise exception 'Customer notification context must be valid before quote acceptance';
  end if;
  perform set_config('request.jwt.claims',v_customer::text,true);
  v_customer_view=public.get_admin_service_request_for_job((v_sent->>'jobId')::uuid);
  v_summary=v_customer_view->'summary';
  if (v_summary->>'canAccept')::boolean is distinct from true then raise exception 'Sending must immediately enable customer confirmation and payment without technician response'; end if;
  if (v_customer_view->'savedQuote'->'quote'->>'total')::numeric is distinct from 100.05
    or (v_customer_view->'savedQuote'->'quote') ?| array['platformFee','platformFeeRate','professionalAmount'] then
    raise exception 'Customer quote must show the total and hide commission';
  end if;
  begin perform private.prepare_marketplace_checkout(v_customer_id,(v_sent->>'jobId')::uuid,null,false);
    raise exception 'Checkout before customer acceptance must fail'; exception when raise_exception then
      if sqlerrm<>'accepted_quote_required' then raise; end if;
  end;
  begin perform public.accept_admin_service_request((v_sent->>'id')::uuid,(v_sent->>'version')::integer,999,(v_summary->>'scheduleVersion')::integer);
    raise exception 'Stale assignment must fail'; exception when serialization_failure then null; end;
  begin perform public.accept_admin_service_request((v_sent->>'id')::uuid,(v_sent->>'version')::integer,(v_summary->>'assignmentVersion')::integer,999);
    raise exception 'Stale schedule must fail'; exception when serialization_failure then null; end;
  v_confirmed=public.accept_admin_service_request((v_sent->>'id')::uuid,(v_sent->>'version')::integer,(v_summary->>'assignmentVersion')::integer,(v_summary->>'scheduleVersion')::integer);
  if v_confirmed->'summary'->>'acceptedAt' is null then raise exception 'Customer acceptance not recorded'; end if;
  v_checkout=private.prepare_marketplace_checkout(v_customer_id,(v_sent->>'jobId')::uuid,null,false);
  v_replayed=private.prepare_marketplace_checkout(v_customer_id,(v_sent->>'jobId')::uuid,null,false);
  if v_checkout.id is null or v_checkout.id is distinct from v_replayed.id then
    raise exception 'Repeated checkout must reuse the original checkout';
  end if;
  begin update public.jobs set status='technician_on_way' where id=(v_sent->>'jobId')::uuid;
    raise exception 'Visit before payment must fail'; exception when invalid_parameter_value then null; end;
  perform set_config('test.admin_request.checkout',v_checkout.id::text,true);
  perform set_config('test.admin_request.request',v_sent->>'requestId',true);
  select * into strict v_q from public.service_quotes where request_id=(v_sent->>'requestId')::uuid;
  perform set_config('test.admin_request.quote',v_q.id::text,true);
  -- Give the summary privacy checks a real pending row to inspect.
  insert into public.payments(job_id,request_id,customer_id,professional_id,amount,marketplace_fee,professional_amount)
    values(v_checkout.job_id,v_q.request_id,v_customer_id,v_professional_id,
      v_checkout.amount,v_checkout.marketplace_fee,v_checkout.professional_amount);
end $$;

select ok(exists(select 1 from public.marketplace_checkouts
    where id=current_setting('test.admin_request.checkout')::uuid and not live_mode
      and amount=100.05 and marketplace_fee=17.51 and professional_amount=82.54),
  'Direct assignment and customer consent produce the agreed checkout split');

set local role authenticated;
select ok(not exists(select 1 from public.marketplace_checkouts where id=current_setting('test.admin_request.checkout')::uuid),
  'Customer cannot read the internal checkout');
select ok(not exists(select 1 from public.price_options where request_id=current_setting('test.admin_request.request')::uuid),
  'Customer cannot read the internal price options');
select ok(not exists(select 1 from public.service_quotes where id=current_setting('test.admin_request.quote')::uuid),
  'Customer cannot read the internal quote');
select is(public.read_customer_payment_summaries()->'items'->0->>'request_id',current_setting('test.admin_request.request'),
  'Customer can see the payment summary for the assigned request');
select ok(not exists(select 1 from jsonb_array_elements(public.read_customer_payment_summaries()->'items') item
    where item ? 'marketplace_fee' or item ? 'professional_amount'),
  'Payment summaries do not expose commissions');
reset role;
select * from finish();
rollback;
