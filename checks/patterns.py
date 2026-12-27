"""What the pattern pages claim, measured. Same settings and rules as run.py.

    python3 patterns.py         # all written patterns
    python3 patterns.py p06     # only this one
"""
import sys, time
import pymysql
from pymysql.err import MySQLError
from run import sql, one, conn, together, tally, wipe
from topics import error

def p06():
    TABLE = "create table bookings(id bigint auto_increment primary key, hall_id bigint not null, booked_for date not null, family_id bigint not null, active tinyint default 1{})"
    def check_first(k, c, i):
        c.execute("select count(*) from bookings where hall_id=9 and booked_for='2026-12-05'")
        if c.fetchone()[0]: return 'taken'
        c.execute("insert into bookings(hall_id,booked_for,family_id) values(9,'2026-12-05',%s)", (i,)); return 'booked'
    def check_first_tx(k, c, i): r = check_first(k, c, i); k.commit(); return r
    def insert(k, c, i):
        try: c.execute("insert into bookings(hall_id,booked_for,family_id) values(9,'2026-12-05',%s)", (i,)); return 'booked'
        except pymysql.err.IntegrityError as e: return f'taken {e.args[0]}'
    RULE = ', unique key one_family_per_date (hall_id, booked_for, active)'
    for name, rule, w, auto in (('check, then insert', '', check_first, True), ('the same in a transaction', '', check_first_tx, False), ('the unique rule', RULE, insert, True)):
        r = []
        for _ in range(20): sql(TABLE.format(rule)); together(50, w, auto); r.append(one('select count(*) from bookings')); sql('drop table bookings')
        print(f'  50 families, one hall, one date, {name}: bookings', min(r), "to", max(r), "in 20 runs:", r)
    # which rule was broken, and adding the rule to a table that already has doubles
    sql(TABLE.format(RULE + ', request_id varchar(20), unique key one_try (request_id)')); sql("insert into bookings(hall_id,booked_for,family_id,request_id) values(9,'2026-12-05',1,'r1')")
    print('  the date again:', error("insert into bookings(hall_id,booked_for,family_id,request_id) values(9,'2026-12-05',2,'r2')")[1], '| the same request again:', error("insert into bookings(hall_id,booked_for,family_id,request_id) values(9,'2026-12-06',1,'r1')")[1]); sql('drop table bookings')
    sql(TABLE.format('')); sql("insert into bookings(hall_id,booked_for,family_id) values(9,'2026-12-05',1),(9,'2026-12-05',2)"); print('  adding the rule when doubles exist:', error('alter table bookings add unique key one_family_per_date (hall_id,booked_for,active)')); sql('drop table bookings')
    # cancelled
    sql(TABLE.format(RULE)); b = "insert into bookings(hall_id,booked_for,family_id) values(9,'2026-12-05',%s)"
    sql(b, (1,)); print('  booked, then active set to NULL, next family:', sql('update bookings set active=null') and error(b, (2,)), '| a third while the second is active:', error(b, (3,))[0], '| rows kept', one('select count(*) from bookings')); sql('drop table bookings')
    # three days, all or none
    sql(TABLE.format(RULE)); sql(b.replace('12-05', '12-07'), (1,)); q = "insert into bookings(hall_id,booked_for,family_id) values(9,'2026-12-05',2),(9,'2026-12-06',2),(9,'2026-12-07',2)"
    print('  three days in one insert, the third is taken:', error(q)[0], '| rows for that family', one('select count(*) from bookings where family_id=2'))
    # two families, overlapping days, in opposite order
    def days(order):
        def go(k, c, i):
            d = ('05', '06', '07') if order or i % 2 else ('07', '06', '05')
            try:
                for x in d: c.execute(f"insert into bookings(hall_id,booked_for,family_id) values(9,'2026-12-{x}',%s)", (i,)); time.sleep(.005)
                k.commit(); return 'got all three'
            except MySQLError as e: k.rollback(); return {1062: 'taken', 1213: 'deadlock'}.get(e.args[0], e.args[0])
        return go
    for name, order in (('in opposite order', False), ('both sorted', True)):
        res = []; left = []
        for _ in range(100): sql('delete from bookings'); res += together(2, days(order), False); left.append(one('select count(*) from bookings'))
        print(f'  two families want the same three days, {name}, 100 times:', tally(res), '| rows left each time', sorted(set(left)))
    # a range in two columns
    sql('create table ranges(id int auto_increment primary key, hall_id int, from_day date, to_day date, unique(hall_id,from_day,to_day))'); sql("insert into ranges values(null,9,'2026-12-05','2026-12-07')"); print('  5 to 7 December is booked, stored as from and to. 6 to 8 December:', error("insert into ranges values(null,9,'2026-12-06','2026-12-08')"))
    # locking the hall instead
    sql('create table halls(id int primary key)'); sql('insert into halls values(9)'); sql('drop table bookings'); sql(TABLE.format(RULE))
    def lock(k, c, i): c.execute('select id from halls where id=9 for update'); time.sleep(.02); c.execute("insert into bookings(hall_id,booked_for,family_id) values(9,date('2026-01-01')+interval %s day,%s)", (i, i)); k.commit(); return 'ok'
    def rule(k, c, i): c.execute("insert into bookings(hall_id,booked_for,family_id) values(9,date('2027-01-01')+interval %s day,%s)", (i, i)); time.sleep(.02); k.commit(); return 'ok'
    for name, w in (('locking the hall row', lock), ('the unique rule', rule)): t = time.time(); r = together(50, w, False); print(f'  50 families, 50 different dates, 20 ms of work each, {name}: {time.time()-t:.2f} s', tally(r))
    # the loser waits for the winner
    import threading
    k = conn(False); k.cursor().execute("insert into bookings(hall_id,booked_for,family_id) values(9,'2028-01-01',1)")
    def late(): t = time.time(); e = error("insert into bookings(hall_id,booked_for,family_id) values(9,'2028-01-01',2)"); print(f'  the winner keeps the transaction open for 2 s: the loser waits {time.time()-t:.1f} s, then', e if e == 'accepted' else e[0])
    th = threading.Thread(target=late); th.start(); time.sleep(2); k.commit(); th.join()

