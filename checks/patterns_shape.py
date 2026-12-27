"""P1, P2, P4, P11 and P12. Run them through patterns.py."""
import random, threading, time
from pymysql.err import MySQLError, IntegrityError
from run import sql, one, conn, together, tally
from topics import error, fill, ms, plan

def reads(q, a=None):
    k = conn(); c = k.cursor(); c.execute(q, a); c.fetchall(); c.execute("show session status like 'Handler_read%'"); n = sum(int(r[1]) for r in c.fetchall()); k.close(); return n

def p11():
    sql('create table flats(id int auto_increment primary key, city varchar(12), rent int, rooms int, pets tinyint, created_at datetime, key newest(city,created_at,id))')
    fill('flats', 'city,rent,rooms,pets,created_at', lambda i: f"('Kochi',{random.randrange(8,60)*500},{random.randrange(1,5)},{int(random.random()<.01)},'2025-01-01'+interval {i*2} minute)", 200_000)
    def walk(how, change):
        seen, at, n = [], None, 0
        while n < 10:
            if how == 'offset': rows = sql(f"select id,created_at from flats where city='Kochi' order by created_at desc,id desc limit 20 offset {n*20}")
            else: rows = sql("select id,created_at from flats where city='Kochi'" + (' and created_at<=%s and (created_at<%s or id<%s)' if at else '') + ' order by created_at desc,id desc limit 20', (at[1], at[1], at[0]) if at else None)
            seen += [r[0] for r in rows]; at = rows[-1]; n += 1; change(n)
        return seen
    new = lambda n: sql("insert into flats(city,rent,rooms,created_at) values('Kochi',9000,2,'2026-06-01'+interval %s minute)", (n,))
    gone = lambda n: sql("delete from flats where city='Kochi' order by created_at desc limit 2")
    for how in ('offset', 'cursor'):
        a = walk(how, new); before = [r[0] for r in sql("select id from flats where city='Kochi' order by created_at desc,id desc limit 230")]; b = walk(how, gone); top = before[:before.index(b[-1])+1]; dead = {x for x in before} - {r[0] for r in sql('select id from flats where id in (%s)' % ','.join(map(str, before)))}
        print(f'  10 pages of 20, {how}. One new flat after each page: seen twice {len(a)-len(set(a))} | two removed after each page: never shown, though still there {len([x for x in top if x not in b and x not in dead])}')
    at = sql("select created_at,id from flats where city='Kochi' order by created_at desc,id desc limit 1 offset 100000")[0]; W = "select id from flats where city='Kochi' {} order by created_at desc,id desc limit 20{}"
    for name, q, a in (('offset', W.format('', ' offset 100000'), None), ('(created_at, id) < (…)', W.format('and (created_at,id)<(%s,%s)', ''), at), ('created_at <= … and (…)', W.format('and created_at<=%s and (created_at<%s or id<%s)', ''), (at[0], at[0], at[1]))): print(f'  the page after 100,000 rows, {name}: index entries read {reads(q, a)}, {ms(q, a, 5)}')
    q = "select id from flats where city='Kochi' and pets=1 order by created_at desc,id desc limit 20"; print('  with a filter that 1 in 100 passes: entries read', reads(q), ms(q), end=''); sql('create index with_pets on flats(city,pets,created_at,id)'); print(' | with pets in the index', reads(q), ms(q))
    # backwards
    fwd = [r[0] for r in sql("select id from flats where city='Kochi' order by created_at desc,id desc limit 40")]; f = sql('select created_at,id from flats where id=%s', (fwd[20],))[0]
    back = [r[0] for r in sql("select id from flats where city='Kochi' and created_at>=%s and (created_at>%s or id>%s) order by created_at,id limit 20", (f[0], f[0], f[1]))]; wrong = [r[0] for r in sql("select id from flats where city='Kochi' and created_at>=%s and (created_at>%s or id>%s) order by created_at desc,id desc limit 20", (f[0], f[0], f[1]))]
    print('  going back to page 1: flip the sign and the order, then reverse:', back[::-1] == fwd[:20], '| flip only the sign: gives the very top instead:', wrong == fwd[:20], '(the same here, as this was page 2)'); f3 = sql("select created_at,id from flats where city='Kochi' order by created_at desc,id desc limit 1 offset 100")[0]; w = [r[0] for r in sql("select id from flats where city='Kochi' and created_at>=%s and (created_at>%s or id>%s) order by created_at desc,id desc limit 20", (f3[0], f3[0], f3[1]))]; print('  from page 6, flip only the sign: do you land on page 1?', w == [r[0] for r in sql("select id from flats where city='Kochi' order by created_at desc,id desc limit 20")])
    # by rent, with some unknown
    sql('create table few(id int primary key, rent int)'); sql('insert into few values' + ','.join(f"({i},{'null' if i % 5 == 0 else (i % 7) * 1000})" for i in range(1, 41)))
    def by(expr):
        seen, at = 0, None
        while True:
            rows = sql(f'select id,{expr} r from few' + (f' where ({expr}>%s or ({expr}=%s and id>%s))' if at else '') + ' order by r,id limit 5', (at[1], at[1], at[0]) if at else None)
            if not rows: return seen
            seen += len(rows); at = rows[-1]
    print('  40 flats sorted by rent, 8 with no rent, pages of 5: shown', by('rent'), '| with coalesce(rent, 999999):', by('coalesce(rent,999999)'))

