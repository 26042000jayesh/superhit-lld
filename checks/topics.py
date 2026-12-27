"""What the topic pages claim, measured. Same settings and rules as run.py, and it also needs an empty `lld_stock`.

    python3 topics.py              # everything, about 4 minutes
    python3 topics.py keys money   # only these
"""
import json, random, sys, threading, time
import pymysql
from pymysql.err import MySQLError
import run
from run import sql, one, conn, together, tally, wipe

N = 500_000
STATUS = ['placed', 'shipped', 'delivered', 'delivered', 'delivered', 'delivered', 'delivered', 'cancelled']
def ms(q, a=None, n=15):
    """The middle time of several runs, in milliseconds."""
    out = []
    for _ in range(n):
        t = time.perf_counter(); sql(q, a); out.append((time.perf_counter() - t) * 1000)
    return f'{sorted(out)[len(out)//2]:.1f} ms'
def plan(q):
    r = sql('explain ' + q)[0]; return f'type={r[4]} key={r[6]} rows={r[9]} {r[11] or ""}'
def fill(table, cols, make, n=N, batch=10_000):
    for i in range(0, n, batch): sql(f'insert into {table}({cols}) values' + ','.join(make(j) for j in range(i, min(n, i + batch))))
    sql(f'analyze table {table}')
def error(q, a=None):
    try: sql(q, a); return 'accepted'
    except MySQLError as e: return e.args

def relationships():
    sql('create table dishes(id int primary key, name varchar(30), price int)'); sql("insert into dishes values(1,'Masala dosa',80),(2,'Filter coffee',30)")
    sql('create table orders(id int primary key)'); sql('insert into orders values(1)')
    sql('create table order_items(id int auto_increment primary key, order_id int not null, dish_id int not null, quantity int, unit_price int, foreign key(order_id) references orders(id), foreign key(dish_id) references dishes(id))')
    sql('insert into order_items(order_id,dish_id,quantity,unit_price) values(1,1,2,80),(1,2,1,30)')
    live = 'select sum(i.quantity*d.price) from order_items i join dishes d on d.id=i.dish_id'
    print('  bill before the price change:', one(live)); sql('update dishes set price=100 where id=1')
    print('  the same old bill after it: from the menu', one(live), '| from the copied price', one('select sum(quantity*unit_price) from order_items'))
    print('  an item for an order that does not exist:', error('insert into order_items(order_id,dish_id,quantity,unit_price) values(99,1,1,80)'))
    print('  deleting a dish that old orders use:', error('delete from dishes where id=1')[0])
    sql('create table listed(id int auto_increment primary key, dish_ids varchar(40))'); fill('listed', 'dish_ids', lambda i: f"('{random.randrange(500)},{random.randrange(500)},{random.randrange(500)}')", 200_000)
    sql('create table linked(order_id int, dish_id int, primary key(order_id,dish_id), key(dish_id))')
    for i in range(0, 200_000, 10_000): sql('insert ignore into linked values' + ','.join(f'({j},{random.randrange(500)})' for j in range(i, i+10_000) for _ in range(3)))
    print('  200,000 orders, which have dish 7? comma list', ms("select count(*) from listed where find_in_set('7',dish_ids)", n=5), '| table in the middle', ms('select count(*) from linked where dish_id=7'))

def pages():
    sql('create table orders(id int auto_increment primary key, customer_id int, created_at datetime, key k(customer_id,created_at,id))')
    fill('orders', 'customer_id,created_at', lambda i: f"(1,'2026-01-01'+interval {i*60} second)", 200_000)
    first = [r[0] for r in sql('select id from orders where customer_id=1 order by created_at desc,id desc limit 10')]; last = sql('select created_at,id from orders where id=%s', (first[-1],))[0]
    sql("insert into orders(customer_id,created_at) values(1,'2027-01-01'),(1,'2027-01-02')")
    off = [r[0] for r in sql('select id from orders where customer_id=1 order by created_at desc,id desc limit 10 offset 10')]
    cur = [r[0] for r in sql('select id from orders where customer_id=1 and (created_at,id)<(%s,%s) order by created_at desc,id desc limit 10', last)]
    print('  2 new orders between page 1 and 2: rows seen twice with offset', len(set(first) & set(off)), '| with a cursor', len(set(first) & set(cur)))
    sql('delete from orders where id in (%s,%s)', (first[0], first[1])); sql("delete from orders where created_at>='2027-01-01'")
    full = [r[0] for r in sql('select id from orders where customer_id=1 order by created_at desc,id desc limit 18')]; off = [r[0] for r in sql('select id from orders where customer_id=1 order by created_at desc,id desc limit 10 offset 10')]
    print('  2 orders deleted between page 1 and 2: rows never shown with offset', len([x for x in full if x not in first and x not in off]))
    for o in (0, 1000, 10_000, 100_000):
        at = sql(f'select created_at,id from orders where customer_id=1 order by created_at desc,id desc limit 1 offset {o}')[0]
        print(f'  after {o} rows: offset', ms(f'select id from orders where customer_id=1 order by created_at desc,id desc limit 10 offset {o}'),
              '| cursor as a pair', ms('select id from orders where customer_id=1 and (created_at,id)<(%s,%s) order by created_at desc,id desc limit 10', at, 7),
              '| cursor with OR', ms('select id from orders where customer_id=1 and (created_at<%s or (created_at=%s and id<%s)) order by created_at desc,id desc limit 10', (at[0], at[0], at[1])),
              '| cursor with created_at<= added', ms('select id from orders where customer_id=1 and created_at<=%s and (created_at<%s or id<%s) order by created_at desc,id desc limit 10', (at[0], at[0], at[1])))
    sql('create table ties(id int primary key, created_at datetime)'); sql("insert into ties values" + ','.join(f"({i},'2026-01-01'+interval {i//4} second)" for i in range(1, 41)))
    seen, at = set(), '2030-01-01'
    while rows := sql('select id,created_at from ties where created_at<%s order by created_at desc,id desc limit 10', (at,)): seen |= {r[0] for r in rows}; at = rows[-1][1]
    print('  40 rows, up to 4 in one second, cursor on time alone: shown', len(seen))
    print('  counting all pages of 200,000:', ms('select count(*) from orders where customer_id=1'))