def p06_why():
    """Why it works, and why the other ideas don't."""
    import threading
    T = "create table bookings(id bigint auto_increment primary key, hall_id bigint not null, booked_for date not null, family_id bigint not null, active tinyint default 1{})"
    U, B = ', unique key one_family_per_date (hall_id, booked_for, active)', "insert into bookings(hall_id,booked_for,family_id) values(9,'2026-12-05',%s)"
    LOOK = "select count(*) from bookings where hall_id=9 and booked_for='2026-12-05'"
    def look(level, how=''):
        def go(k, c, i):
            try:
                k.rollback(); c.execute(f'set session transaction isolation level {level}'); k.begin(); c.execute(LOOK + how); n = c.fetchone()[0]; time.sleep(.01)
                if n: k.rollback(); return 'taken'
                c.execute(B, (i,)); k.commit(); return 'booked'
            except MySQLError as e: k.rollback(); return {1213: 'deadlock', 1205: 'waited too long'}.get(e.args[0], e.args[0])
        return go
    for name, w in (('READ COMMITTED', look('read committed')), ('REPEATABLE READ', look('repeatable read')), ('SERIALIZABLE', look('serializable')), ('REPEATABLE READ and FOR UPDATE', look('repeatable read', ' for update')), ('READ COMMITTED and FOR UPDATE', look('read committed', ' for update'))):
        rows, res = [], []
        for _ in range(10): sql(T.format(', key (hall_id, booked_for)')); res += together(50, w, False); rows.append(one('select count(*) from bookings')); sql('drop table bookings')
        print(f'  look, then insert, {name}, no rule, 50 families, 10 runs: bookings', rows, tally(res))
    def own(q, a=None):
        k = conn(); c = k.cursor()
        try: c.execute(q, a); return 'accepted' if not c.description else c.fetchall()
        except MySQLError as e: return e.args[0]
        finally: k.close()
    for end in ('commit', 'rollback'):
        sql(T.format(U)); k = conn(False); k.cursor().execute(B, (1,)); out = []
        th = threading.Thread(target=lambda: out.append(own(B, (2,)))); th.start(); time.sleep(.5)
        lock = own("select lock_mode,lock_status,lock_data from performance_schema.data_locks where index_name='one_family_per_date'")
        getattr(k, end)(); th.join(); print(f'  the second insert waits, and the first does a {end}: the second gets', out[0], '| locks on the index entry (1142 = not allowed to look):', lock); sql('drop table bookings')
    sql(T.format(U)); sql(B, (1,)); [error(B, (i,)) for i in range(2, 51)]; sql(B.replace('12-05', '12-06'), (99,)); print('  49 refused inserts, then a good one: its id is', one('select max(id) from bookings'))
    print('  INSERT IGNORE on a taken date: rows', sql(B.replace('insert', 'insert ignore'), (3,)), '| INSERT IGNORE with a date that does not exist: rows', sql("insert ignore into bookings(hall_id,booked_for,family_id) values(9,'2026-02-31',3)"), 'saved as', one('select booked_for from bookings where family_id=3'))
    sql(B + ' on duplicate key update family_id=values(family_id)', (77,)); print('  ON DUPLICATE KEY UPDATE on a taken date: it now belongs to family', one("select family_id from bookings where booked_for='2026-12-05'"))
    k = conn(False); c = k.cursor()
    try: c.execute(B, (5,))
    except MySQLError: pass
    k2 = conn(); c2 = k2.cursor(); c2.execute('set innodb_lock_wait_timeout=1')
    try: c2.execute("update bookings set active=null where hall_id=9 and booked_for='2026-12-05'"); w = 'goes through'
    except MySQLError as e: w = f'waits ({e.args[0]} after 1 s)'
    k.rollback(); print('  the loser got its error but left its transaction open: cancelling that booking', w)
    print('  split into partitions by family, unique on hall and date:', error('create table parts(hall_id int not null, booked_for date not null, family_id int not null, unique(hall_id,booked_for)) partition by hash(family_id) partitions 4'), '| by hall:', error('create table parts(hall_id int not null, booked_for date not null, family_id int not null, unique(hall_id,booked_for)) partition by hash(hall_id) partitions 4'))

import patterns_people, patterns_twice, patterns_shape
ALL = dict(p06=p06, p06_why=p06_why, p07=patterns_people.p07, p08=patterns_people.p08, p03=patterns_people.p03, p09=patterns_twice.p09, p10=patterns_twice.p10, p05=patterns_twice.p05, p11=patterns_shape.p11, p02=patterns_shape.p02, p04=patterns_shape.p04, p12=patterns_shape.p12, p01=patterns_shape.p01)
if __name__ == '__main__':
    if sql('show tables'): sys.exit('The database `lld` already has tables. Use an empty one.')
    print('MySQL', *sql('select version(),@@transaction_isolation')[0])
    for name in sys.argv[1:] or ALL:
        print(name)
        try: ALL[name]()
        finally: sql('set foreign_key_checks=0'); wipe(); sql('set foreign_key_checks=1')
