"""P3, P7 and P8. Run them through patterns.py."""
import random, threading, time
from pymysql.err import MySQLError
from run import sql, one, conn, together, tally
from topics import error

def p07():
    sql("create table slots(id int primary key, status varchar(6) not null default 'free', hold_id int, held_until datetime(3), extended tinyint default 0)")
    TAKE = "update slots set status='held', hold_id=%s, held_until=now(3)+interval 10 minute, extended=0 where id=1 and (status='free' or (status='held' and held_until<now(3)))"
    r = []
    for state in ("'taken',7,null", "'held',7,now(3)-interval 1 second"):
        sql('delete from slots'); sql(f'insert into slots(id,status,hold_id,held_until) values(1,{state})'); r.append(sum(together(40, lambda k, c, i: c.execute(TAKE, (100 + i,)))))
    print('  someone picked the slot and left. 40 others ask later. Without an end time:', r[0], 'get it | with one:', r[1])
    # a transaction kept open while someone pays
    sql('delete from slots'); sql("insert into slots(id) values(1),(2)"); k = conn(False); k.cursor().execute("select * from slots where id=1 for update")
    def late():
        q = conn(); c = q.cursor(); c.execute('set innodb_lock_wait_timeout=3'); t = time.time()
        try: c.execute(TAKE, (5,)); return f'got it after {time.time()-t:.1f} s'
        except MySQLError as e: return f'error {e.args[0]} after {time.time()-t:.1f} s (limit set to 3, the default is {one("select @@global.innodb_lock_wait_timeout")})'
    print('  a lock kept while someone pays, the next person:', late()); k.rollback()
    # extending
    sql("update slots set status='held', hold_id=7, held_until=now(3)+interval 10 minute, extended=0 where id=1")
    E = "update slots set held_until=held_until+interval 5 minute, extended=1 where id=1 and status='held' and hold_id=%s and held_until>now(3) and extended=0"
    print('  20 taps on "more time": worked', sum(together(20, lambda k, c, i: c.execute(E, (7,)))), 'time, minutes left', one('select round(timestampdiff(second,now(),held_until)/60) from slots where id=1'), '| by someone else', sql(E, (8,)), end='')
    sql("update slots set held_until=now(3)-interval 1 second, extended=0 where id=1"); print(' | after it ended', sql(E, (7,)))
    # one hold for each person
    sql('create table holds(id int auto_increment primary key, user_id int, slot_id int, active tinyint default 1, unique(user_id,active))')
    def grab(k, c, i):
        try: c.execute('insert into holds(user_id,slot_id) values(42,%s)', (i,)); return 'held'
        except MySQLError as e: return e.args[0]
    print('  one person opens 20 tabs and picks 20 slots, unique on (user, active):', tally(together(20, grab)))
    # the job that tidies, with several workers
    sql('drop table slots'); sql("create table slots(id int auto_increment primary key, status varchar(6), hold_id int, held_until datetime(3), key(status,held_until))"); sql("insert into slots(status,held_until) values" + ','.join(["('held',now(3)-interval 1 minute)"] * 300))
    def tidy(skip, level='repeatable read'):
        def go(k, c, i):
            n = 0; k.rollback(); c.execute(f'set session transaction isolation level {level}'); k.commit()
            while True:
                c.execute("select id from slots where status='held' and held_until<now(3) order by held_until limit 20 for update" + skip); ids = [str(x[0]) for x in c.fetchall()]
                if not ids: k.rollback(); return n
                time.sleep(.02); c.execute(f"update slots set status='free' where id in ({','.join(ids)})"); k.commit(); n += len(ids)
        return go
    for name, s, level in (('waiting for each other', '', 'repeatable read'), ('with SKIP LOCKED', ' skip locked', 'repeatable read'), ('with SKIP LOCKED on READ COMMITTED', ' skip locked', 'read committed')):
        sql("update slots set status='held'"); t = time.time(); r = together(5, tidy(s, level), False); print(f'  5 workers tidy 300 old holds, {name}: {time.time()-t:.2f} s, each did', r)

