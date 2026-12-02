-- Trusted Session-pooler job only; no JWT or API key.
-- Before the reviewed migration is applied, safely skip (never apply it here).
select to_regprocedure('private.ai_cleanup()') is not null as installed \gset
\if :installed
select exists(select 1 from pg_extension where extname='pg_cron') as has_cron \gset
\if :has_cron
\echo 'Retention delegated to pg_cron; check cron.job_run_details daily.'
\else
begin;
set local role shtab_ai_maintenance;
set local statement_timeout = '120s';
select private.ai_cleanup() as service_rows_removed;
commit;
\endif
\else
\echo 'Retention migration not applied; skipped.'
\endif
