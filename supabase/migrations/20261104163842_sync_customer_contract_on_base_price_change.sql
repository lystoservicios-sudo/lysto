-- Keep new customer budgets on the tariff saved by the base-price editor.
-- Carry forward the existing scope decision only when its non-base financial
-- terms, approval window and enabled state remain unchanged. Historical quotes
-- and contracts retain their original immutable snapshots.
create or replace function private.update_quote_policy_v2(p_policy jsonb,p_expected_revision integer,p_reason text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid; current_revision integer; new_id uuid; field text; amount numeric;
  previous_id uuid; previous_policy jsonb; new_contract_id uuid;
  request_current private.customer_request_policy_current%rowtype;
  request_policy private.customer_request_policy_versions%rowtype;
begin
  actor=private.lock_admin_mutation('finance');
  -- Match configure/prepare customer-request lock order: customer contract first,
  -- then the quote tariff. Both pointers change atomically inside this RPC.
  select * into request_current from private.customer_request_policy_current where singleton for update;
  perform 1 from private.quote_policy_current where singleton for update;
  select coalesce(v.revision,0),v.id,v.policy into current_revision,previous_id,previous_policy
    from private.quote_policy_current c left join private.quote_policy_versions v on v.id=c.policy_id where c.singleton;
  if p_expected_revision is distinct from current_revision then raise exception using errcode='40001',message='Policy version changed'; end if;
  if jsonb_typeof(p_policy) is distinct from 'object' or length(trim(coalesce(p_reason,''))) not between 15 and 2000
    or length(trim(coalesce(p_policy->>'version',''))) not between 1 and 100 or length(trim(coalesce(p_policy->>'source',''))) not between 1 and 300
    or not p_policy ?& array['approvedUntil','sourceDate','safetyRate','platformFeeRate','paymentCostRate','priorityMultiplier','laborIndex','perKm','perMinute','minimumTravel','difficultAccess','height','stairs','noParking','commercial','office','inverterRate','quoteValidityMinutes','laborOverrides']
    then raise exception using errcode='22023',message='Policy and decision required'; end if;
  if jsonb_typeof(p_policy->'version') is distinct from 'string' or jsonb_typeof(p_policy->'source') is distinct from 'string' or jsonb_typeof(p_policy->'sourceDate') is distinct from 'string' or jsonb_typeof(p_policy->'approvedUntil') not in ('string','null') then raise exception using errcode='22023',message='Policy source and dates must have the expected types'; end if;
  if exists(select 1 from jsonb_object_keys(p_policy) k where k<>all(array['version','source','sourceDate','approvedUntil','safetyRate','platformFeeRate','paymentCostRate','priorityMultiplier','laborIndex','perKm','perMinute','minimumTravel','difficultAccess','height','stairs','noParking','commercial','office','inverterRate','quoteValidityMinutes','laborOverrides'])) then raise exception using errcode='22023',message='Unknown policy field'; end if;
  if coalesce(p_policy->>'sourceDate','') !~ '^\d{4}-\d{2}-\d{2}$'
    or (p_policy->'approvedUntil'<>'null'::jsonb and coalesce(p_policy->>'approvedUntil','') !~ '^\d{4}-\d{2}-\d{2}$')
    or (p_policy->>'sourceDate')::date > (now() at time zone 'America/Argentina/Buenos_Aires')::date
    or (p_policy->>'approvedUntil')::date < (now() at time zone 'America/Argentina/Buenos_Aires')::date
    or (p_policy->>'approvedUntil')::date < (p_policy->>'sourceDate')::date then raise exception using errcode='22023',message='Invalid policy dates'; end if;
  foreach field in array array['safetyRate','platformFeeRate','paymentCostRate','priorityMultiplier','laborIndex','perKm','perMinute','minimumTravel','difficultAccess','height','stairs','noParking','commercial','office','inverterRate','quoteValidityMinutes'] loop
    if jsonb_typeof(p_policy->field) is distinct from 'number' then raise exception using errcode='22023',message='Numeric policy fields required'; end if;
    amount=(p_policy->>field)::numeric;
    if amount<0 or amount>100000000 then raise exception using errcode='22023',message='Invalid policy amount'; end if;
    if field=any(array['perKm','perMinute','minimumTravel','difficultAccess','height','stairs','noParking','commercial','office']) and amount<>round(amount,2) then raise exception using errcode='22023',message='Currency cents required'; end if;
  end loop;
  if (p_policy->>'safetyRate')::numeric<>0.30 or (p_policy->>'platformFeeRate')::numeric>0.5 or (p_policy->>'paymentCostRate')::numeric>0.5
    or (p_policy->>'priorityMultiplier')::numeric not between 1.01 and 2 or (p_policy->>'laborIndex')::numeric not between 1 and 10
    or (p_policy->>'inverterRate')::numeric>1 or (p_policy->>'quoteValidityMinutes')::numeric not between 5 and 1440
    or (p_policy->>'quoteValidityMinutes')::numeric<>trunc((p_policy->>'quoteValidityMinutes')::numeric)
    or jsonb_typeof(p_policy->'laborOverrides') is distinct from 'object' then raise exception using errcode='22023',message='Invalid policy bounds'; end if;
  if exists(select 1 from jsonb_each(p_policy->'laborOverrides') item where jsonb_typeof(item.value)<>'number') then raise exception using errcode='22023',message='Numeric labor overrides required'; end if;
  for field,amount in select key,value::numeric from jsonb_each_text(p_policy->'laborOverrides') loop
    if field<>all(array['maintenance','deep_maintenance','leak','board','capacitor','reversing_valve','uninstall','installation_2250','installation_4500','installation_6000','installation_8000','installation_9000','installation_18000'])
      or amount<=0 or amount>100000000 or amount<>round(amount,2) then raise exception using errcode='22023',message='Invalid labor override'; end if;
  end loop;
  insert into private.quote_policy_versions(revision,policy,created_by,reason) values(current_revision+1,p_policy,actor,trim(p_reason)) returning id into new_id;
  update private.quote_policy_current set policy_id=new_id where singleton;
  -- Only inherit an already approved initial-service scope when the finance
  -- editor changed labor bases (or republished identical pricing). Other policy
  -- changes still require the existing operations + finance contract approval.
  if previous_id is not null
    and (p_policy - array['version','laborOverrides']) = (previous_policy - array['version','laborOverrides'])
    and p_policy->>'approvedUntil' is not null
    and request_current.enabled and request_current.policy_id is not null then
    select * into request_policy from private.customer_request_policy_versions where id=request_current.policy_id;
    if request_policy.quote_policy_id=previous_id
      and request_policy.approved_until>clock_timestamp()
      and request_policy.approved_until<=(((p_policy->>'approvedUntil')::date+time '23:59:59') at time zone 'America/Argentina/Buenos_Aires') then
      insert into private.customer_request_policy_versions(quote_policy_id,scopes,approved_until,approved_by,reason)
        values(new_id,request_policy.scopes,request_policy.approved_until,request_policy.approved_by,trim(p_reason))
        returning id into new_contract_id;
      update private.customer_request_policy_current set policy_id=new_contract_id,version=version+1 where singleton;
      insert into public.admin_audit_logs(actor_profile_id,action,entity_type,entity_id,metadata)
        values(actor,'customer_request.policy.base_prices_updated','customer_request_policy',new_contract_id,
          jsonb_build_object('previousPolicyId',request_policy.id,'previousQuotePolicyId',previous_id,
            'quotePolicyId',new_id,'version',request_current.version+1,'reason',trim(p_reason),
            'scopeApprovalPreserved',true,'approvedUntil',request_policy.approved_until));
    end if;
  end if;
  insert into public.admin_audit_logs(actor_profile_id,action,entity_type,entity_id,metadata)
    values(actor,case when p_policy->>'approvedUntil' is null then 'pricing.policy.withdrawn' else 'pricing.policy.approved' end,'quote_policy',new_id,jsonb_build_object('revision',current_revision+1,'reason',trim(p_reason),'source',p_policy->>'source','approvedUntil',p_policy->>'approvedUntil'));
  return jsonb_build_object('id',new_id,'revision',current_revision+1,'policy',p_policy);
end; $$;