def p08():
    F = ['name', 'price', 'photo', 'note', 'size']
    sql('create table products(id int primary key, f0 int default 0, f1 int default 0, f2 int default 0, f3 int default 0, f4 int default 0, version int default 1, updated_at datetime default now())')
    def edit(how):
        def go(k, c, i):
            tries = 0
            while True:
                tries += 1
                c.execute('select f0,f1,f2,f3,f4,version,updated_at from products where id=1'); *f, v, at = c.fetchone(); k.commit() if not k.get_autocommit() else None
                time.sleep(.05); f[i] = 1
                w, a = {'none': ('', ()), 'version': (' and version=%s', (v,)), 'time': (' and updated_at=%s', (at,)), 'retry': (' and version=%s', (v,))}[how]
                n = c.execute('update products set f0=%s,f1=%s,f2=%s,f3=%s,f4=%s,version=version+1,updated_at=now() where id=1' + w, (*f, *a))
                if n: return 'saved', tries
                if how != 'retry': return 'told', tries
        return go
    for name, how in (('write the whole form back', 'none'), ('updated_at as the version', 'time'), ('a version number', 'version'), ('a version number, and try again', 'retry')):
        lost, told = [], []
        for _ in range(10):
            sql('replace into products(id) values(1)'); r = together(5, edit(how)); kept = sum(sql('select f0,f1,f2,f3,f4 from products where id=1')[0]); saved = sum(x[0] == 'saved' for x in r); lost.append(saved - kept); told.append(5 - saved)
        print(f'  5 people each change one field of one form, {name}: edits lost without a word', lost, '| told to look again', told)
    # reading inside the saving transaction doesn't help: she read the page minutes ago
    sql('replace into products(id) values(1)'); page = sql('select f0,f1 from products where id=1')[0]; sql('update products set f0=1 where id=1')
    k = conn(False); c = k.cursor(); c.execute('select * from products where id=1 for update'); c.execute('update products set f0=%s, f1=1 where id=1', (page[0],)); k.commit(); print('  locking the row while saving an old form: the other edit is now', one('select f0 from products where id=1'), '(it was 1)')
    # a busy counter
    for name, atomic in (('version and try again', False), ('one statement', True)):
        sql('replace into products(id) values(1)'); tries = []
        def add(k, c, i):
            n = 0
            while True:
                n += 1
                if atomic: c.execute('update products set f0=f0+1 where id=1'); break
                c.execute('select f0,version from products where id=1'); v, ver = c.fetchone(); time.sleep(.005)
                if c.execute('update products set f0=%s, version=version+1 where id=1 and version=%s', (v + 1, ver)): break
            tries.append(n)
        t = time.time(); together(50, add); print(f'  50 people add 1 to one number, {name}: {sum(tries)} tries, the unluckiest needed {max(tries)}, {time.time()-t:.2f} s, total {one("select f0 from products where id=1")}')
    # items belong to the order
    sql('create table orders(id int primary key, version int default 1)'); sql('create table items(id int auto_increment primary key, order_id int, price int)'); sql('insert into orders(id) values(1)'); sql('insert into items(order_id,price) values(1,400)')
    def put(guard):
        def go(k, c, i):
            c.execute('select version from orders where id=1'); v = c.fetchone()[0]; c.execute('select sum(price) from items where order_id=1'); s = c.fetchone()[0]; k.commit(); time.sleep(.02)
            if s + 400 > 1000: return 'too much'
            if guard and not c.execute('update orders set version=version+1 where id=1 and version=%s', (v,)): k.rollback(); return 'look again'
            c.execute('insert into items(order_id,price) values(1,400)'); k.commit(); return 'added'
        return go
    for name, g in (('no version on the order', False), ('version on the order', True)): sql('delete from items'); sql('insert into items(order_id,price) values(1,400)'); r = together(2, put(g), False); print(f'  limit ₹1,000, two people add ₹400 to an order of ₹400, {name}:', tally(r), 'total', one('select sum(price) from items'))

def p03():
    sql("create table orders(id int auto_increment primary key, status varchar(10) default 'packed', rank_ int default 2, is_shipped tinyint default 0, is_cancelled tinyint default 0)"); sql('create table events(id int auto_increment primary key, order_id int, from_status varchar(10), to_status varchar(10))')
    def race(how):
        def go(k, c, i):
            to = ('shipped', 'cancelled')[i]
            if how == 'flags': c.execute('select is_shipped,is_cancelled from orders where id=%s', (oid,)); s = c.fetchone(); time.sleep(.002); return to if s == (0, 0) and c.execute(f'update orders set is_{to}=1 where id=%s', (oid,)) else 'no'
            if how == 'check': c.execute('select status from orders where id=%s', (oid,)); s = c.fetchone()[0]; time.sleep(.002); return to if s == 'packed' and c.execute('update orders set status=%s where id=%s', (to, oid)) else 'no'
            return to if c.execute("update orders set status=%s where id=%s and status='packed'", (to, oid)) else 'no'
        return go
    for how, name in (('flags', 'yes/no columns'), ('check', 'if in the code, then update'), ('where', 'the old status in the WHERE')):
        both = 0
        for _ in range(100): oid = sql_insert('insert into orders() values()'); both += 'no' not in together(2, race(how))
        print(f'  "ship" and "cancel" at the same moment, 100 orders, {name}: both went ahead {both} times')
    print('  yes/no columns, an order that is shipped and cancelled:', one('select count(*) from orders where is_shipped=1 and is_cancelled=1'), 'exist')
    print('  ENUM accepts a wrong move:', end=' '); sql("create table e(s enum('placed','shipped','delivered'))"); sql("insert into e values('delivered')"); print('delivered to placed', sql("update e set s='placed'"), 'row changed')
    print('  CHECK can compare with the old value:', error("alter table orders add constraint c check (status <> OLD.status)"))
    # news in the wrong order, and twice
    R = {'packed': 2, 'shipped': 3, 'delivered': 4}
    for name, q in (('last news wins', "update orders set status=%s, rank_=%s where id=%s"), ('only forward', "update orders set status=%s, rank_=%s where id=%s and rank_<%s")):
        wrong = 0; random.seed(5)
        for _ in range(100):
            o = sql_insert('insert into orders() values()'); news = ['packed', 'shipped', 'delivered', 'shipped']; random.shuffle(news)
            for s in news: sql(q, (s, R[s], o) + ((R[s],) if 'rank_<' in q else ()))
            wrong += one('select status from orders where id=%s' % o) != 'delivered'
        print(f'  100 parcels, news arrives in any order and "shipped" twice, {name}: wrong at the end {wrong}')
    # history in the same transaction
    def move(k, c, i):
        c.execute('select status from orders where id=%s for update', (oid,)); s = c.fetchone()[0]
        if s != 'packed': k.rollback(); return 'no'
        c.execute("update orders set status='shipped' where id=%s", (oid,)); c.execute("insert into events(order_id,from_status,to_status) values(%s,%s,'shipped')", (oid, s)); k.commit(); return 'moved'
    oid = sql_insert('insert into orders() values()'); print('  20 requests to ship one order, lock the row first:', tally(together(20, move, False)), '| history rows', one('select count(*) from events where order_id=%s' % oid))

def sql_insert(q):
    k = conn(); c = k.cursor(); c.execute(q); n = c.lastrowid; k.close(); return n
