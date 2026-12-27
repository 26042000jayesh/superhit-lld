"""Runs the claims in the LLD pages against a real MySQL. Needs: pip install pymysql cryptography

docker run --rm -d --name lld-lab -e MYSQL_ROOT_PASSWORD=lld -e MYSQL_DATABASE=lld -p 3399:3306 mysql:8.0
python3 run.py            # all checks, about 90 seconds
python3 run.py race hold  # only these

It refuses to run if the database `lld` already has tables, and drops its own tables at the end.
"""
import os, random, sys, threading, time
import pymysql
from pymysql.err import MySQLError

CFG = dict(user=os.getenv('LLD_USER', 'root'), password=os.getenv('LLD_PASSWORD', 'lld'), database='lld')
if os.getenv('LLD_SOCKET'): CFG['unix_socket'] = os.environ['LLD_SOCKET']
else: CFG.update(host='127.0.0.1', port=int(os.getenv('LLD_PORT', '3399')))

def conn(auto=True): return pymysql.connect(autocommit=auto, **CFG)
root = conn(); cur = root.cursor()

def sql(q, a=None):
    n = cur.execute(q, a); return cur.fetchall() if cur.description else n
def one(q, a=None): return sql(q, a)[0][0]
def wipe():
    for (t,) in sql('show tables'): sql(f'drop table `{t}`')
def tally(xs): return {str(x): xs.count(x) for x in sorted(set(xs), key=str)}

def together(n, work, auto=True):
    """n clients start at the same moment. Returns what each one ended with."""
    gate, out = threading.Barrier(n), []
    def go(i):
        k = conn(auto); c = k.cursor(); gate.wait()
        try: r = work(k, c, i)
        except MySQLError as e:
            r = e.args[0]
            try: k.rollback()
            except MySQLError: pass
        out.append(r); k.close()
    ts = [threading.Thread(target=go, args=(i,)) for i in range(n)]
    [t.start() for t in ts]; [t.join() for t in ts]
    return out

def seats_table(rule):
    sql('drop table if exists booking_seats')
    sql(f'create table booking_seats(id bigint auto_increment primary key, booking_id int, show_id int, seat_id int, {rule}(show_id, seat_id))')

def race():
    def check_then_insert(k, c, i):
        c.execute('select count(*) from booking_seats where show_id=1 and seat_id=7')
        if c.fetchone()[0]: k.commit(); return 'saw taken'
        c.execute('insert into booking_seats(booking_id,show_id,seat_id) values(%s,1,7)', (i,)); k.commit(); return 'booked'
    def lock_then_insert(k, c, i):
        c.execute('select id from booking_seats where show_id=1 and seat_id=7 for update')
        if c.fetchone(): k.commit(); return 'saw taken'
        c.execute('insert into booking_seats(booking_id,show_id,seat_id) values(%s,1,7)', (i,)); k.commit(); return 'booked'
    for name, rule, work, auto in [('check, insert', 'index', check_then_insert, True),
                                   ('same, inside a transaction', 'index', check_then_insert, False),
                                   ('FOR UPDATE on a row that is not there yet', 'index', lock_then_insert, False),
                                   ('UNIQUE', 'unique', check_then_insert, True)]:
        for _ in range(3):
            seats_table(rule); r = together(50, work, auto)
            print(f'  {name}: {one("select count(*) from booking_seats")} rows', tally(r))

def wait():
    seats_table('unique')
    a = conn(False); a.cursor().execute('insert into booking_seats(booking_id,show_id,seat_id) values(1,1,7)')
    threading.Timer(2, a.commit).start(); t = time.time()
    try: sql('insert into booking_seats(booking_id,show_id,seat_id) values(2,1,7)')
    except MySQLError as e: print(f'  winner left its transaction open 2 s: loser waited {time.time()-t:.1f} s, then', e.args)

def lock_timeout():
    sql('create table seats(id int primary key)'); sql('insert into seats values(7)')
    a = conn(False); a.cursor().execute('select * from seats where id=7 for update'); t = time.time()
    try: sql('select * from seats where id=7 for update')
    except MySQLError as e: print(f'  FOR UPDATE held open, second buyer waited {time.time()-t:.1f} s, then', e.args)
    a.rollback()