def p02():
    sql('create table batches(id int primary key, members json, joined int default 0)'); sql('create table memberships(student_id int, batch_id int, primary key(student_id,batch_id))')
    def lst(k, c, i):
        import json
        c.execute('select members from batches where id=1'); m = json.loads(c.fetchone()[0]); time.sleep(.002); c.execute('update batches set members=%s where id=1', (json.dumps(m + [i]),))
    r = []
    for _ in range(5): sql("replace into batches(id,members) values(1,'[]')"); together(50, lst); r.append(one('select json_length(members) from batches'))
    r2 = []
    for _ in range(5): sql('delete from memberships'); together(50, lambda k, c, i: c.execute('insert into memberships values(%s,1)', (i,))); r2.append(one('select count(*) from memberships'))
    print('  50 students join one batch at once. A list in one column keeps', r, '| one row each keeps', r2)
    # seats
    def join(how):
        def go(k, c, i):
            if how == 'count':
                c.execute('select count(*) from memberships where batch_id=1'); n = c.fetchone()[0]; time.sleep(.002)
                if n >= 30: k.rollback(); return 'full'
            elif not c.execute('update batches set joined=joined+1 where id=1 and joined<30'): k.rollback(); return 'full'
            try: c.execute('insert into memberships values(%s,1)', (i % 45,)); k.commit(); return 'in'
            except IntegrityError: k.rollback(); return 'already in'
        return go
    for name, how in (('count the rows, then insert', 'count'), ('a counter with a condition, in one transaction', 'counter')): sql('delete from memberships'); sql("replace into batches(id,members) values(1,'[]')"); print(f'  30 seats, 50 requests (5 of them repeats), {name}:', tally(together(50, join(how), False)), '| rows', one('select count(*) from memberships'), '| counter', one('select joined from batches'))
    # the other direction
    sql('drop table memberships'); sql('create table memberships(student_id int, batch_id int, fee int, primary key(student_id,batch_id))')
    for i in range(0, 200_000, 10_000): sql('insert ignore into memberships values' + ','.join(f'({s},{random.randrange(2000)},500)' for s in range(i, i + 10_000) for _ in range(3)))
    sql('analyze table memberships'); a, b = 'select batch_id from memberships where student_id=77', 'select student_id from memberships where batch_id=77'
    print('  6 lakh rows, key (student, batch). One student: entries read', reads(a), ms(a), '| one batch:', reads(b), ms(b, n=5), end=''); sql('create index other_way on memberships(batch_id,student_id)'); sql('analyze table memberships'); print(' | with (batch, student) too:', reads(b), ms(b), plan(b))
    # leaves and joins again
    sql('create table stays(id int auto_increment primary key, student_id int, batch_id int, joined_on date, left_on date, active tinyint default 1, unique(student_id,batch_id,active))'); J = "insert into stays(student_id,batch_id,joined_on) values(42,7,%s)"
    sql(J, ('2026-01-05',)); sql("update stays set left_on='2026-03-31', active=null"); print('  left and joined again:', error(J, ('2026-07-01',)), '| joined twice at once:', error(J, ('2026-07-01',))[0], '| in the batch on 10 May:', one("select count(*) from stays where joined_on<='2026-05-10' and (left_on is null or left_on>='2026-05-10')"), '| on 10 August:', one("select count(*) from stays where joined_on<='2026-08-10' and (left_on is null or left_on>='2026-08-10')"))
    # two middle tables in one join
    sql('create table payments(id int auto_increment primary key, student_id int, amount int)'); sql('create table s(id int primary key)'); sql('insert into s values(1)'); sql('create table m(student_id int, batch_id int, fee int)'); sql('insert into m values(1,1,1000),(1,2,1000),(1,3,1000)'); sql('insert into payments(student_id,amount) values(1,1500),(1,500)')
    print('  3 batches at ₹1,000 and payments of ₹2,000. Both joined to the student: fees, paid =', sql('select sum(m.fee),sum(p.amount) from s join m on m.student_id=s.id join payments p on p.student_id=s.id')[0], '| added up separately:', sql('select (select sum(fee) from m where student_id=s.id),(select sum(amount) from payments where student_id=s.id) from s')[0])

