#!/bin/sh
# What PostgreSQL does with the same questions. Needs an empty PostgreSQL 16 database: PSQL="psql -d lld" sh ranges_postgres.sh
PSQL="${PSQL:-psql -d lld}"
$PSQL -qtA 2>&1 <<'SQL'
select version();
create extension btree_gist;
create table stays(hall_id int, days daterange, exclude using gist (hall_id with =, days with &&));
insert into stays values(9, '[2026-12-05,2026-12-07]');
\echo 6 to 8 December, while 5 to 7 is booked:
insert into stays values(9, '[2026-12-06,2026-12-08]');
\echo 8 to 9 December:
insert into stays values(9, '[2026-12-08,2026-12-09]');
create table bookings(hall_id int, booked_for date, family_id int, status text default 'active');
create unique index one_family_per_date on bookings(hall_id, booked_for) where status = 'active';
insert into bookings values(9,'2026-12-05',1,'cancelled'),(9,'2026-12-05',2,'cancelled'),(9,'2026-12-05',3,'active');
\echo two cancelled and one active are saved. A second active one:
insert into bookings values(9,'2026-12-05',4,'active');
SQL