def stock():
    def lost(k, c, i):
        c.execute('select n from stock where id=1'); n = c.fetchone()[0]
        if n < 1: return 'sold out'
        c.execute('update stock set n=%s where id=1', (n-1,)); return 'sold'
    def lost_tx(k, c, i): r = lost(k, c, i); k.commit(); return r
    def cond(k, c, i): return 'sold' if c.execute('update stock set n=n-1 where id=1 and n>=1') else 'sold out'
    def version(k, c, i):
        c.execute('select n,version from stock where id=1'); n, v = c.fetchone()
        if n < 1: return 'sold out'
        return 'sold' if c.execute('update stock set n=%s, version=version+1 where id=1 and version=%s', (n-1, v)) else 'conflict'
    def locked(k, c, i):
        c.execute('select n from stock where id=1 for update'); n = c.fetchone()[0]
        if n < 1: k.commit(); return 'sold out'
        c.execute('update stock set n=%s where id=1', (n-1,)); k.commit(); return 'sold'
    sql('create table stock(id int primary key, n int, version int)')
    for name, w, auto in [('read, subtract in code, write', lost, True), ('same, inside a transaction', lost_tx, False),
                          ('conditional update', cond, True),
                          ('version check, no retry', version, True), ('FOR UPDATE', locked, False)]:
        for _ in range(3):
            sql('replace into stock values(1,20,0)'); r = together(50, w, auto)
            print(f'  20 in stock, 50 buyers, {name}: left {one("select n from stock")}', tally(r))

def deadlock():
    def pick(i, top, n): return random.sample(range(1, top+1), n)
    def hold_seats(k, c, i, s):
        for x in s: c.execute('insert into booking_seats(booking_id,show_id,seat_id) values(%s,1,%s)', (i, x))
        k.commit(); return 'booked'
    def plain(k, c, i): return hold_seats(k, c, i, pick(i, TOP, 3))
    def ordered(k, c, i): return hold_seats(k, c, i, sorted(pick(i, TOP, 3)))
    def retry(k, c, i):
        s = sorted(pick(i, TOP, 3))
        for n in range(1, 21):
            try: hold_seats(k, c, i, s); return 'booked'
            except MySQLError as e:
                k.rollback()
                if e.args[0] != 1213: return 'seat taken'
                most[0] = max(most[0], n); time.sleep(random.random()*.02)
        return 'gave up'
    def lock_first(k, c, i):
        s = sorted(pick(i, TOP, 3))
        c.execute('select id from seats where id in (%s,%s,%s) order by id for update', s)
        return hold_seats(k, c, i, s)
    sql('create table seats(id int primary key)'); sql('insert into seats values' + ','.join(f'({i})' for i in range(1, 11)))
    for buyers, TOP, rounds in [(2, 4, 200), (50, 10, 10)]:
        for name, w in [('any order', plain), ('sorted', ordered), ('sorted, retry on 1213', retry), ('sorted, lock the seats rows first', lock_first)]:
            total, half, most = [], 0, [0]
            for _ in range(rounds):
                seats_table('unique'); total += together(buyers, w, False)
                half += len(sql('select booking_id from booking_seats group by booking_id having count(*)<>3'))
            print(f'  3 of {TOP} seats, {buyers} buyers, {rounds} rounds, {name}:', tally(total), '| half bookings', half, f'| most retries {most[0]}' if most[0] else '')

def limit():
    """A customer may owe 1000. 20 orders of 300 arrive together, so 3 may pass."""
    def work(lock, early):
        def go(k, c, i):
            if early: c.execute('select count(*) from orders where customer_id=1')
            c.execute('select credit_limit from customers where id=1' + (' for update' if lock else '')); top = c.fetchone()[0]
            c.execute('select coalesce(sum(amount),0) from orders where customer_id=1'); owes = c.fetchone()[0]
            if owes + 300 > top: k.rollback(); return 'refused'
            c.execute('insert into orders(customer_id,amount) values(1,300)'); k.commit(); return 'accepted'
        return go
    sql('create table customers(id int primary key, credit_limit int)'); sql('insert into customers values(1,1000)')
    sql('create table orders(id int auto_increment primary key, customer_id int, amount int, key(customer_id))')
    for name, w in [('no lock', work(False, False)), ('lock the customer row first', work(True, False)), ('read something, then lock', work(True, True))]:
        for _ in range(3):
            sql('delete from orders'); r = together(20, w, False)
            print(f'  limit 1000, 20 orders of 300, {name}: owes {one("select coalesce(sum(amount),0) from orders")}', tally(r))