def keys():
    n = 300_000
    for name, typ, val in [('BIGINT auto-increment', 'bigint auto_increment', None), ('random UUID, 16 bytes', 'binary(16)', 'uuid_to_bin(%s)'), ('random UUID as text', 'char(36)', '%s')]:
        sql(f'create table t(id {typ} primary key, customer_id int, amount int, note varchar(60), key(customer_id), key(amount))'); import uuid
        t = time.time()
        for i in range(0, n, 2000):
            rows = ','.join((f"({val % repr(str(uuid.uuid4()))}," if val else '(null,') + f"{random.randrange(9999)},{random.randrange(9999)},'some text that fills a row a little')" for _ in range(2000)); sql('insert into t values' + rows)
        t = time.time() - t; sql('analyze table t'); d, x = sql("select data_length,index_length from information_schema.tables where table_schema='lld' and table_name='t'")[0]
        print(f'  {n} rows, {name}: {t:.1f} s to insert, {(d+x)/1e6:.0f} MB'); sql('drop table t')
    sql('create table users(email varchar(60) primary key)'); sql('create table orders(id int auto_increment primary key, email varchar(60), key(email))')
    sql("insert into users values('asha@old.in')"); sql("insert into orders(email) values" + ','.join(["('asha@old.in')"] * 5))
    sql("update users set email='asha@new.in'"); print('  email as the key, no foreign key, email changes: orders still found', one("select count(*) from orders o join users u on u.email=o.email"), 'of 5')
    sql('create table c(id int primary key, name varchar(20))'); sql("insert into c values(1,'Asha')")
    for fk in ('', ', foreign key(c_id) references c(id)'):
        sql(f'create table o(id int auto_increment primary key, c_id int, key(c_id){fk})'); t = time.time()
        for _ in range(100): sql('insert into o(c_id) values' + ','.join(['(1)'] * 1000))
        t = time.time() - t; k = conn(False); k.cursor().execute("update c set name='Asha R' where id=1"); k3 = conn(False); c3 = k3.cursor(); c3.execute('set innodb_lock_wait_timeout=1')
        try: c3.execute('insert into o(c_id) values(1)'); w = 'goes through'
        except MySQLError as e: w = f'waits ({e.args[0]} after 1 s)'
        k.rollback(); k3.rollback(); k.close(); k3.close(); print(f"  {'with' if fk else 'no'} foreign key: 100,000 inserts {t:.1f} s | an insert while someone is changing the parent row: {w}"); sql('drop table o')
    sql('create table members(id int auto_increment primary key, email varchar(60) not null, deleted_at datetime, unique(email))'); sql("insert into members(email) values('asha@mail.in')"); sql('update members set deleted_at=now()')
    print('  deleted member signs up again, UNIQUE(email):', error("insert into members(email) values('asha@mail.in')"))
    sql('create table members2(id int auto_increment primary key, email varchar(60) not null, active tinyint default 1, unique(email,active))'); q = "insert into members2(email) values('asha@mail.in')"
    sql(q); print('  UNIQUE(email, active): second active one:', error(q)[0], end=''); sql('update members2 set active=null'); print(' | after the first is marked deleted (active = NULL):', error(q), end=''); sql('update members2 set active=null'); print(' | and a third time:', error(q))
    sql('create table types_(f float, d decimal(12,2), p bigint, day_text varchar(10), at_ts timestamp null, at_dt datetime)')
    sql("insert into types_(f,d,p) values" + ','.join(['(0.10,0.10,10)'] * 100_000)); print('  ₹0.10 added 100,000 times: FLOAT', one('select sum(f) from types_'), '| DECIMAL', one('select sum(d) from types_'), '| paise', one('select sum(p) from types_') / 100)
    sql('delete from types_'); sql("insert into types_(day_text) values('9/1/2026'),('10/1/2026'),('2/12/2025')"); print('  dates as text, sorted:', [r[0] for r in sql('select day_text from types_ order by day_text')]); sql('delete from types_')
    sql("set time_zone='+05:30'"); sql("insert into types_(at_ts,at_dt) values('2026-12-26 09:00','2026-12-26 09:00')"); sql("set time_zone='+00:00'"); print('  saved at 09:00 in India, read by a server on UTC: TIMESTAMP', *sql('select at_ts from types_')[0], '| DATETIME', *sql('select at_dt from types_')[0]); sql('set time_zone=default')

