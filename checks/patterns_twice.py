"""P5, P9 and P10. Run them through patterns.py."""
import random, threading, time
from pymysql.err import MySQLError, IntegrityError
from run import sql, one, conn, together, tally
from topics import error, fill, ms

def p09():
    sql('create table charges(id int auto_increment primary key, user_id int, amount int, at datetime default now())'); sql('create table seen(user_id int, k varchar(20), reply varchar(20), primary key(user_id,k))')
    def recent(k, c, i):
        c.execute('select count(*) from charges where user_id=1 and amount=12000 and at>now()-interval 5 minute')
        if c.fetchone()[0]: return 'refused'
        time.sleep(.005); c.execute('insert into charges(user_id,amount) values(1,12000)'); return 'charged'
    def key(k, c, i):
        try: c.execute("insert into seen(user_id,k) values(1,'k1')")
        except IntegrityError: k.rollback(); return 'repeat'
        c.execute('insert into charges(user_id,amount) values(1,12000)'); k.commit(); return 'charged'
    for name, w, auto in (('nothing', lambda k, c, i: (c.execute('insert into charges(user_id,amount) values(1,12000)'), 'charged')[1], True), ('"same amount in the last 5 minutes?"', recent, True), ('a key', key, False)):
        r = []
        for _ in range(10): sql('delete from charges'); sql('delete from seen'); together(5, w, auto); r.append(one('select count(*) from charges'))
        print(f'  one payment sent 5 times at once, {name}: charged', r)
    sql('delete from charges'); recent(None, conn().cursor(), 0); print('  the same parent pays the same fee for a second child, "same amount" check:', recent(None, conn().cursor(), 0))
    # reading the saved reply after waiting
    for name, early in (('a SELECT before the insert', True), ('the insert first', False)):
        sql('delete from seen'); a = conn(False); a.cursor().execute("insert into seen values(1,'k1',null)"); out = []
        def second():
            b = conn(False); c = b.cursor()
            if early: c.execute('select count(*) from charges')
            try: c.execute("insert into seen values(1,'k1',null)")
            except IntegrityError: c.execute("select reply from seen where user_id=1 and k='k1'"); r = c.fetchone(); c.execute("select reply from seen where user_id=1 and k='k1' for share"); out.append((r, c.fetchone()))
        th = threading.Thread(target=second); th.start(); time.sleep(.4); a.cursor().execute("update seen set reply='paid'"); a.commit(); th.join(); print(f'  the repeat waits, gets 1062, then reads the reply. With {name}: plain read {out[0][0]} | read FOR SHARE {out[0][1]}')
    print('  the same key from another user:', error("insert into seen values(2,'k1',null)"))

def p10():
    sql('create table orders(id int auto_increment primary key)'); sql('create table outbox(id int auto_increment primary key, order_id int, tries int default 0, next_try datetime(3) default now(3), sent_at datetime(3), key(sent_at,next_try))')
    heard, lock = [], threading.Lock()
    def tell(o):
        with lock: heard.append(o)
    r = {}
    for how in ('before the commit', 'after the commit', 'outbox'):
        heard.clear(); sql('delete from orders'); sql('delete from outbox'); random.seed(8)
        for _ in range(100):
            stop = random.random() < .2; k = conn(False); c = k.cursor(); c.execute('insert into orders() values()'); o = c.lastrowid
            if how == 'before the commit':
                tell(o)
                if stop: k.rollback(); k.close(); continue
            if how == 'outbox': c.execute('insert into outbox(order_id) values(%s)', (o,))
            k.commit(); k.close()
            if how == 'after the commit' and not stop: tell(o)
        if how == 'outbox':
            for again in (True, False):
                for i, o in sql('select id,order_id from outbox where sent_at is null order by id'):
                    tell(o)
                    if again and random.random() < .15: continue
                    sql('update outbox set sent_at=now(3) where id=%s', (i,))
        real = {x[0] for x in sql('select id from orders')}; print(f'  100 orders, the program stops now and then, told {how}: saved {len(real)}, never heard {len(real-set(heard))}, heard but never saved {len(set(heard)-real)}, messages {len(heard)}')
    # several workers
    def worker(mode, level='repeatable read'):
        def go(k, c, i):
            n = 0; k.rollback(); c.execute(f'set session transaction isolation level {level}'); k.commit()
            while True:
                c.execute('select id,order_id from outbox where sent_at is null order by id limit 10' + mode); rows = c.fetchall()
                if not rows: k.rollback(); return n
                for x, o in rows: time.sleep(.002); tell(o)
                c.execute('update outbox set sent_at=now(3) where id in (%s)' % ','.join(str(x[0]) for x in rows)); k.commit(); n += len(rows)
        return go
    for name, mode, level in (('plain SELECT', '', 'repeatable read'), ('FOR UPDATE', ' for update', 'repeatable read'), ('FOR UPDATE SKIP LOCKED', ' for update skip locked', 'repeatable read'), ('FOR UPDATE SKIP LOCKED on READ COMMITTED', ' for update skip locked', 'read committed')):
        out = []
        for _ in range(5):
            heard.clear(); sql('delete from outbox'); sql('insert into outbox(order_id) values' + ','.join(f'({i})' for i in range(400))); t = time.time(); r = together(4, worker(mode, level), False); out.append((len(heard), r.count(1213), round(time.time() - t, 2)))
        print(f'  4 workers, 400 messages, 5 runs, {name}: (sent, workers lost to a deadlock, seconds)', out)
    # remembering the last id
    sql('delete from outbox'); a = conn(False); a.cursor().execute('insert into outbox(order_id) values(1)'); b = conn(); b.cursor().execute('insert into outbox(order_id) values(2)')
    seen = sql('select id,order_id from outbox order by id'); last = seen[-1][0]; a.commit(); more = sql('select id,order_id from outbox where id>%s', (last,)); print('  "give me ids after the last one I saw": first look', [x[1] for x in seen], '| next look', [x[1] for x in more], '| with "not sent yet"', [x[0] for x in sql('select order_id from outbox where sent_at is null order by id')])
    # one that always fails
    for name, step in (('stop at the first failure', False), ('try later, longer each time', True)):
        heard.clear(); sql('delete from outbox'); sql('insert into outbox(order_id) values' + ','.join(f'({i})' for i in range(1, 51)))
        for _ in range(20):
            for i, o, n in sql('select id,order_id,tries from outbox where sent_at is null and next_try<=now(3) and tries<5 order by id limit 10'):
                if o == 3:
                    if not step: break
                    sql('update outbox set tries=tries+1, next_try=now(3)+interval pow(2,tries) second where id=%s', (i,)); continue
                tell(o); sql('update outbox set sent_at=now(3) where id=%s', (i,))
        print(f'  message 3 of 50 always fails, {name}: delivered {len(heard)}')