def transfer():
    sql('create table accounts(id int primary key, balance int)')
    def go(sort):
        def f(k, c, i):
            a, b = (1, 2) if i else (2, 1)
            for x in (sorted((a, b)) if sort else (a, b)): c.execute('select balance from accounts where id=%s for update', (x,)); time.sleep(.005)
            c.execute('update accounts set balance=balance-10 where id=%s', (a,)); c.execute('update accounts set balance=balance+10 where id=%s', (b,)); k.commit(); return 'done'
        return f
    for name, w in [('each locks its own account first', go(False)), ('both lock the lower id first', go(True))]:
        sql('replace into accounts values(1,1000),(2,1000)'); r = []
        for _ in range(100): r += together(2, w, False)
        print(f'  100 pairs of opposite transfers, {name}:', tally(r), 'total', one('select sum(balance) from accounts'))

def halfway():
    sql('create table accounts(id int primary key, balance int)'); sql('insert into accounts values(1,1000),(2,1000)')
    k = conn(False); c = k.cursor(); c.execute('update accounts set balance=balance-100 where id=1'); k.close()  # dies before the second step
    print('  transfer dies halfway, in a transaction:', sql('select balance from accounts order by id'))
    k = conn(True); c = k.cursor(); c.execute('update accounts set balance=balance-100 where id=1'); k.close()
    print('  the same without one:', sql('select balance from accounts order by id'))

BOOK = '''create table bookings(id int primary key, status enum('held','confirmed','expired','cancelled') not null, hold_expires_at datetime(3))'''
PAY = '''create table payments(id bigint auto_increment primary key, booking_id int, status varchar(12), idempotency_key varchar(40) not null, unique(idempotency_key))'''

def expire(k, c, b):
    time.sleep(random.random()*.004)
    n = c.execute("update bookings set status='expired' where id=%s and status='held' and hold_expires_at<=now(3)", (b,))
    if n: c.execute('delete from booking_seats where booking_id=%s', (b,))
    k.commit(); return 'expired' if n else 'expire: too late'
def paid(k, c, p, b):
    if not c.execute("update payments set status='succeeded' where id=%s and status='pending'", (p,)):
        k.commit(); return 'repeat, ignored'
    n = c.execute("update bookings set status='confirmed' where id=%s and status='held'", (b,))
    if not n: c.execute("update payments set status='refund_due' where id=%s", (p,))
    k.commit(); return 'confirmed' if n else 'refund'

def hold():
    seats_table('unique'); sql(BOOK); sql(PAY); N = 200
    for b in range(1, N+1):
        sql("insert into bookings values(%s,'held',now(3)-interval 1 second)", (b,))
        sql('insert into booking_seats(booking_id,show_id,seat_id) values(%s,1,%s)', (b, b))
        sql("insert into payments values(%s,%s,'pending',%s)", (b, b, f'k{b}'))
    res = []
    for b in range(1, N+1):
        res.append(' + '.join(sorted(together(2, lambda k, c, i: expire(k, c, b) if i else paid(k, c, b, b), False))))
    print(f'  payment and expiry at the same moment, {N} bookings:', tally(res))
    print('  confirmed without a seat:', one("select count(*) from bookings b left join booking_seats s on s.booking_id=b.id where b.status='confirmed' and s.id is null"),
          '| expired but still holding a seat:', one("select count(*) from bookings b join booking_seats s on s.booking_id=b.id where b.status='expired'"))
    sql("insert into bookings values(900,'held',now(3)+interval 5 minute)"); sql("insert into payments values(900,900,'pending','k900')")
    print('  same payment result delivered 20 times:', tally(together(20, lambda k, c, i: paid(k, c, 900, 900), False)))
    sql("insert into payments values(901,900,'pending','k901')")
    print('  second payment, other key, same booking:', together(1, lambda k, c, i: paid(k, c, 901, 900), False))
    def pay(k, c, i): c.execute("insert into payments(booking_id,status,idempotency_key) values(901,'pending','same')"); return 'charged'
    print('  same key sent 20 times at once:', tally(together(20, pay)))