def indexes():
    def make(table, *idx):
        sql(f"create table {table}(id int auto_increment primary key, customer_id int, status varchar(10), created_at datetime, city varchar(20), note varchar(80){''.join(',' + i for i in idx)})")
    make('orders'); fill('orders', 'customer_id,status,created_at,city,note', lambda i: f"({random.randrange(2000)},'{random.choice(STATUS)}','2025-01-01'+interval {random.randrange(50_000_000)} second,'{random.choice(['Pune','Kochi','Guwahati','Indore'])}','leave it with the watchman if nobody is home')")
    q = "select * from orders where customer_id=42 and status='delivered' order by created_at desc limit 20"
    print('  500,000 orders, no index:', ms(q, n=5), plan(q))
    sql('create index a on orders(customer_id)'); sql('create index b on orders(status)'); sql('create index c on orders(created_at)'); sql('analyze table orders'); print('  one index per column:', ms(q), plan(q))
    sql('drop index a on orders'); sql('drop index b on orders'); sql('drop index c on orders'); sql('create index right_one on orders(customer_id,status,created_at)'); sql('analyze table orders'); print('  (customer_id, status, created_at):', ms(q), plan(q))
    for w in ('customer_id=42', "status='delivered'", "customer_id=42 and created_at>'2026-06-01'"):
        x = f'select * from orders where {w} limit 100000'; print(f'  same index, where {w}:', plan(x))
    s = "select * from orders where status='placed' and created_at>'2026-07-30' limit 20"; print('  same index, first column missing:', ms(s, n=5), plan(s))
    f = "select * from orders where date(created_at)='2026-03-01' and customer_id=42"; print('  a function on the column:', plan(f))
    r = "select * from orders where customer_id=42 and created_at>'2025-02-01' and status='delivered'"
    sql('drop index right_one on orders'); sql('create index wrong_order on orders(customer_id,created_at,status)'); sql('analyze table orders'); print('  (customer_id, created_at, status):', ms(q), plan(q))
    sql('drop index wrong_order on orders'); sql('update orders set customer_id=1 where id<=100000')
    def read(q, *a):
        k = conn(); c = k.cursor(); c.execute(q, a or None); c.fetchall(); c.execute("show session status like 'Handler_read%'"); n = sum(int(r[1]) for r in c.fetchall()); k.close(); return n
    big = "select * from orders where customer_id=1 and status='cancelled' order by created_at desc limit 20"; since = "select * from orders where customer_id=1 and status='cancelled' and created_at>'2025-06-01' order by note limit 20"
    for name, ix in (('one per column', ['(customer_id)', '(status)', '(created_at)']), ('(customer_id, created_at, status)', ['(customer_id,created_at,status)']), ('(customer_id, status, created_at)', ['(customer_id,status,created_at)'])):
        for i, x in enumerate(ix): sql(f'create index z{i} on orders{x}')
        sql('analyze table orders'); print(f'  a customer with 100,000 orders, {name}: newest 20 cancelled', ms(big, n=7), 'rows read', read(big), '| all cancelled since June', ms(since, n=7), 'rows read', read(since))
        for i, x in enumerate(ix): sql(f'drop index z{i} on orders')
    sql('create index d on orders(created_at)'); sql('analyze table orders')
    for w in ("date(created_at)='2026-03-01'", "created_at>='2026-03-01' and created_at<'2026-03-02'"): x = f'select * from orders where {w}'; print(f'  index on created_at, where {w}:', ms(x, n=5), plan(x))
    for k in (0, 1, 5):
        make('w', *['key(customer_id)', 'key(status)', 'key(created_at)', 'key(city)', 'key(note)'][:k]); t = time.time()
        for i in range(0, 100_000, 1000): sql('insert into w(customer_id,status,created_at,city,note) values' + ','.join(f"({random.randrange(2000)},'placed','2025-01-01'+interval {random.randrange(50_000_000)} second,'Pune','n{random.random()}')" for _ in range(1000)))
        print(f'  100,000 inserts with {k} extra indexes: {time.time()-t:.1f} s'); sql('drop table w')

