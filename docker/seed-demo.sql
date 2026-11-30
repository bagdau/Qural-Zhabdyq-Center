-- Демо-деректер: университет мүлкі (компьютерлер, жиһаз, жабдық, шаруашылық құралдары).
-- Қайта іске қосуға болады: бар жазбалар қайталанбайды.
begin;

insert into campusasset.computers (id, name, room, building, inventory_no, status, notes) values
  ('PC-405-01',  'Компьютер №1 (оқушы)',           '405', 'Бас корпус',        'INV-0001', 'Жұмыс істейді', ''),
  ('PC-405-02',  'Компьютер №2 (оқушы)',           '405', 'Бас корпус',        'INV-0002', 'Жөндеу қажет',  'Қосқанда үнемі қайта жүктеледі'),
  ('PC-405-03',  'Компьютер №3 (оқушы)',           '405', 'Бас корпус',        'INV-0003', 'Жұмыс істейді', ''),
  ('PC-314-01',  'Оқытушы компьютері',             '314', 'Бас корпус',        'INV-0004', 'Жұмыс істейді', 'Сабақ беру үстелінде'),
  ('PC-108-01',  'Ескі компьютер',                 '108', 'Инженерлік корпус', 'INV-0005', 'Қолданыста емес', 'Есептен шығаруға ұсынылған'),
  ('SB-204-01',  'Жүйелік блок HP ProDesk',        '204', 'Бас корпус',        'INV-0006', 'Жұмыс істейді', ''),
  ('SB-204-02',  'Жүйелік блок Lenovo ThinkCentre','204', 'Бас корпус',        'INV-0007', 'Жұмыс істейді', ''),
  ('MON-204-01', 'Монитор Samsung 24"',            '204', 'Бас корпус',        'INV-0008', 'Жұмыс істейді', ''),
  ('MON-204-02', 'Монитор LG 24"',                 '204', 'Бас корпус',        'INV-0009', 'Жөндеу қажет',  'Экранда жолақтар бар'),
  ('MS-204-01',  'Тінтуір Logitech B100',          '204', 'Бас корпус',        'INV-0010', 'Жұмыс істейді', ''),
  ('KB-204-01',  'Пернетақта Logitech K120',       '204', 'Бас корпус',        'INV-0011', 'Жұмыс істейді', ''),
  ('NB-LIB-01',  'Ноутбук Lenovo IdeaPad 3',       '1-қабат оқу залы', 'Кітапхана', 'INV-0012', 'Жұмыс істейді', 'Оқырмандарға беріледі'),
  ('PRJ-405-01', 'Проектор Epson EB-X49',          '405', 'Бас корпус',        'INV-0013', 'Жұмыс істейді', ''),
  ('PRN-101-01', 'Принтер HP LaserJet Pro M404',   '101', 'Бас корпус',        'INV-0014', 'Жөндеу қажет',  'Картридж ауыстыру керек'),
  ('BRD-405-01', 'Интерактивті тақта SMART',       '405', 'Бас корпус',        'INV-0015', 'Жұмыс істейді', ''),
  ('WB-314-01',  'Маркерлік тақта',                '314', 'Бас корпус',        'INV-0016', 'Жұмыс істейді', ''),
  ('SHF-101-01', 'Кітап шкафы',                    '101', 'Бас корпус',        'INV-0017', 'Жұмыс істейді', '5 сөреден тұрады'),
  ('SHF-101-02', 'Киім шкафы',                     '101', 'Бас корпус',        'INV-0018', 'Жұмыс істейді', ''),
  ('DSK-405-01', 'Оқушы партасы',                  '405', 'Бас корпус',        'INV-0019', 'Жұмыс істейді', ''),
  ('DSK-405-02', 'Оқушы партасы',                  '405', 'Бас корпус',        'INV-0020', 'Жұмыс істейді', ''),
  ('DSK-405-03', 'Оқушы партасы',                  '405', 'Бас корпус',        'INV-0021', 'Жөндеу қажет',  'Беті сынған'),
  ('TBL-101-01', 'Оқытушы үстелі',                 '101', 'Бас корпус',        'INV-0022', 'Жұмыс істейді', ''),
  ('TBL-314-01', 'Жиналыс үстелі',                 '314', 'Бас корпус',        'INV-0023', 'Жұмыс істейді', '12 орындық'),
  ('CHR-405-01', 'Кеңсе орындығы',                 '405', 'Бас корпус',        'INV-0024', 'Жұмыс істейді', ''),
  ('AC-314-01',  'Кондиционер Midea',              '314', 'Бас корпус',        'INV-0025', 'Жұмыс істейді', ''),
  ('WTR-LIB-01', 'Су кулері',                      '1-қабат холл', 'Кітапхана', 'INV-0026', 'Жұмыс істейді', ''),
  ('FIR-101-01', 'Өрт сөндіргіш ОП-5',             '101', 'Бас корпус',        'INV-0027', 'Жұмыс істейді', 'Келесі тексеру 2027 жылы'),
  ('MOP-TECH-01','Швабра',                         'Шаруашылық бөлмесі', 'Бас корпус', 'INV-0028', 'Жұмыс істейді', ''),
  ('BKT-TECH-01','Тазалау шелегі',                 'Шаруашылық бөлмесі', 'Бас корпус', 'INV-0029', 'Қолданыста емес', 'Түбі жарылған'),
  ('VAC-TECH-01','Шаңсорғыш Karcher WD 3',         'Шаруашылық бөлмесі', 'Бас корпус', 'INV-0030', 'Жұмыс істейді', '')
