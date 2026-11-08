-- Every fixture, tariff revision and request-contract revision is rolled back.
-- This exercises the actual admin RPC; it creates no quotes, jobs or payments.
begin;
set local lock_timeout='3s';
set local statement_timeout='30s';
create temp table base_sync_results (n integer generated always as identity, label text);
create function pg_temp.assert_sync(p_condition boolean,p_label text) returns void language plpgsql as $$
begin
  if p_condition is distinct from true then raise exception 'Base-price regression: %',p_label; end if;
  insert into base_sync_results(label) values(p_label);
end; $$;

do $$
declare
  actor constant uuid:='a7110000-0000-4000-8000-000000000001';
  initial_quote uuid; original_contract uuid; saved_contract uuid; current_quote uuid;
  initial_policy jsonb; current_policy jsonb; next_policy jsonb; saved jsonb; read_back jsonb;
  scope jsonb:='{"mantenimiento":{"scenario":"maintenance","label":"Mantenimiento inicial, mano de obra únicamente","durationMinutes":60,"travelBufferMinutes":15,"initialLaborOnly":true,"excludesUnpricedParts":true,"allowsPredictedRepair":false,"allowCustomerEquipmentDeclaration":true}}';
  approval timestamptz:=clock_timestamp()+interval '20 days';
  quote_revision integer; contract_version integer; old_contract_id uuid; audit_count bigint;
  versions_before bigint; request_versions_before bigint; failed boolean;