def copies():
    sql('create table customers(id int primary key, name varchar(30), city varchar(20))'); fill('customers', 'id,name,city', lambda i: f"({i},'Customer {i}','{random.choice(['Pune','Kochi','Guwahati','Indore'])}')", 100_000)
    sql('create table orders(id int auto_increment primary key, customer_id int, amount int, created_at datetime, customer_city varchar(20), key(created_at), key(customer_id), key(customer_city))')
    fill('orders', 'customer_id,amount,created_at', lambda i: f"({random.randrange(100_000)},{random.randrange(100,5000)},'2025-01-01'+interval {i*60} second)")
    sql('update orders o join customers c on c.id=o.customer_id set o.customer_city=c.city'); sql('analyze table orders')
    print('  latest 20 orders with the name: join', ms('select o.id,o.amount,c.name from orders o join customers c on c.id=o.customer_id order by o.created_at desc limit 20'), '| no join', ms('select id,amount,customer_city from orders order by created_at desc limit 20'))
    print('  orders from Pune: join', ms("select count(*) from orders o join customers c on c.id=o.customer_id where c.city='Pune'", n=5), '| copied city', ms("select count(*) from orders where customer_city='Pune'", n=5))
    sql("update customers set city='Pune' where id=42"); sql("insert into orders(customer_id,amount,created_at,customer_city) values(42,100,now(),'Pune')"); sql("update orders set customer_city='Pune' where customer_id=42")
    sql("update customers set city='Kochi' where id=42"); print('  she moves from Pune to Kochi, only one table is updated: customers says', one('select city from customers where id=42'), '| orders says', [r[0] for r in sql('select distinct customer_city from orders where customer_id=42')])

def json_():
    sql('create table products(id int auto_increment primary key, name varchar(30), color varchar(12), details json, key(color))'); C = ['red', 'blue', 'green', 'maroon', 'white', 'black', 'yellow', 'pink', 'mustard', 'teal']
    fill('products', 'name,color,details', lambda i: (lambda c: f"('Product {i}','{c}','{{\"color\":\"{c}\",\"fabric\":\"cotton\",\"size\":\"M\",\"wash\":\"cold\"}}')")(random.choice(C)), 300_000, 5000)
    print("  300,000 products, find 20 rare matches. In JSON:", ms("select count(*) from products where details->>'$.color'='teal'", n=5), plan("select count(*) from products where details->>'$.color'='teal'"), '| in a column:', ms("select count(*) from products where color='teal'", n=5), plan("select count(*) from products where color='teal'"))
    print('  one page of 20 by color: JSON', ms("select id from products where details->>'$.color'='teal' and name like 'Product 29%' limit 20", n=5), '| column', ms("select id from products where color='teal' limit 20"))
    print('  misspelled field:', error("insert into products(name,details) values('Kurta','{\"colour\":\"red\"}')"), '| a number where you expect text:', error("insert into products(name,details) values('Kurta','{\"color\":7}')"))
    sql('create table prefs(id int primary key, p json)')
    def whole(k, c, i):
        c.execute('select p from prefs where id=1'); d = json.loads(c.fetchone()[0]); d[f'k{i}'] = i; c.execute('update prefs set p=%s where id=1', (json.dumps(d),))
    def part(k, c, i): c.execute(f"update prefs set p=json_set(p,'$.k{i}',%s) where id=1", (i,))
    for name, w in (('read, change, write back', whole), ('JSON_SET in the database', part)):
        r = []
        for _ in range(3): sql("replace into prefs values(1,'{}')"); together(50, w); r.append(one('select json_length(p) from prefs'))
        print(f'  50 people each save one setting, {name}: settings kept', r)

def stores():
    sql('create table orders(id int auto_increment primary key, customer_id int, restaurant_id int, created_at datetime, amount int)')
    sql('create table by_customer(customer_id int, created_at datetime, id int, restaurant_id int, amount int, primary key(customer_id,created_at,id))')
    rows = [(random.randrange(50_000), random.randrange(2000), i) for i in range(N)]
    for i in range(0, N, 10_000): sql('insert into by_customer values' + ','.join(f"({c},'2025-01-01'+interval {j*60} second,{j},{r},250)" for c, r, j in rows[i:i+10_000]))
    sql('analyze table by_customer'); print('  table built for "by customer": that question', ms('select * from by_customer where customer_id=42 order by created_at desc limit 20'), '| "by restaurant"', ms('select * from by_customer where restaurant_id=42 order by created_at desc limit 20', n=5), plan('select * from by_customer where restaurant_id=42'))
    sql('create table by_restaurant(restaurant_id int, created_at datetime, id int, customer_id int, amount int, primary key(restaurant_id,created_at,id))'); sql('insert into by_restaurant select restaurant_id,created_at,id,customer_id,amount from by_customer'); sql('analyze table by_restaurant')
    print('  with a second copy built for it:', ms('select * from by_restaurant where restaurant_id=42 order by created_at desc limit 20'))