on conflict (id) do nothing;

insert into campusasset.components (computer_id, kind, model, serial_number) values
  ('PC-405-01','system','Intel Core i5-12400','SN-PC4051-S'),('PC-405-01','monitor','Samsung S24C','SN-PC4051-M'),('PC-405-01','keyboard','Logitech K120','SN-PC4051-K'),('PC-405-01','mouse','Logitech B100','SN-PC4051-T'),
  ('PC-405-02','system','Intel Core i3-10100','SN-PC4052-S'),('PC-405-02','monitor','LG 24MK430','SN-PC4052-M'),('PC-405-02','keyboard','Genius KB-110','SN-PC4052-K'),('PC-405-02','mouse','Genius DX-110','SN-PC4052-T'),
  ('PC-405-03','system','Intel Core i5-12400','SN-PC4053-S'),('PC-405-03','monitor','Samsung S24C','SN-PC4053-M'),('PC-405-03','keyboard','Logitech K120','SN-PC4053-K'),('PC-405-03','mouse','Logitech B100','SN-PC4053-T'),
  ('PC-314-01','system','Intel Core i7-12700','SN-PC3141-S'),('PC-314-01','monitor','Dell P2422H','SN-PC3141-M'),('PC-314-01','keyboard','Dell KB216','SN-PC3141-K'),('PC-314-01','mouse','Dell MS116','SN-PC3141-T'),
  ('PC-108-01','system','Intel Core 2 Duo E7500','SN-PC1081-S'),('PC-108-01','monitor','Acer V193','SN-PC1081-M'),('PC-108-01','keyboard','Logitech K100','SN-PC1081-K'),('PC-108-01','mouse','Logitech M90','SN-PC1081-T'),
  ('SB-204-01','system','HP ProDesk 400 G7 (Intel Core i5-10500)','SN-SB2041'),
  ('SB-204-02','system','Lenovo ThinkCentre M70s (Intel Core i5-11400)','SN-SB2042'),
  ('MON-204-01','monitor','Samsung S24R350','SN-MON2041'),
  ('MON-204-02','monitor','LG 24MP59G','SN-MON2042'),
  ('MS-204-01','mouse','Logitech B100','SN-MS2041'),
  ('KB-204-01','keyboard','Logitech K120','SN-KB2041'),
  ('NB-LIB-01','system','Lenovo IdeaPad 3 (AMD Ryzen 5 5500U)','SN-NB-LIB1')
on conflict (computer_id, kind) do nothing;

