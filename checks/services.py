"""Two services, two databases: Orders (`lld`) and Stock (`lld_stock`). No transaction can cover both.

Uses the same settings as run.py, and both databases must be empty. Takes about 20 seconds.
    mysql> CREATE DATABASE lld_stock;
"""
import multiprocessing, random, sys, threading, time
import pymysql
import run

CFG = {**run.CFG, 'database': 'lld_stock'}
def orders(): return run.conn(False)
def stock(): return pymysql.connect(autocommit=False, **CFG)
class Dies(Exception): pass

def memory_lock():
    """The app holds a lock in its own memory. Fine on one server. Then there are two."""
    run.sql('create table stock(id int primary key, n int)')
    for servers in (1, 2):
        for _ in range(3):
            run.sql('replace into stock values(1,20)'); q = multiprocessing.Queue(); gate = multiprocessing.Barrier(servers)
            ps = [multiprocessing.Process(target=server, args=(q, gate, 50 // servers)) for _ in range(servers)]
            [p.start() for p in ps]; sold = sum(q.get() for _ in ps); [p.join() for p in ps]
            print(f'  20 in stock, 50 buyers, {servers} server(s), lock in memory: sold {sold}, left {run.one("select n from stock")}')
def server(q, gate, buyers):
    lock, sold = threading.Lock(), []
    def buy():
        k = run.conn(); c = k.cursor(); ready.wait()
        with lock:
            c.execute('select n from stock where id=1'); n = c.fetchone()[0]
            if n >= 1: c.execute('update stock set n=%s where id=1', (n-1,)); sold.append(1)
        k.close()
    ready = threading.Barrier(buyers + 1); ts = [threading.Thread(target=buy) for _ in range(buyers)]
    [t.start() for t in ts]; gate.wait(); ready.wait(); [t.join() for t in ts]; q.put(len(sold))

# --- Stock service. Each call is one local transaction, and safe to repeat ---
def hold(o):
    k = stock(); c = k.cursor()
    try: c.execute("insert into holds values(%s,'held',now(3)+interval 300000 microsecond)", (o,))
    except pymysql.err.IntegrityError: k.rollback(); k.close(); return True   # already held for this order
    ok = c.execute('update stock set n=n-1 where id=1 and n>=1')
    k.commit() if ok else k.rollback(); k.close(); return bool(ok)
def sell(o):
    k = stock(); c = k.cursor(); c.execute("update holds set status='sold' where order_id=%s and status='held'", (o,))
    c.execute('select status from holds where order_id=%s', (o,)); r = c.fetchone(); k.commit(); k.close(); return bool(r and r[0] == 'sold')
def expire():
    k = stock(); c = k.cursor(); c.execute("select order_id from holds where status='held' and expires_at<=now(3)"); due = [r[0] for r in c.fetchall()]; k.commit()
    for o in due:
        if c.execute("update holds set status='released' where order_id=%s and status='held'", (o,)): c.execute('update stock set n=n+1 where id=1')
        k.commit()
    k.close()
# --- Orders service ---
def mark(o, status):
    k = orders(); k.cursor().execute("update orders set status=%s where id=%s and status='pending'", (status, o)); k.commit(); k.close()

def buy(o, die_after):
    k = orders(); k.cursor().execute("insert into orders values(%s,'pending')", (o,)); k.commit(); k.close()
    if die_after == 1: raise Dies
    if not all([hold(o) for _ in range(random.randint(1, 3))]): return mark(o, 'cancelled')   # the network repeats some calls
    if die_after == 2: raise Dies
    if not all([sell(o) for _ in range(random.randint(1, 3))]): return mark(o, 'cancelled')
    if die_after == 3: raise Dies
    mark(o, 'confirmed')
def naive(o, die_after):
    k = stock(); ok = k.cursor().execute('update stock set n=n-1 where id=1 and n>=1'); k.commit(); k.close()
    if die_after: raise Dies
    if ok: k = orders(); k.cursor().execute("insert into orders values(%s,'confirmed')", (o,)); k.commit(); k.close()

def crowd(fn, n):
    die = [random.choice([0, 0, 0, 0, 0, 0, 0, 1, 2, 3]) for _ in range(n)]
    def go(o):
        try: fn(o, die[o-1])
        except Dies: pass
    ts = [threading.Thread(target=go, args=(o,)) for o in range(1, n+1)]; [t.start() for t in ts]; [t.join() for t in ts]
    return sum(d > 0 for d in die)
def two_databases():
    k = stock(); c = k.cursor()
    def fresh():
        run.wipe(); run.sql("create table orders(id int primary key, status varchar(10))")
        c.execute('drop table if exists holds'); c.execute('drop table if exists stock')
        c.execute('create table stock(id int primary key, n int)'); c.execute('insert into stock values(1,200)')
        c.execute('create table holds(order_id int primary key, status varchar(10), expires_at datetime(3))'); k.commit()
    def left(): c.execute('select n from stock'); n = c.fetchone()[0]; k.commit(); return n
    for _ in range(3):
        fresh(); d = crowd(naive, 100); sold = run.one("select count(*) from orders where status='confirmed'")
        print(f'  take stock, then save the order. {d} of 100 stopped halfway: {sold} orders, {200-left()} mugs gone, {200-left()-sold} lost')
    for _ in range(3):
        fresh(); d = crowd(buy, 100); time.sleep(.4); expire()
        for (o,) in run.sql("select id from orders where status='pending'"): mark(o, 'confirmed' if sell(o) else 'cancelled')
        sold = run.one("select count(*) from orders where status='confirmed'")
        print(f'  pending, hold, sell, confirm. {d} of 100 stopped halfway, some calls repeated: {sold} orders, {200-left()} mugs gone, {200-left()-sold} lost, still pending', run.one("select count(*) from orders where status='pending'"))
    c.execute('drop table holds'); c.execute('drop table stock'); k.commit()

if __name__ == '__main__':
    if run.sql('show tables'): sys.exit('The database `lld` already has tables. Use an empty one.')
    k = stock(); c = k.cursor(); c.execute('show tables')
    if c.fetchall(): sys.exit('The database `lld_stock` already has tables. Use an empty one.')
    k.commit()
    print('MySQL', *run.sql('select version(),@@transaction_isolation')[0])
    for f in (memory_lock, two_databases):
        print(f.__name__)
        try: f()
        finally: run.wipe()