def states():
    sql("create table orders(id int primary key, status varchar(12), check (status in ('placed','shipped','delivered','cancelled')))")
    sql("insert into orders values(1,'delivered')")
    print("  CHECK lets 'delivered' go back to 'placed':", sql("update orders set status='placed' where id=1"), 'row changed')
    sql("update orders set status='delivered'")
    print("  guarded: ... where status='placed':", sql("update orders set status='cancelled' where id=1 and status='placed'"), 'rows changed')
    sql("update orders set status='placed'")
    r = together(2, lambda k, c, i: ['ship', 'cancel'][i] + (' won' if c.execute("update orders set status=%s where id=1 and status='placed'", (['shipped', 'cancelled'][i],)) else ' lost'))
    print('  ship and cancel together:', r)

def pages():
    sql('create table feed(id bigint auto_increment primary key, user_id int, created_at datetime, key k(user_id,created_at,id))')
    for _ in range(20): sql('insert into feed(user_id,created_at) values' + ','.join(f"(1,'2026-01-01'+interval {random.randrange(200000)} second)" for _ in range(10000)))
    for off in (0, 1000, 100000):
        t = time.time(); [sql(f'select id,created_at from feed where user_id=1 order by created_at desc,id desc limit 10 offset {off}') for _ in range(20)]; o = (time.time()-t)/20
        cid, cat = sql(f'select id,created_at from feed where user_id=1 order by created_at desc,id desc limit 1 offset {off}')[0]
        t = time.time(); [sql('select id,created_at from feed where user_id=1 and created_at<=%s and (created_at<%s or id<%s) order by created_at desc,id desc limit 10', (cat, cat, cid)) for _ in range(20)]
        print(f'  after {off} rows: offset {o*1000:.2f} ms, cursor {(time.time()-t)/20*1000:.2f} ms')
    sql('create table ties(id int primary key, created_at datetime)')
    sql("insert into ties values" + ','.join(f"({i},'2026-01-01'+interval {i//4} second)" for i in range(1, 41)))
    def walk(both):
        seen, cat, cid = [], '2030-01-01', 10**9
        while True:
            rows = sql('select id,created_at from ties where ' + ('(created_at<%s or (created_at=%s and id<%s))' if both else 'created_at<%s') + ' order by created_at desc,id desc limit 10', (cat, cat, cid) if both else (cat,))
            if not rows: return len(set(seen))
            seen += [r[0] for r in rows]; cid, cat = rows[-1]
    print('  40 rows, 4 per second: cursor on created_at finds', walk(False), '| on (created_at, id) finds', walk(True))

def keys():
    sql('create table order_items(order_id int, menu_item_id int, note varchar(40), primary key(order_id,menu_item_id))')
    sql("insert into order_items values(1,5,'')")
    try: sql("insert into order_items values(1,5,'no onions')")
    except MySQLError as e: print('  second burger, no onions:', e.args)
    print('  InnoDB index holding the rows:', sql("select i.name,i.type from information_schema.innodb_indexes i join information_schema.innodb_tables t using(table_id) where t.name='lld/order_items'"), '(type 3 = clustered + unique)')

ALL = dict(race=race, wait=wait, lock_timeout=lock_timeout, stock=stock, deadlock=deadlock, limit=limit, transfer=transfer, halfway=halfway, hold=hold, states=states, pages=pages, keys=keys)
if __name__ == '__main__':
    if sql('show tables'): sys.exit('The database `lld` already has tables. Use an empty one.')
    print('MySQL', *sql('select version(),@@transaction_isolation')[0])
    for name in sys.argv[1:] or ALL:
        print(name)
        try: ALL[name]()
        finally: wipe()