insert into campusasset.inspections (id, computer_id, inspector, result, note, checked_at) values
  ('demo-chk-01','PC-405-01','Қ. Болат','Сәйкес','Барлық құрылғылар орнында, жұмыс істейді', now() - interval '2 days'),
  ('demo-chk-02','PC-405-02','Қ. Болат','Ақау анықталды','Қосқанда үнемі қайта жүктеледі, қуат блогын тексеру керек', now() - interval '3 days'),
  ('demo-chk-03','PC-108-01','А. Серікқызы','Ақау анықталды','Қосылмайды, есептен шығаруға ұсынылады', now() - interval '9 days'),
  ('demo-chk-04','MON-204-02','А. Серікқызы','Ақау анықталды','Экранда тік жолақтар', now() - interval '5 days'),
  ('demo-chk-05','PRJ-405-01','Қ. Болат','Сәйкес','Лампа ресурсы жеткілікті', now() - interval '12 days'),
  ('demo-chk-06','SHF-101-01','Ә. Нұрланұлы','Сәйкес','Күйі жақсы', now() - interval '20 days'),
  ('demo-chk-07','DSK-405-03','Ә. Нұрланұлы','Ақау анықталды','Парта беті сынған, ауыстыру керек', now() - interval '6 days'),
  ('demo-chk-08','FIR-101-01','Қ. Болат','Сәйкес','Пломба бүтін, мерзімі жарамды', now() - interval '30 days'),
  ('demo-chk-09','BKT-TECH-01','А. Серікқызы','Ақау анықталды','Түбі жарылған', now() - interval '4 days'),
  ('demo-chk-10','PC-314-01','Қ. Болат','Сәйкес','', now() - interval '1 day')
on conflict (id) do nothing;

-- Корпустар, қабаттар және кабинеттер (демо): мәтін бағандарынан жасалады, қайта іске қосуға болады.
insert into campusasset.buildings (id, name)
select gen_random_uuid(), x.name
from (select distinct on (lower(name)) name from (select coalesce(nullif(btrim(building), ''), 'Корпус көрсетілмеген') as name from campusasset.computers where deleted_at is null) s order by lower(name), name) x
where not exists (select 1 from campusasset.buildings b where lower(b.name) = lower(x.name) and b.deleted_at is null);

insert into campusasset.floors (id, building_id, level, title)
select gen_random_uuid(), b.id, f.level, ''
from campusasset.buildings b
cross join (values (1), (2), (3), (4)) as f(level)
where b.name = 'Бас корпус' and b.deleted_at is null
  and not exists (select 1 from campusasset.floors x where x.building_id = b.id and x.level = f.level and x.deleted_at is null);

insert into campusasset.rooms (id, building_id, number)
select gen_random_uuid(), x.building_id, x.number
from (
  select distinct on (b.id, lower(btrim(c.room))) b.id as building_id, btrim(c.room) as number
  from campusasset.computers c
  join campusasset.buildings b on lower(b.name) = lower(coalesce(nullif(btrim(c.building), ''), 'Корпус көрсетілмеген')) and b.deleted_at is null
  where c.deleted_at is null and btrim(c.room) <> ''
  order by b.id, lower(btrim(c.room)), btrim(c.room)
) x
where not exists (select 1 from campusasset.rooms r where r.building_id = x.building_id and lower(r.number) = lower(x.number) and r.deleted_at is null);

update campusasset.rooms r set floor_id = f.id
from campusasset.buildings b, campusasset.floors f
where r.building_id = b.id and b.name = 'Бас корпус' and f.building_id = b.id and f.deleted_at is null
  and r.floor_id is null and r.deleted_at is null and r.number ~ '^[0-9]{3}$' and f.level = substr(r.number, 1, 1)::int;

update campusasset.computers c set room_id = r.id
from campusasset.rooms r
join campusasset.buildings b on b.id = r.building_id
where c.deleted_at is null and c.room_id is null
  and lower(btrim(c.room)) = lower(r.number)
  and lower(coalesce(nullif(btrim(c.building), ''), 'Корпус көрсетілмеген')) = lower(b.name);

commit;
