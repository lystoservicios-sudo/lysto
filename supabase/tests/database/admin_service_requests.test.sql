-- Run against the disposable database with no authenticated session.
begin;
select plan(6);
select ok(to_regprocedure('public.save_admin_service_request(jsonb)') is not null,
  'Administrative request command exists');
select ok((select relrowsecurity from pg_class where oid='private.admin_service_requests'::regclass),
  'Administrative drafts have RLS');
select ok(not has_table_privilege('authenticated','private.admin_service_requests','SELECT'),
  'Draft financial snapshots cannot be read directly');
select ok(not has_function_privilege('anon','public.save_admin_service_request(jsonb)','EXECUTE'),
  'Anonymous users cannot create administrative requests');
set local role authenticated;
select throws_ok($$select public.save_admin_service_request('{}'::jsonb)$$,
  '42501',null,'Creation without a live authorized session fails');
select throws_ok($$select public.accept_admin_service_request('00000000-0000-4000-8000-000000000001',1,1,1)$$,
  '42501',null,'Acceptance without the owning customer fails');
reset role;
select * from finish();
rollback;
