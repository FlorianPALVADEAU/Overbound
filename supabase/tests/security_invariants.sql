-- Invariants de sécurité de la base. Lecture seule.
--
-- Usage : exécuter dans l'éditeur SQL Supabase (dev puis production) après chaque migration.
-- Résultat attendu : zéro ligne. Chaque ligne renvoyée est une régression à corriger avant
-- déploiement. Référence : ADR-0008, migration 20261210100000_security_lockdown_pentest.sql.

with
-- Fonctions que les politiques RLS appellent : le rôle qui lit doit pouvoir les exécuter.
policy_functions(name) as (values ('is_group_member')),

violations as (
  -- 1. Une fonction du schéma public exécutable par anon ou authenticated (hors fonctions de RLS).
  select 'function executable by client' as rule,
         p.oid::regprocedure::text as object,
         string_agg(r.rolname, ',') as detail
  from pg_proc p
  cross join (values ('anon'), ('authenticated')) as r(rolname)
  where p.pronamespace = 'public'::regnamespace
    and p.proname not in (select name from policy_functions)
    and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
    and has_function_privilege(r.rolname, p.oid, 'execute')
  group by p.oid

  union all
  -- 2. Une fonction SECURITY DEFINER sans search_path fixé.
  select 'security definer without search_path', p.oid::regprocedure::text, null
  from pg_proc p
  where p.pronamespace = 'public'::regnamespace
    and p.prosecdef
    and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')

  union all
  -- 3. Une table sans RLS.
  select 'table without RLS', c.oid::regclass::text, null
  from pg_class c
  where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p') and not c.relrowsecurity

  union all
  -- 4. Une vue exécutée avec les droits de son propriétaire.
  select 'view without security_invoker', c.oid::regclass::text, null
  from pg_class c
  where c.relnamespace = 'public'::regnamespace and c.relkind = 'v'
    and not coalesce(c.reloptions @> array['security_invoker=true'] or c.reloptions @> array['security_invoker=on'], false)

  union all
  -- 5. Une vue lisible par anon.
  select 'view readable by anon', c.oid::regclass::text, null
  from pg_class c
  where c.relnamespace = 'public'::regnamespace and c.relkind in ('v', 'm')
    and has_table_privilege('anon', c.oid, 'select')

  union all
  -- 6. Une écriture, un TRUNCATE ou un TRIGGER accordé à anon.
  select 'write privilege for anon', c.oid::regclass::text, priv
  from pg_class c
  cross join unnest(array['insert', 'update', 'delete', 'truncate', 'trigger']) priv
  where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p')
    and has_table_privilege('anon', c.oid, priv)

  union all
  -- 7. Un TRUNCATE accordé à authenticated (il ignore RLS).
  select 'truncate for authenticated', c.oid::regclass::text, null
  from pg_class c
  where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p')
    and has_table_privilege('authenticated', c.oid, 'truncate')

  union all
  -- 8. profiles.role modifiable par un client sans le trigger de garde.
  select 'profiles.role writable without guard', 'public.profiles', null
  where has_column_privilege('authenticated', 'public.profiles', 'role', 'update')
     or not exists (
       select 1 from pg_trigger
       where tgrelid = 'public.profiles'::regclass and tgname = 'guard_profile_role' and tgenabled <> 'D'
     )

  union all
  -- 9. Une politique d'écriture qui ne vérifie que « être connecté », ou qui laisse tout passer.
  select 'permissive write policy', schemaname || '.' || tablename, policyname
  from pg_policies
  where schemaname in ('public', 'storage')
    and cmd in ('INSERT', 'UPDATE', 'DELETE', 'ALL')
    and (
      coalesce(qual, '') ~* '^\(?true\)?$'
      or coalesce(with_check, '') ~* '^\(?true\)?$'
      or coalesce(qual, '') ~* $re$auth\.role\(\) = 'authenticated'$re$
      or coalesce(with_check, '') ~* $re$auth\.role\(\) = 'authenticated'$re$
    )
    and not (roles @> array['service_role'::name] or roles @> array['supabase_admin'::name])

  union all
  -- 10. Une table sensible lisible par tout le monde.
  select 'sensitive table readable by everyone', schemaname || '.' || tablename, policyname
  from pg_policies
  where schemaname = 'public'
    and cmd in ('SELECT', 'ALL')
    and coalesce(qual, '') ~* '^\(?true\)?$'
    and tablename in (
      'profiles', 'registrations', 'orders', 'promotional_codes', 'promotional_code_usage',
      'promotional_code_events', 'list_subscriptions', 'notification_preferences', 'email_logs',
      'ambassadors', 'volunteer_applications', 'admin_request_logs', 'cookie_consent_logs'
    )
    and not (roles @> array['service_role'::name] or roles @> array['supabase_admin'::name])

  union all
  -- 11. Une politique SELECT sur un bucket public : elle ne sert qu'à lister ses fichiers.
  select 'public bucket listable', p.policyname, b.id
  from pg_policies p
  join storage.buckets b on b.public
  where p.schemaname = 'storage' and p.tablename = 'objects' and p.cmd in ('SELECT', 'ALL')
    and p.qual like '%' || quote_literal(b.id) || '%'

  union all
  -- 12. Le bucket des documents d'inscription rendu public.
  select 'private bucket made public', id, null
  from storage.buckets
  where id = 'registration-documents' and public

  union all
  -- 13. Une politique storage qui ne filtre que sur le bucket pour les documents d'inscription.
  select 'registration documents not scoped to owner', policyname, cmd
  from pg_policies
  where schemaname = 'storage' and tablename = 'objects'
    and coalesce(qual, '') || coalesce(with_check, '') like '%registration-documents%'
    and coalesce(qual, '') || coalesce(with_check, '') not like '%auth.uid()%'
)
select * from violations order by rule, object;