begin
  -- The normal admin mutation lock also prevents this rollback-only test from
  -- racing a real administrative tariff edit while its temporary pointers exist.
  perform pg_advisory_xact_lock(537975841827451329::bigint);
  insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data)
    values(actor,'base-price-sync-fixture@example.invalid',now(),'{"app_role":"admin"}');
  insert into auth.mfa_factors(id,user_id,factor_type,status,secret,created_at,updated_at)
    values(actor,actor,'totp','verified','sql-fixture-not-an-auth-secret',now(),now());
  insert into auth.sessions(id,user_id,aal,factor_id,created_at,updated_at)
    values(actor,actor,'aal2',actor,now(),now());
  insert into public.profiles(id,auth_user_id,role,email,first_name,last_name)
    values(actor,actor,'admin','base-price-sync-fixture@example.invalid','Base','Fixture');
  insert into public.admin_profiles(id,profile_id) values(actor,actor);
  insert into private.admin_profile_permissions(admin_profile_id,permission) values(actor,'finance');
  perform set_config('request.jwt.claims',jsonb_build_object('sub',actor,'session_id',actor,'role','authenticated','aal','aal2','app_metadata',jsonb_build_object('app_role','admin'))::text,true);

  initial_policy:=jsonb_build_object('version','base-sync-initial-'||gen_random_uuid(),'source','Rollback-only regression fixture',
    'sourceDate',(now() at time zone 'America/Argentina/Buenos_Aires')::date,
    'approvedUntil',(now() at time zone 'America/Argentina/Buenos_Aires')::date+30,
    'safetyRate',0.3,'platformFeeRate',0.18,'paymentCostRate',0,'priorityMultiplier',1.25,'laborIndex',1,
    'perKm',700,'perMinute',300,'minimumTravel',10000,'difficultAccess',20000,'height',40000,
    'stairs',10000,'noParking',5000,'commercial',20000,'office',10000,'inverterRate',0.15,
    'quoteValidityMinutes',30,'laborOverrides',jsonb_build_object('maintenance',140000));
  select coalesce(max(revision),0)+1 into quote_revision from private.quote_policy_versions;
  insert into private.quote_policy_versions(revision,policy,created_by,reason)
    values(quote_revision,initial_policy,actor,'Rollback-only base-price regression setup') returning id into initial_quote;
  update private.quote_policy_current set policy_id=initial_quote where singleton;
  insert into private.customer_request_policy_versions(quote_policy_id,scopes,approved_until,approved_by,reason)
    values(initial_quote,scope,approval,actor,'Rollback-only customer scope approval setup') returning id into original_contract;
  update private.customer_request_policy_current set policy_id=original_contract,enabled=true,version=version+1 where singleton
    returning version into contract_version;

  next_policy:=initial_policy||jsonb_build_object('version','base-sync-edit-'||gen_random_uuid(),'laborOverrides',
    '{"maintenance":140001,"no_enfria":200000,"pierde_agua":100000,"hace_ruido":100000,"instalacion":240000,"no_enciende":100000,"no_funciona_calor":100000,"mantenimiento":160000}'::jsonb);
  saved:=public.update_quote_policy_v2(next_policy,quote_revision,'Rollback-only verification of a one peso base edit');
  current_quote:=(saved->>'id')::uuid;
  quote_revision:=(saved->>'revision')::integer;
  read_back:=public.get_quote_policy_record();
  perform pg_temp.assert_sync(read_back->'policy'->'laborOverrides'->>'maintenance'='140001','admin RPC persists the changed base and fresh policy reads return it');
  perform pg_temp.assert_sync(read_back->'policy'->'laborOverrides'=next_policy->'laborOverrides','admin RPC persists all seven reason-specific bases');
  perform pg_temp.assert_sync((read_back->>'id')::uuid=current_quote,'fresh reads identify the newly saved tariff');
  select policy_id into saved_contract from private.customer_request_policy_current where singleton;
  perform pg_temp.assert_sync(saved_contract<>original_contract,'base edit creates a new immutable customer contract');
  perform pg_temp.assert_sync((select quote_policy_id=current_quote from private.customer_request_policy_versions where id=saved_contract),'customer contract references the current tariff after a base edit');
  perform pg_temp.assert_sync((select scopes=scope and approved_until=approval and approved_by=actor from private.customer_request_policy_versions where id=saved_contract),'scope, expiry and original scope approver are preserved');
  perform pg_temp.assert_sync((select enabled and version=contract_version+1 from private.customer_request_policy_current where singleton),'enabled status remains active and customer contract version advances once');
  perform pg_temp.assert_sync((select policy=initial_policy from private.quote_policy_versions where id=initial_quote),'the historical tariff snapshot remains unchanged');
  perform pg_temp.assert_sync((select quote_policy_id=initial_quote and scopes=scope and approved_until=approval from private.customer_request_policy_versions where id=original_contract),'the historical customer contract remains unchanged');
  perform pg_temp.assert_sync((select count(*)=1 from public.admin_audit_logs where actor_profile_id=actor and entity_id=saved_contract and action='customer_request.policy.base_prices_updated'),'carry-forward has one attributable administrative audit record');
  perform pg_temp.assert_sync((select policy-'version'-'laborOverrides'=initial_policy-'version'-'laborOverrides' from private.quote_policy_versions where id=current_quote),'a base edit preserves every non-base pricing parameter');

  -- Republishing identical prices with a new version still must not break a
  -- previously eligible contract; no scope or money is newly approved here.
  current_policy:=next_policy;
  next_policy:=current_policy||jsonb_build_object('version','base-sync-same-prices-'||gen_random_uuid());
  saved:=public.update_quote_policy_v2(next_policy,quote_revision,'Rollback-only republication with identical tariff prices');
  current_quote:=(saved->>'id')::uuid; quote_revision:=(saved->>'revision')::integer;
  perform pg_temp.assert_sync((select p.quote_policy_id=current_quote from private.customer_request_policy_current c join private.customer_request_policy_versions p on p.id=c.policy_id where c.singleton),'a version-only republication keeps an eligible unchanged contract aligned');

  select policy_id into old_contract_id from private.customer_request_policy_current where singleton;
  next_policy:=next_policy||jsonb_build_object('version','base-sync-advanced-'||gen_random_uuid(),'perKm',701);
  saved:=public.update_quote_policy_v2(next_policy,quote_revision,'Rollback-only advanced pricing change requires separate scope approval');
  current_quote:=(saved->>'id')::uuid; quote_revision:=(saved->>'revision')::integer;
  perform pg_temp.assert_sync((select policy_id=old_contract_id from private.customer_request_policy_current where singleton),'changes to non-base financial parameters do not silently reapprove a contract');

  -- Give each next case a separately approved scope snapshot. No immutable
  -- historical record is rewritten even inside this rollback-only fixture.
  insert into private.customer_request_policy_versions(quote_policy_id,scopes,approved_until,approved_by,reason)
    values(current_quote,scope,approval,actor,'Rollback-only disabled contract fixture') returning id into old_contract_id;
  update private.customer_request_policy_current set policy_id=old_contract_id,enabled=false,version=version+1 where singleton;
  next_policy:=next_policy||jsonb_build_object('version','base-sync-disabled-'||gen_random_uuid(),'laborOverrides',jsonb_build_object('maintenance',140002));
  saved:=public.update_quote_policy_v2(next_policy,quote_revision,'Rollback-only base edit while automatic requests are disabled');
  current_quote:=(saved->>'id')::uuid; quote_revision:=(saved->>'revision')::integer;
  perform pg_temp.assert_sync((select policy_id=old_contract_id and not enabled from private.customer_request_policy_current where singleton),'a base edit never re-enables a disabled customer contract');

  insert into private.customer_request_policy_versions(quote_policy_id,scopes,approved_until,approved_by,reason)
    values(current_quote,scope,clock_timestamp()-interval '1 second',actor,'Rollback-only expired customer contract fixture') returning id into old_contract_id;
  update private.customer_request_policy_current set policy_id=old_contract_id,enabled=true,version=version+1 where singleton;
  next_policy:=next_policy||jsonb_build_object('version','base-sync-expired-'||gen_random_uuid(),'laborOverrides',jsonb_build_object('maintenance',140003));
  saved:=public.update_quote_policy_v2(next_policy,quote_revision,'Rollback-only base edit with expired automatic scope approval');
  current_quote:=(saved->>'id')::uuid; quote_revision:=(saved->>'revision')::integer;
  perform pg_temp.assert_sync((select policy_id=old_contract_id from private.customer_request_policy_current where singleton),'a base edit does not renew an expired customer contract');

  insert into private.customer_request_policy_versions(quote_policy_id,scopes,approved_until,approved_by,reason)
    values(initial_quote,scope,approval,actor,'Rollback-only already stale customer contract fixture') returning id into old_contract_id;
  update private.customer_request_policy_current set policy_id=old_contract_id,enabled=true,version=version+1 where singleton;
  next_policy:=next_policy||jsonb_build_object('version','base-sync-stale-'||gen_random_uuid(),'laborOverrides',jsonb_build_object('maintenance',140004));
  saved:=public.update_quote_policy_v2(next_policy,quote_revision,'Rollback-only base edit with already mismatched automatic scope');
  current_quote:=(saved->>'id')::uuid; quote_revision:=(saved->>'revision')::integer;
  perform pg_temp.assert_sync((select policy_id=old_contract_id from private.customer_request_policy_current where singleton),'a base edit does not silently heal a previously stale contract');

  select count(*) into versions_before from private.quote_policy_versions;
  select count(*) into request_versions_before from private.customer_request_policy_versions;
  failed:=false;
  begin
    perform public.update_quote_policy_v2(next_policy||jsonb_build_object('version','base-sync-conflict-'||gen_random_uuid()),quote_revision-1,'Rollback-only stale editor revision rejection');
  exception when serialization_failure then failed:=true; end;
  perform pg_temp.assert_sync(failed,'an obsolete admin revision is rejected');
  perform pg_temp.assert_sync((select count(*)=versions_before from private.quote_policy_versions) and (select count(*)=request_versions_before from private.customer_request_policy_versions),'revision conflicts leave both histories unchanged');

  failed:=false;
  begin
    perform public.update_quote_policy_v2(next_policy||jsonb_build_object('version','base-sync-invalid-'||gen_random_uuid(),'laborOverrides',jsonb_build_object('maintenance',0)),quote_revision,'Rollback-only invalid zero base rejection');
  exception when invalid_parameter_value then failed:=true; end;
  perform pg_temp.assert_sync(failed,'invalid zero bases remain rejected by the original numeric guard');
  perform pg_temp.assert_sync((select policy_id=current_quote from private.quote_policy_current where singleton),'invalid amounts leave the current tariff unchanged');

  delete from private.admin_profile_permissions where admin_profile_id=actor;
  failed:=false;
  begin
    perform public.update_quote_policy_v2(next_policy||jsonb_build_object('version','base-sync-denied-'||gen_random_uuid()),quote_revision,'Rollback-only missing finance permission rejection');
  exception when insufficient_privilege then failed:=true; end;
  perform pg_temp.assert_sync(failed,'removing finance permission still rejects the actual mutation RPC');
  perform pg_temp.assert_sync(not has_function_privilege('anon','public.update_quote_policy_v2(jsonb,integer,text)','execute'),'anonymous callers retain no access to the pricing mutation');
end; $$;

-- A single TAP result also remains readable through the CLI query transport.
select '1..'||count(*)||E'\n'||string_agg('ok '||n||' - '||label,E'\n' order by n) as tap from base_sync_results;
rollback;
