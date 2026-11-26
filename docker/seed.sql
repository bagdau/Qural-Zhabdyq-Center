insert into campusasset.computers (id,name,room,building,inventory_no,status,notes)
values ('TEST-PC-001','Сынақ компьютері','101','Сынақ корпус','TEST-001','Жұмыс істейді','Синтетикалық дерек')
on conflict (id) do nothing;
insert into campusasset.components (computer_id,kind,model,serial_number)
values ('TEST-PC-001','system','Сынақ процессоры','TEST-SERIAL-001'),
       ('TEST-PC-001','monitor','Сынақ мониторы','TEST-SERIAL-002'),
       ('TEST-PC-001','keyboard','Сынақ пернетақтасы','TEST-SERIAL-003'),
       ('TEST-PC-001','mouse','Сынақ тінтуірі','TEST-SERIAL-004')
on conflict (computer_id,kind) do nothing;