def money():
    sql('create table entries(id int auto_increment primary key, account_id int, amount bigint, key(account_id,amount))'); fill('entries', 'account_id,amount', lambda i: f'({1 if i % 2 else random.randrange(2, 5000)},{random.randrange(-9999, 10_000)})', 1_000_000)
    print('  adding up 500,000 entries of one account:', ms('select sum(amount) from entries where account_id=1', n=5), '| about 100 entries:', ms('select sum(amount) from entries where account_id=77')); wipe()
    sql('create table accounts(id int primary key, balance bigint)'); sql('create table entries(id int auto_increment primary key, transfer_id int, account_id int, amount bigint)')
    def separate(k, c, i):
        c.execute('update accounts set balance=balance+100 where id=1')
        if i % 5 == 0: return 'stopped'
        c.execute('insert into entries(transfer_id,account_id,amount) values(%s,1,100)', (i,)); return 'ok'
    def together_(k, c, i):
        c.execute('update accounts set balance=balance+100 where id=1')
        if i % 5 == 0: k.rollback(); return 'stopped'
        c.execute('insert into entries(transfer_id,account_id,amount) values(%s,1,100)', (i,)); k.commit(); return 'ok'
    for name, w, auto in (('saved separately', separate, True), ('in one transaction', together_, False)):
        sql('replace into accounts values(1,0)'); sql('delete from entries'); r = together(50, w, auto); print(f'  50 deposits of ₹1, 10 stop halfway, balance and entry {name}:', tally(r), 'balance', one('select balance from accounts')/100, 'entries say', one('select coalesce(sum(amount),0) from entries')/100)
    sql('delete from entries'); sql('insert into entries(transfer_id,account_id,amount) values(1,1,-5000),(1,2,5000),(2,2,-1200),(2,3,1200)'); print('  every transfer has two sides, so all entries add up to', one('select sum(amount) from entries')); sql('delete from entries where id=(select x from (select max(id) x from entries) t)'); print('  lose one side, and the total shows it:', one('select sum(amount) from entries'), '| which transfer:', sql('select transfer_id from entries group by transfer_id having sum(amount)<>0'))
    def spend(k, c, i): return 'paid' if c.execute('update accounts set balance=balance-30000 where id=1 and balance>=30000') else 'refused'
    sql('replace into accounts values(1,100000)'); print('  ₹1,000 in the account, 50 payments of ₹300 at once:', tally(together(50, spend)), 'left', one('select balance from accounts')/100)

def holds():
    sql('create table berths(id int primary key, held_by int, held_until datetime(3), sold tinyint default 0)')
    def take(k, c, i): return 'got it' if c.execute('update berths set held_by=%s, held_until=now(3)+interval 10 minute where id=7 and sold=0 and (held_until is null or held_until<now(3))', (i,)) else 'taken'
    for name, until in (('free', 'null'), ('hold ran out a second ago, no job has run', 'now(3)-interval 1 second'), ('held for another minute', 'now(3)+interval 1 minute')):
        r = []
        for _ in range(3): sql(f'replace into berths values(7,999,{until},0)'); r.append(tally(together(50, take)))
        print(f'  50 people want berth 7, {name}:', r)
    sql('create table stock(id int primary key, free int)'); sql('create table holds(id int auto_increment primary key, qty int, status varchar(10), expires_at datetime(3))')
    def hold(k, c, i):
        if not c.execute('update stock set free=free-2 where id=1 and free>=2'): k.rollback(); return 'full'
        c.execute("insert into holds(qty,status,expires_at) values(2,'held',now(3)+interval 10 minute)"); k.commit(); return 'held 2'
    def free(careful):
        def go(k, c, i):
            c.execute("select id,qty from holds where status='held' and expires_at<now(3)"); rows = c.fetchall(); k.commit()
            time.sleep(.01)
            for h, qty in rows:
                n = c.execute("update holds set status='expired' where id=%s" + (" and status='held'" if careful else ''), (h,))
                if n or not careful: c.execute('update stock set free=free+%s where id=1', (qty,))
                k.commit()
        return go
    for name, careful in (('without looking at the status', False), ('only if it is still held', True)):
        r = []
        for _ in range(3):
            sql('replace into stock values(1,80)'); sql('delete from holds'); sql("insert into holds(qty,status,expires_at) values" + ','.join(["(2,'held',now(3)-interval 1 second)"] * 10)); together(3, free(careful), False); r.append(one('select free from stock'))
        print(f'  100 slots, 10 old holds of 2, three jobs free them, {name}: free', r)
    sql('delete from holds'); sql('replace into stock values(1,100)'); print('  100 tiffin slots, 80 people hold 2 each:', tally(together(80, hold, False)), 'free', one('select free from stock'))