def p05():
    sql('create table items(id int primary key, bags int default 0)'); sql('create table moves(id int auto_increment primary key, item_id int, bags int, reason varchar(30), happened_on date, recorded_at datetime default now(), key(item_id,bags))')
    def two(tx):
        def go(k, c, i):
            r = random.Random(i)
            for _ in range(20):
                b = r.randint(1, 9); c.execute('update items set bags=bags+%s where id=1', (b,))
                if r.random() < .1: k.rollback(); continue
                c.execute("insert into moves(item_id,bags,reason) values(1,%s,'received')", (b,))
                if tx: k.commit()
        return go
    for name, tx in (('a number, and a history saved after it', False), ('both in one transaction', True)):
        sql('delete from moves'); sql('replace into items values(1,0)'); together(10, two(tx), not tx); print(f'  200 deliveries, about 1 in 10 stops halfway, {name}: the number says {one("select bags from items")}, the history says {one("select sum(bags) from moves")}')
    # selling without going below zero
    def sell(how):
        def go(k, c, i):
            if how == 'lock': c.execute('select id from items where id=1 for update')
            c.execute('select coalesce(sum(bags),0) from moves where item_id=1' + (' for update' if how == 'sum' else '')); n = c.fetchone()[0]; time.sleep(.002)
            if n < 10: k.rollback(); return 'not enough'
            try: c.execute("insert into moves(item_id,bags,reason) values(1,-10,'sold')"); k.commit(); return 'sold'
            except MySQLError as e: k.rollback(); return e.args[0]
        return go
    for name, how in (('add up, then insert', 'plain'), ('add up FOR UPDATE, then insert', 'sum'), ('lock the item first', 'lock')):
        sql('delete from moves'); sql("insert into moves(item_id,bags) values(1,60),(1,40)"); r = []
        for _ in range(2):
            try: r = together(50, sell(how), False); break
            except MySQLError as e: r = [e.args[0]]; break
        print(f'  100 bags, 50 buyers want 10 each, {name}:', tally(r), 'left', one('select sum(bags) from moves'))
    # adding rows doesn't wait, changing one number does
    def add(k, c, i): c.execute("insert into moves(item_id,bags) values(1,1)"); time.sleep(.02); k.commit()
    def bump(k, c, i): c.execute('update items set bags=bags+1 where id=1'); time.sleep(.02); k.commit()
    for name, w in (('add a row each', add), ('change one number', bump)): t = time.time(); together(50, w, False); print(f'  50 deliveries at once, 20 ms of other work in each, {name}: {time.time()-t:.2f} s')
    # an entry added late
    sql('delete from moves'); sql("insert into moves(item_id,bags,reason,happened_on,recorded_at) values(1,100,'received','2026-03-10','2026-03-10 10:00'),(1,-30,'sold','2026-03-25','2026-03-25 12:00'),(1,-5,'damaged','2026-03-28','2026-04-04 09:00')")
    print('  a loss on 28 March, written down on 4 April. Stock at the end of March, as we know it now:', one("select sum(bags) from moves where happened_on<='2026-03-31'"), '| as the report of 1 April said:', one("select sum(bags) from moves where happened_on<='2026-03-31' and recorded_at<'2026-04-01'"))
    # closing the month
    sql('create table closings(item_id int, month_end date, bags int, primary key(item_id,month_end))'); sql('create table big(id int auto_increment primary key, item_id int, bags int, happened_on date, key(item_id,happened_on,bags))'); fill('big', 'item_id,bags,happened_on', lambda i: f"(1,{random.randrange(-5,6)},'2025-01-01'+interval {i*700//500_000} day)")
    sql("insert into closings select 1,'2026-11-30',sum(bags) from big where item_id=1 and happened_on<='2026-11-30'")
    print('  5 lakh movements: add up all', ms('select sum(bags) from big where item_id=1', n=5), '| last closing and what came after', ms("select (select bags from closings where item_id=1 order by month_end desc limit 1)+(select coalesce(sum(bags),0) from big where item_id=1 and happened_on>'2026-11-30')"), '| same answer', one('select sum(bags) from big where item_id=1') == one("select (select bags from closings where item_id=1)+(select coalesce(sum(bags),0) from big where item_id=1 and happened_on>'2026-11-30')"))
