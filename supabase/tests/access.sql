-- Checks who can reach Racha's data. Run against a database that has the migration:
--   psql -v ON_ERROR_STOP=1 -f supabase/tests/access.sql <database>
-- Everything happens in one transaction that is rolled back.
begin;

insert into auth.users (id) values
  ('00000000-0000-0000-0000-00000000000a'), -- member
  ('00000000-0000-0000-0000-00000000000b'), -- another member
  ('00000000-0000-0000-0000-00000000000c'); -- logged in, but not a member
insert into racha.members values
  ('00000000-0000-0000-0000-00000000000a'),
  ('00000000-0000-0000-0000-00000000000b');

create function pg_temp.refused(statement text) returns void language plpgsql as $$
begin
  execute statement;
  raise exception 'NOT REFUSED: %', statement;
exception when insufficient_privilege then null;
end $$;

create function pg_temp.act_as(who text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', who, 'role', 'authenticated')::text, true)
$$;

-- A member can save, read and update their own progress, and file a report.
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
insert into racha.progress (user_id, data) values ('00000000-0000-0000-0000-00000000000a', '{"version": 2}');
update racha.progress set data = '{"version": 2, "days": {}}';
do $$ begin assert (select data ? 'days' from racha.progress), 'a member cannot read or update their own progress'; end $$;
insert into racha.reports (id, user_id, item, exercise) values (gen_random_uuid(), '00000000-0000-0000-0000-00000000000a', 'w:hola', '{}');
select pg_temp.refused($$insert into racha.members values ('00000000-0000-0000-0000-00000000000c')$$);
select pg_temp.refused('select * from racha.members');
select pg_temp.refused('delete from racha.progress');

-- Another member sees none of it, and cannot write in the first one's name.
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b');
do $$ begin assert (select count(*) from racha.progress) = 0, 'a member can read the progress of another'; end $$;
update racha.progress set data = '{}';
select pg_temp.refused($$insert into racha.progress (user_id, data) values ('00000000-0000-0000-0000-00000000000a', '{}')$$);
select pg_temp.refused($$insert into racha.reports (id, user_id, item, exercise) values (gen_random_uuid(), '00000000-0000-0000-0000-00000000000a', 'w:hola', '{}')$$);

-- Someone who uses the other app can do nothing here, not even in their own name.
select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');
do $$ begin assert (select count(*) from racha.progress) = 0, 'a non-member can read progress'; end $$;
select pg_temp.refused($$insert into racha.progress (user_id, data) values ('00000000-0000-0000-0000-00000000000c', '{}')$$);
select pg_temp.refused($$insert into racha.reports (id, user_id, item, exercise) values (gen_random_uuid(), '00000000-0000-0000-0000-00000000000c', 'w:hola', '{}')$$);

-- Signed out: no way in.
set local role anon;
select set_config('request.jwt.claims', '', true);
select pg_temp.refused('select * from racha.progress');
select pg_temp.refused('select * from racha.reports');
select pg_temp.refused('select racha.is_member()');

reset role;
do $$ begin
  assert (select data ? 'days' from racha.progress where user_id = '00000000-0000-0000-0000-00000000000a'), 'someone else changed the progress';
end $$;

rollback;
\echo 'Access rules hold.'