TAKE = "update berths set status='held', hold_id=%s, held_until=now()+interval 10 minute where journey_id=5 and berth_no=7 and (status='free' or (status='held' and held_until<now()))"
CONFIRM = "update berths set status='sold', hold_id=501 where journey_id=5 and berth_no=7 and (status='free' or (status='held' and hold_id=501))"
TIDY = "update berths set status='free', hold_id=null, held_until=null where status='held' and held_until<now()"
def tie():
    sql("create table berths(journey_id int, berth_no int, status varchar(6) default 'free', hold_id int, held_until datetime, primary key(journey_id,berth_no))"); sql("insert into berths values(5,7,'free',null,null)")
    old = "update berths set status='held', hold_id=501, held_until=now()-interval 1 second"
    sql(old); sql(TIDY); print('  late payment after the job tidied up: asking only "is it still mine?" changes', sql("update berths set status='sold' where journey_id=5 and berth_no=7 and status='held' and hold_id=501"), 'rows, berth', one('select status from berths'), '| also accepting a free berth changes', sql(CONFIRM))
    def go(k, c, i):
        if i == 2: c.execute(TIDY); return ''
        if i == 1: return 'next person got it' if c.execute(TAKE, (502,)) else 'next person refused'
        return 'payer got it' if c.execute(CONFIRM) else 'payer refunded'
    res, wrong = [], 0
    for _ in range(300):
        sql(old); r = together(3, go); res.append(' + '.join(sorted(filter(None, r)))); wrong += one('select status from berths') == 'free'
    print('  late payment, next person and the tidying job at the same moment, 300 times:', tally(res), '| berth left empty', wrong)

def tree():
    sql('create table categories(id bigint auto_increment primary key, name varchar(60) not null, parent_id bigint, foreign key(parent_id) references categories(id))'); sql("insert into categories values(1,'Food',null),(2,'Sweets',1),(3,'Laddu',2),(4,'Clothes',null)")
    print('  everything under Food:', [r[0] for r in sql('with recursive t as (select id,name from categories where id=1 union all select c.id,c.name from categories c join t on c.parent_id=t.id) select name from t')])

def counts():
    sql('create table users(id int primary key, unread int not null default 0)'); sql('create table alerts(id bigint auto_increment primary key, user_id int, is_read tinyint default 0, body varchar(100), key(user_id,is_read))')
    fill('alerts', 'user_id,is_read,body', lambda i: f"({1 if i < 100_000 else random.randrange(2, 5000)},{0 if i < 100_000 else random.randrange(2)},'your order is on the way')", 300_000); sql('insert into users select user_id,sum(is_read=0) from alerts group by user_id')
    print('  unread for someone with 100,000: count them', ms('select count(*) from alerts where user_id=1 and is_read=0'), '| stored number', ms('select unread from users where id=1'), '| for someone with about 20:', ms('select count(*) from alerts where user_id=77 and is_read=0'))
    sql('update users set unread=0'); sql('delete from alerts'); sql("insert into alerts(user_id,body) values(1,'x')"); sql('update users set unread=1 where id=1')
    def plain(k, c, i): c.execute('update alerts set is_read=1 where id=%s', (top,)); c.execute('update users set unread=unread-1 where id=1')
    def careful(k, c, i):
        if c.execute('update alerts set is_read=1 where id=%s and is_read=0', (top,)): c.execute('update users set unread=unread-1 where id=1')
        k.commit()
    top = one('select max(id) from alerts'); together(5, plain); a = one('select unread from users where id=1'); sql('update alerts set is_read=0'); sql('update users set unread=1 where id=1'); together(5, careful, False)
    print('  one alert, marked as read 5 times: number after subtracting each time', a, '| only if it really changed', one('select unread from users where id=1'))

