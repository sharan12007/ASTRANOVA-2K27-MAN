-- Removes ALL stress-test data (TEST database only). Railway → test project → Postgres → Data → Query.
-- Test people use @astra.test emails; test teams are named STRESS-...
begin;
delete from hackathon_submissions where team_id in (select id from teams where name like 'STRESS-%');
delete from gate_checkins where team_id in (select id from teams where name like 'STRESS-%');
delete from registrations where captain_email like '%@astra.test';
delete from orders where team_id in (select id from teams where name like 'STRESS-%') or email like '%@astra.test';
delete from teams where name like 'STRESS-%';
delete from participants where email like '%@astra.test';
delete from audit_log where actor = 'stress-admin@astra.test';
commit;
-- Then on the test admin page: Hackathon → Submissions → TIMER.
-- Google Sheet: delete the Submissions rows whose Team name starts with STRESS- (sort by Team name).