def p04():
    sql('create table products(id int primary key, name varchar(30), price int, tax_pct int)'); sql('insert into products values' + ','.join(f"({i},'Kurta {i}',100000,5)" for i in range(1, 101))); sql('create table orders(id int auto_increment primary key, product_id int, unit_price int, tax_pct int)')
    sql('insert into orders(product_id,unit_price,tax_pct) select 1+mod(n,100),100000,5 from (select row_number() over () n from information_schema.columns limit 1000) x'); n = one('select count(*) from orders'); sql('update products set price=120000 where id<=30'); sql('update products set tax_pct=12 where id between 21 and 50')
    print(f'  {n} old bills. 30 of 100 prices go up, and tax changes on 30. Bills that now show another total:', one('select count(*) from orders o join products p on p.id=o.product_id where p.price*(100+p.tax_pct)<>o.unit_price*(100+o.tax_pct)'), 'when they join to the product,', 0, 'when they use the copy')
    # the price moves while she is paying
    sql('drop table orders'); sql('create table orders(id int auto_increment primary key, product_id int, unit_price int, tax_pct int)'); O = 'insert into orders(product_id,unit_price,tax_pct) select id,price,tax_pct from products where id=99 and price=%s'
    print('  the page showed ₹1,000 and it still is: rows', sql(O, (100000,)), end=''); sql('update products set price=130000 where id=99'); print(' | it became ₹1,300 meanwhile: rows', sql(O, (100000,)))
    def read_then(k, c, i): c.execute('select price from products where id=99'); p = c.fetchone()[0]; time.sleep(.05); c.execute('insert into orders(product_id,unit_price) values(99,%s)', (p,))
    th = threading.Thread(target=lambda: read_then(None, conn().cursor(), 0)); th.start(); time.sleep(.02); sql('update products set price=140000 where id=99'); th.join(); print('  read the price, then insert, and it changes in between: saved', one('select unit_price from orders order by id desc limit 1'), 'while the price is', one('select price from products where id=99'))
    # refunds
    def share(total, parts):
        s = sum(parts); base = [total * p // s for p in parts]; left = total - sum(base)
        for i in sorted(range(len(parts)), key=lambda i: -(total * parts[i] % s))[:left]: base[i] += 1
        return base
    lines = [100000, 50000, 33300]; naive = [round(10000 * p / sum(lines)) for p in [100000] * 3] if False else None
    for ls in ([33333, 33333, 33334], [100000, 100000, 100000]): d = 10000; r = [round(d * p / sum(ls)) for p in ls]; print(f'  ₹100 off, over lines of {ls} paise. Rounded one by one: {r}, sum {sum(r)} | last paise given out: {share(d, ls)}, sum {sum(share(d, ls))}')
    random.seed(1); off = sum(sum(round(10000 * p / sum(ls)) for p in ls) != 10000 for ls in ([random.randrange(100, 200000) for _ in range(5)] for _ in range(1000))); good = sum(sum(share(10000, ls)) != 10000 for ls in ([random.randrange(100, 200000) for _ in range(5)] for _ in range(1000))); print('  1,000 orders of 5 lines: the rounded discounts don\'t add up in', off, '| with the leftover paise given out:', good)
    print('  refund one kurta after the price went from ₹1,000 to ₹1,200 and tax from 5% to 12%: from the product', 120000 * 112 // 10000, '| from the copy', 100000 * 105 // 10000, 'rupees')

def p12():
    sql('create table reviews(id int auto_increment primary key, shop_id int, user_id int, stars int, key(shop_id,stars))'); fill('reviews', 'shop_id,user_id,stars', lambda i: f'({1 if i < 100_000 else random.randrange(2,3000)},{i},{random.randrange(1,6)})', 300_000); sql('create table ratings(shop_id int primary key, n int not null, stars int not null, version int default 0)'); sql('insert into ratings(shop_id,n,stars) select shop_id,count(*),sum(stars) from reviews group by shop_id')
    a, b = 'select count(*),avg(stars) from reviews where shop_id=1', 'select n,stars/n from ratings where shop_id=1'; print('  a shop with 1 lakh reviews. Work it out each time: entries read', reads(a), ms(a), '| read the copy:', reads(b), ms(b))
    # a cache that runs out
    cache, built, lock = {}, [], threading.Lock()
    def view(single):
        def go(k, c, i):
            if 'v' in cache: return
            if single:
                with lock:
                    if 'v' in cache: return
                    c.execute(a); cache['v'] = c.fetchone(); built.append(1); return
            c.execute(a); v = c.fetchone(); built.append(1); cache['v'] = v
        return go
    for name, s in (('everyone rebuilds it', False), ('one rebuilds, the others wait', True)): cache.clear(); built.clear(); t = time.time(); together(50, view(s)); print(f'  a cache runs out, 50 people arrive, {name}: worked out {len(built)} times, {time.time()-t:.2f} s')
    # average only
    sql('create table avg_only(shop_id int primary key, average float, n int)'); sql('insert into avg_only values(1,4,2)')
    def rate(tx):
        def go(k, c, i): c.execute('insert into reviews(shop_id,user_id,stars) values(9999,%s,5)', (i,)); c.execute('insert into ratings(shop_id,n,stars) values(9999,1,5) on duplicate key update n=n+1, stars=stars+5'); time.sleep(.02); k.commit()
        return go
    t = time.time(); together(50, rate(True), False); print(f'  50 people review one shop at once, 20 ms of other work inside: {time.time()-t:.2f} s, copy {sql("select n,stars from ratings where shop_id=9999")[0]}, reviews {one("select count(*) from reviews where shop_id=9999")}')
    # rebuilding while people write
    def rebuild(safe):
        k = conn(False); c = k.cursor()
        if safe: c.execute('select * from ratings where shop_id=9999 for update')
        c.execute('select count(*),sum(stars) from reviews where shop_id=9999'); n, s = c.fetchone(); time.sleep(.1); c.execute('update ratings set n=%s,stars=%s where shop_id=9999', (n, s)); k.commit()
    def write():
        for i in range(10): k = conn(False); c = k.cursor(); c.execute('update ratings set n=n+1,stars=stars+4 where shop_id=9999') if order else None; c.execute('insert into reviews(shop_id,user_id,stars) values(9999,%s,4)', (1000 + i,)); None if order else c.execute('update ratings set n=n+1,stars=stars+4 where shop_id=9999'); k.commit(); time.sleep(.01)
    for name, safe, order in (('count, then write the result', False, False), ('lock the copy first, and writers change the copy first', True, True)):
        th = threading.Thread(target=write); th.start(); time.sleep(.02); rebuild(safe); th.join(); print(f'  rebuilding while 10 reviews arrive, {name}: copy says', one('select n from ratings where shop_id=9999'), '| really', one('select count(*) from reviews where shop_id=9999')); sql('update ratings set n=(select count(*) from reviews where shop_id=9999) where shop_id=9999')
    # a copy that arrives later
    sql('create table far(shop_id int primary key, n int, version int)'); sql('insert into far values(1,0,0)'); news = [(v, v) for v in range(1, 11)]; random.seed(3); random.shuffle(news)
    for v, n in news: sql('update far set n=%s,version=%s where shop_id=1', (n, v))
    w = one('select n from far'); sql('update far set n=0,version=0')
    for v, n in news: sql('update far set n=%s,version=%s where shop_id=1 and version<%s', (n, v, v))
    print('  10 pieces of news in the wrong order. Last one wins:', w, '| only a higher version:', one('select n from far'), '| right: 10')

def p01():
    sql('create table one_row(id int primary key, name varchar(30), day varchar(10), seats_left int)'); sql("insert into one_row values(1,'Morning yoga','Sunday',20)")
    together(20, lambda k, c, i: c.execute('update one_row set seats_left=seats_left-1 where id=1 and seats_left>0')); print('  one row for the class. 20 people book 3 January. Seats for 10 January:', one('select seats_left from one_row'))
    sql('create table classes(id int primary key, name varchar(30), starts time, weekday int)'); sql("insert into classes values(1,'Morning yoga','07:00',6)")
    sql("create table sessions(id int auto_increment primary key, class_id int, planned_for date, starts_at datetime, status varchar(10) default 'open', seats_left int default 20, unique(class_id,planned_for))")
    sql("insert into sessions(class_id,planned_for,starts_at) values(1,'2027-01-03','2027-01-03 07:00'),(1,'2027-01-10','2027-01-10 07:00')"); together(20, lambda k, c, i: c.execute("update sessions set seats_left=seats_left-1 where planned_for='2027-01-03' and seats_left>0")); print('  a row for each session: 3 January and 10 January have', [r[0] for r in sql('select seats_left from sessions order by planned_for')], 'left')
    JOB = 'insert into sessions(class_id,planned_for,starts_at) values' + ','.join(f"(1,'2027-01-03'+interval {w} week,timestamp('2027-01-03'+interval {w} week,'07:00'))" for w in range(8)) + ' on duplicate key update id=id'
    def job(k, c, i):
        try: c.execute(JOB); return 'ok'
        except MySQLError as e: return e.args[0]
    print('  the job that makes 8 weeks of sessions, run 5 times at once:', tally(together(5, job)), 'sessions', one('select count(*) from sessions'), '| seats on 3 January still', one("select seats_left from sessions where planned_for='2027-01-03'"))
    sql("delete from sessions where planned_for='2027-01-17'"); sql(JOB); print('  "not on 17 January". Delete the row, and the job runs again: it is', one("select status from sessions where planned_for='2027-01-17'"), end=''); sql("update sessions set status='cancelled' where planned_for='2027-01-17'"); sql(JOB); print(' | mark it cancelled, and the job runs again:', one("select status from sessions where planned_for='2027-01-17'"))
    sql("update sessions set starts_at='2027-01-23 17:00' where planned_for='2027-01-24'"); sql(JOB); print('  24 January moves to Saturday evening, then the job runs: sessions', one('select count(*) from sessions'), '| starts', one("select starts_at from sessions where planned_for='2027-01-24'"), end=''); sql('create table by_start(class_id int, starts_at datetime, unique(class_id,starts_at))'); sql("insert into by_start values(1,'2027-01-23 17:00')"); print(' | with starts_at as the unique column, the job adds the old one again:', error("insert into by_start values(1,'2027-01-24 07:00')"))
    from datetime import datetime; from zoneinfo import ZoneInfo
    for z in ('America/New_York', 'Asia/Kolkata'): print(f'  7:00 every Sunday in {z}, in UTC:', [datetime(2027, 3, d, 7, tzinfo=ZoneInfo(z)).astimezone(ZoneInfo('UTC')).strftime('%d %b %H:%M') for d in (7, 14)])
    sql('create table weekly(id int auto_increment primary key, name varchar(30), day date)'); sql("insert into weekly(name,day) values" + ','.join(f"('Morning yoga','2027-01-03'+interval {w} week)" for w in range(52))); print('  a full copy of the class for each week: rows to change when it is renamed', sql("update weekly set name='Sunrise yoga'"))