def writes():
    sql('create table alerts(id bigint auto_increment primary key, user_id int, created_at datetime default now(), body varchar(200), key(user_id,created_at,id))'); r = []
    def w(k, c, i):
        n, end = 0, time.time() + 5
        while time.time() < end: c.execute('insert into alerts(user_id,body) values(%s,%s)', (random.randrange(10**6), 'x' * 120)); n += 1
        return n
    for _ in range(3): r.append(sum(together(16, w)) // 5)
    n = one('select count(*) from alerts'); fill('alerts', 'user_id,created_at,body', lambda i: f"({random.randrange(10**6)},'2026-01-01'+interval {i} second,'{'x'*120}')", 1_000_000)
    size = sum(sql("select data_length,index_length from information_schema.tables where table_schema='lld' and table_name='alerts'")[0]) / one('select count(*) from alerts')
    print('  one row at a time, each saved to disk, 16 connections: rows a second', r, f'| {size:.0f} bytes a row with its index, so 5 crore a day for a year is {size*5e7*365/1e12:.1f} TB')

def several():
    sql('create table orders(id int auto_increment primary key, customer_id int, status varchar(10), created_at datetime, phone varchar(12), key a(customer_id,status,created_at))'); fill('orders', 'customer_id,status,created_at,phone', lambda i: f"({random.randrange(2000)},'{random.choice(STATUS)}','2025-01-01'+interval {i*60} second,'98{i:08d}')")
    i = "select * from orders where customer_id=42 and status in ('placed','shipped') order by created_at desc limit 20"; print('  IN on the second column:', ms(i), plan(i))
    o = "select * from orders where customer_id=42 or phone='9800000042'"; print('  OR, with an index on one side:', ms(o, n=5), plan(o)); sql('create index p on orders(phone)'); print('  OR, with an index on each side:', ms(o), plan(o))

def nomoney():
    sql('create table requests(idem_key varchar(64) primary key, reply varchar(40))'); sql('create table accounts(user_id int primary key, balance int)'); sql('insert into accounts values(42,100)')
    k = conn(False); c = k.cursor(); c.execute("insert into requests values('k',null)"); n = c.execute('update accounts set balance=balance-200000 where user_id=42 and balance>=200000'); print('  charge ₹2,000 with ₹1 in the account: rows changed', n, '- so "paid" may only be saved after looking at this number')
    def rep(): 
        t = time.time(); e = error("insert into requests values('k',null)"); print(f'  a repeat while the first is working waits {time.time()-t:.1f} s, then gets', e[0], 'and can read the reply', one("select reply from requests where idem_key='k'"))
    th = threading.Thread(target=rep); th.start(); time.sleep(1); c.execute("update requests set reply='not enough money' where idem_key='k'"); k.commit(); th.join()

def order():
    for rnd in range(3):
        sql('create table orders(id int auto_increment primary key, customer_id int, status varchar(10), created_at datetime, city varchar(20), note varchar(80))')
        fill('orders','customer_id,status,created_at,city,note',lambda i:f"({random.randrange(2000)},'{random.choice(STATUS)}','2025-01-01'+interval {random.randrange(50_000_000)} second,'Pune','leave it with the watchman if nobody is home')")
        sql('update orders set customer_id=1 where id<=100000')
        w="customer_id=1 and status='cancelled' and created_at>'2025-06-01'"
        print('  matches',one(f'select count(*) from orders where {w}'),'customer since June',one("select count(*) from orders where customer_id=1 and created_at>'2025-06-01'"))
        for ix in ('(customer_id,status,created_at)','(customer_id,created_at,status)'):
            sql(f'create index z on orders{ix}'); sql('analyze table orders')
            for name,q in (('all columns',f'select * from orders where {w} order by note limit 20'),('count only',f'select count(*) from orders where {w}')):
                e=sql('explain '+q)[0]; f=q.replace('from orders','from orders force index(z)'); print('  ',ix,name,'| chosen:',e[4],e[6],'rows',e[9],ms(q,n=9),'| with the index:',ms(f,n=9))
            sql('drop index z on orders')
        wipe()

def odd():
    sql('create table orders(id int auto_increment primary key, customer_id int, status varchar(10), created_at datetime, phone varchar(12), note varchar(80), key a(customer_id,status,created_at), key s(status), key p(phone))')
    fill('orders', 'customer_id,status,created_at,phone,note', lambda i: f"({random.randrange(2000)},'{random.choice(STATUS)}','2025-01-01'+interval {i*60} second,'98{i:08d}','leave it with the watchman if nobody is home')")
    print("  where status='placed', only the three-column index:", plan("select * from orders ignore index(s) where status='placed'"))
    print('  phone is text, compared with a number:', plan('select * from orders where phone=9800000042'), '| with text:', plan("select * from orders where phone='9800000042'"))
    print("  'delivered' is most rows. MySQL chooses:", plan("select * from orders ignore index(a) where status='delivered'"), ms("select count(note) from orders ignore index(a,s) where status='delivered'", n=5), '| made to use the index on status:', ms("select count(note) from orders force index(s) where status='delivered'", n=5))
    sql('create index n on orders(note)'); sql('analyze table orders'); print("  like '%home':", plan("select * from orders where note like '%home'"), '| 0.1+0.2 in a double:', one('select 0.1e0+0.2e0'))

def retries():
    sql('create table accounts(id int primary key, balance int)'); sql('create table done_keys(k varchar(40) primary key)')
    def pay(order):
        def go(k, c, i):
            die = i == 0
            def work(): c.execute('update accounts set balance=balance-100 where id=1')
            if order == 'work, then key':
                c.execute("select count(*) from done_keys where k='pay-1'")
                if c.fetchone()[0]: return 'repeat'
                work()
                if die: return 'stopped'
                c.execute("insert ignore into done_keys values('pay-1')"); return 'charged'
            if order == 'key, then work':
                if not c.execute("insert ignore into done_keys values('pay-1')"): return 'repeat'
                if die or crash_first: return 'stopped'
                work(); return 'charged'
            try: c.execute("insert into done_keys values('pay-1')")
            except pymysql.err.IntegrityError: k.rollback(); return 'repeat'
            if die: k.rollback(); return 'stopped'
            work(); k.commit(); return 'charged'
        return go
    for order, auto in (('work, then key', True), ('key, then work', True), ('both in one transaction', False)):
        for crash_first in ([False, True] if order == 'key, then work' else [False]):
            r = []
            for _ in range(3):
                sql('replace into accounts values(1,1000)'); sql('delete from done_keys'); a = together(5, pay(order), auto); b = together(1, lambda k, c, i: pay(order)(k, c, 9) if not crash_first else ('repeat' if one("select count(*) from done_keys") else 'charged'), auto)
                r.append((1000 - one('select balance from accounts')) // 100)
            print(f'  one payment, sent 5 times at once and once later, one try stops halfway, {order}{" (the first one in is the one that stops)" if crash_first else ""}: charged', r, 'times')
    wipe()
    sql("create table orders(id int primary key)"); sql('create table outbox(id int auto_increment primary key, order_id int, sent tinyint default 0)'); k2 = pymysql.connect(autocommit=True, **{**run.CFG, 'database': 'lld_stock'}); c2 = k2.cursor()
    for name in ('told directly', 'through an outbox'):
        sql('delete from orders'); sql('delete from outbox'); c2.execute('drop table if exists got'); c2.execute('create table got(id int auto_increment primary key, order_id int)'); random.seed(3)
        for o in range(1, 101):
            stop = random.random() < .2; k = conn(False); c = k.cursor(); c.execute('insert into orders values(%s)', (o,))
            if name == 'through an outbox': c.execute('insert into outbox(order_id) values(%s)', (o,))
            k.commit(); k.close()
            if name == 'told directly' and not stop: c2.execute('insert into got(order_id) values(%s)', (o,))
        if name == 'through an outbox':
            for i, o in sql('select id,order_id from outbox where sent=0'):
                c2.execute('insert into got(order_id) values(%s)', (o,))
                if random.random() < .2: continue   # sent, but it stopped before noting that
                sql('update outbox set sent=1 where id=%s', (i,))
            for i, o in sql('select id,order_id from outbox where sent=0'): c2.execute('insert into got(order_id) values(%s)', (o,)); sql('update outbox set sent=1 where id=%s', (i,))
        c2.execute('select count(distinct order_id),count(*) from got'); a, b = c2.fetchone(); print(f'  100 orders, about 20 stops, kitchen {name}: it heard about {a}, and got {b} messages')
    c2.execute('drop table got')

def api():
    from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer; import urllib.request, urllib.error
    sql('create table bookings(id int auto_increment primary key, request_id varchar(20) unique, seat int)')
    class H(BaseHTTPRequestHandler):
        def log_message(self, *a): pass
        def do_POST(self):
            b = json.loads(self.rfile.read(int(self.headers['Content-Length']))); k = conn(); c = k.cursor()
            try: c.execute('insert into bookings(request_id,seat) values(%s,%s)', (b.get('id'), b['seat'])); n, code = c.lastrowid, 201
            except pymysql.err.IntegrityError: c.execute('select id from bookings where request_id=%s', (b['id'],)); n, code = c.fetchone()[0], 200
            time.sleep(b.get('slow', 0))
            try: self.send_response(code); self.end_headers(); self.wfile.write(json.dumps({'booking': n}).encode())
            except OSError: pass
    srv = ThreadingHTTPServer(('127.0.0.1', 0), H); threading.Thread(target=srv.serve_forever, daemon=True).start()
    def post(body, wait):
        try: r = urllib.request.urlopen(urllib.request.Request(f'http://127.0.0.1:{srv.server_port}', json.dumps(body).encode()), timeout=wait); return r.status, json.load(r)
        except (TimeoutError, urllib.error.URLError): return 'timed out'
    for name, extra in (('no request id', {}), ('with a request id', {'id': 'r-1'})):
        sql('delete from bookings'); a = post({'seat': 7, 'slow': 1.5, **extra}, .5); time.sleep(1.5); saved = one('select count(*) from bookings'); b = post({'seat': 7, **extra}, 3); print(f'  the app gives up after 0.5 s, {name}: it saw "{a}", saved anyway: {saved}, sends again: {b}, bookings now {one("select count(*) from bookings")}')
    srv.shutdown()

ALL = dict(api=api, relationships=relationships, pages=pages, keys=keys, indexes=indexes, copies=copies, json=json_, stores=stores, money=money, holds=holds, tie=tie, tree=tree, counts=counts, writes=writes, several=several, nomoney=nomoney, order=order, odd=odd, retries=retries)
if __name__ == '__main__':
    if sql('show tables'): sys.exit('The database `lld` already has tables. Use an empty one.')
    print('MySQL', *sql('select version(),@@transaction_isolation')[0])
    for name in sys.argv[1:] or ALL:
        print(name)
        try: ALL[name]()
        finally: wipe_fk = sql('set foreign_key_checks=0'); wipe(); sql('set foreign_key_checks=1')
