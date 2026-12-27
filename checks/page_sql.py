"""Runs every SQL statement printed on the topic, pattern and problem pages. Same settings and rules as run.py.

    python3 page_sql.py        # all pages
    python3 page_sql.py 5 p6   # only these
"""
import re, sys
from pathlib import Path
from pymysql.err import MySQLError
from run import sql, wipe

ORDERS = "create table orders(id bigint auto_increment primary key, customer_id bigint default 1, user_id bigint, amount int, status varchar(12) default 'placed', created_at datetime default now())"
PRODUCTS = 'create table products(id bigint auto_increment primary key, name varchar(120), description text, version int default 7, details json)'
SETUP = {
    2: ['create table restaurants(id bigint auto_increment primary key)', 'create table orders(id bigint auto_increment primary key)'],
    4: [ORDERS],
    5: [],
    6: [ORDERS],
    7: ['create table customers(id bigint primary key, city varchar(40))', ORDERS, 'create table dishes(id bigint primary key, name varchar(60))', 'create table alerts(id bigint primary key, is_read tinyint)', 'create table users(id bigint primary key, unread int)'],
    8: [PRODUCTS, 'create table users(id bigint primary key, prefs json)', """insert into users values(42,'{"theme":"light"}')"""],
    10: ['create table accounts(id bigint primary key, balance bigint)'],
    11: ['create table stock(id int primary key, n int)', 'create table booking_seats(id int auto_increment primary key, show_id int, seat_id int)', PRODUCTS, ORDERS, 'create table customers(id int primary key, credit_limit int)'],
    12: ["create table berths(journey_id int, berth_no int, status varchar(6) default 'free', hold_id int, held_until datetime, primary key(journey_id,berth_no))"],
    13: ['create table accounts(user_id bigint primary key, balance bigint)', 'insert into accounts values(42,500000)', 'create table plans(id bigint primary key, status varchar(20))', ORDERS, 'create table outbox(id bigint auto_increment primary key, order_id bigint, message varchar(40))'],
    'p7': ['create table users(id bigint primary key, holding_until datetime(3))'],
    'p2': ['create table students(id bigint primary key)', 'create table batches(id bigint primary key, seats int, joined int)'],
    'm3': [],
    'p5': ['create table items(id bigint primary key)'],
}

bad = 0
home = Path(__file__).parent.parent
for page in sorted((home / 'topics').glob('*.md')) + sorted((home / 'patterns').glob('*.md')) + sorted((home / 'problems').glob('*.md')):
    n = int(page.name[:2]) if page.parent.name == 'topics' else f"{'p' if page.parent.name == 'patterns' else 'm'}{int(page.name[:2])}"
    if sys.argv[1:] and str(n) not in sys.argv[1:]: continue
    if sql('show tables'): sys.exit('The database `lld` already has tables. Use an empty one.')
    ran = 0
    try:
        for q in SETUP.get(n, []): sql(q)
        for block in re.findall(r'^```sql\n(.*?)^```', page.read_text(), re.S | re.M):
            for q in filter(None, (x.strip() for x in re.sub(r'--.*', '', block).split(';'))):
                if n == 8 and q.startswith('CREATE TABLE products'): sql('drop table products')
                try: sql(q); ran += 1
                except MySQLError as e: bad += 1; print(f'  {page.name}: {e.args}\n    {q[:160]}')
    finally: sql('rollback'); sql('set foreign_key_checks=0'); wipe(); sql('set foreign_key_checks=1')
    print(f'{page.parent.name}/{page.name}: {ran} statements ran')
sys.exit(bool(bad))
