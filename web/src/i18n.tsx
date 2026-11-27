import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

export type Lang = 'kk' | 'ru' | 'en';
export const langs: { code: Lang; name: string; locale: string }[] = [
  { code: 'kk', name: 'Қазақша', locale: 'kk-KZ' },
  { code: 'ru', name: 'Русский', locale: 'ru-RU' },
  { code: 'en', name: 'English', locale: 'en-GB' }
];
const storageKey = 'qz-lang';

// Әр жолда: [қазақша, русский, English]
const m: Record<string, [string, string, string]> = {
  'brand.sub': ['Университет қоры', 'Университетский фонд', 'University asset fund'],
  'loading': ['Жүктелуде…', 'Загрузка…', 'Loading…'],
  'close': ['Жабу', 'Закрыть', 'Close'],
  'save': ['Сақтау', 'Сохранить', 'Save'],
  'delete': ['Өшіру', 'Удалить', 'Delete'],
  'apply': ['Қолдану', 'Применить', 'Apply'],
  'clear': ['Тазарту', 'Сбросить', 'Clear'],
  'back': ['Артқа', 'Назад', 'Back'],
  'language': ['Тіл', 'Язык', 'Language'],
  'print.assets': ['Жабдықтарды басып шығару', 'Печать оборудования', 'Print equipment'],
  'print.journal': ['Журналды басып шығару', 'Печать журнала', 'Print log'],
  'print.qr': ['QR басып шығару', 'Печать QR', 'Print QR'],
  'print.assetsTitle': ['Жабдықтар тізімі', 'Список оборудования', 'Equipment list'],
  'print.journalTitle': ['Тексеру журналы', 'Журнал проверок', 'Check log'],
  'print.checkedAt': ['Тексеру күні', 'Дата проверки', 'Check date'],
  'print.qrTitle': ['Жабдықтың QR-жапсырмасы', 'QR-наклейка оборудования', 'Equipment QR label'],
  'print.count': ['Жазбалар: {n}', 'Записей: {n}', 'Entries: {n}'],
  'print.qrLoadFailed': ['QR-код жүктелмеді.', 'Не удалось загрузить QR-код.', 'Could not load the QR code.'],
  'print.failed': ['Басып шығару мүмкін болмады: {e}', 'Не удалось распечатать: {e}', 'Could not print: {e}'],

  'nav.inventory': ['Инвентаризация', 'Инвентаризация', 'Inventory'],
  'nav.assets': ['Жабдықтар тізімі', 'Список оборудования', 'Equipment list'],
  'nav.assetsShort': ['Жабдықтар', 'Оборудование', 'Equipment'],
  'nav.scanner': ['Сканерлеу', 'Сканирование', 'Scan'],
  'nav.journal': ['Тексеру журналы', 'Журнал проверок', 'Check log'],
  'nav.planning': ['Тексеру жоспары', 'План проверок', 'Check plan'],
  'nav.planningShort': ['Жоспар', 'План', 'Plan'],
  'nav.workspace': ['Жұмыс орны', 'Рабочий стол', 'Workspace'],
  'nav.workspaceShort': ['Басты бет', 'Главная', 'Home'],
  'nav.accounts': ['Пайдаланушылар', 'Пользователи', 'Users'],
  'nav.admin': ['Әкімшілік панель', 'Панель администратора', 'Admin panel'],
  'nav.adminShort': ['Басқару', 'Управление', 'Manage'],
  'nav.main': ['Негізгі мәзір', 'Главное меню', 'Main menu'],

  'login.title': ['Жүйеге кіру', 'Вход в систему', 'Sign in'],
  'login.lead': ['Университет жабдықтарын есепке алу жүйесі. Паспорттар мен журналды ашу үшін тіркелгіңізбен кіріңіз.', 'Система учёта университетского оборудования. Войдите, чтобы открыть паспорта и журнал.', 'University equipment tracking. Sign in to open passports and the check log.'],
  'login.email': ['Электрондық пошта', 'Электронная почта', 'Email'],
  'login.password': ['Құпиясөз', 'Пароль', 'Password'],
  'login.submit': ['Жүйеге кіру', 'Войти', 'Sign in'],
  'login.foot': ['Университеттің ресми жабдықтарды есепке алу жүйесі', 'Официальная система учёта оборудования университета', 'Official university equipment tracking system'],
  'recovery.forgot': ['Құпиясөзді ұмыттыңыз ба?', 'Забыли пароль?', 'Forgot password?'],
  'recovery.title': ['Кіруді қалпына келтіру', 'Восстановить доступ', 'Recover access'],
  'recovery.codeTitle': ['Поштадағы код', 'Код из письма', 'Email code'],
  'recovery.passwordTitle': ['Жаңа құпиясөз', 'Новый пароль', 'New password'],
  'recovery.step': ['{n} / 3 қадам', 'Шаг {n} из 3', 'Step {n} of 3'],
  'recovery.lead.email': ['Жұмыс поштаңызды енгізіңіз. Егер тіркелгі бар болса, бір реттік код жіберіледі.', 'Введите рабочую почту. Если учётная запись есть, придёт одноразовый код.', 'Enter your work email. If an account exists, a one-time code will be sent.'],
  'recovery.lead.code': ['Поштаға келген бір реттік кодты енгізіңіз.', 'Введите одноразовый код из письма.', 'Enter the one-time code from the email.'],
  'recovery.lead.password': ['Тіркелгіңізге жаңа құпиясөз орнатыңыз.', 'Установите новый пароль для учётной записи.', 'Set a new password for your account.'],
  'recovery.codeSent': ['Егер тіркелгі бар болса, поштаға код жіберілді.', 'Если учётная запись есть, код отправлен на почту.', 'If the account exists, a code has been emailed.'],
  'recovery.codeAccepted': ['Код расталды. Жаңа құпиясөзді енгізіңіз.', 'Код подтверждён. Введите новый пароль.', 'Code verified. Enter a new password.'],
  'recovery.changed': ['Құпиясөз өзгерді. Жүйеге кіріңіз.', 'Пароль изменён. Войдите в систему.', 'Password changed. Sign in.'],
  'recovery.wait': ['Күтіңіз…', 'Подождите…', 'Please wait…'],
  'recovery.sendCode': ['Кодты жіберу', 'Отправить код', 'Send code'],
  'recovery.code': ['Бір реттік код', 'Одноразовый код', 'One-time code'],
  'recovery.verify': ['Кодты растау', 'Подтвердить код', 'Verify code'],
  'recovery.sendAgain': ['Кодты қайта жіберу', 'Отправить код ещё раз', 'Send another code'],
  'recovery.newPassword': ['Жаңа құпиясөз', 'Новый пароль', 'New password'],
  'recovery.repeatPassword': ['Құпиясөзді қайталаңыз', 'Повторите пароль', 'Repeat password'],
  'recovery.change': ['Құпиясөзді өзгерту', 'Изменить пароль', 'Change password'],
  'recovery.backLogin': ['Кіруге қайту', 'Вернуться ко входу', 'Back to sign in'],
  'recovery.mismatch': ['Құпиясөздер сәйкес келмейді.', 'Пароли не совпадают.', 'Passwords do not match.'],
  'role.admin': ['Әкімші', 'Администратор', 'Administrator'],
  'role.teacher': ['Оқытушы', 'Преподаватель', 'Teacher'],
  'role.employee': ['Қызметкер', 'Сотрудник', 'Employee'],
  'role.specialist': ['Маман', 'Специалист', 'Specialist'],
  'logout': ['Шығу', 'Выйти', 'Sign out'],
  'logout.failed': ['Сервердегі сессияны аяқтау мүмкін болмады. Қайта көріңіз.', 'Не удалось завершить сеанс на сервере. Повторите попытку.', 'Could not end the server session. Please try again.'],
  'profile': ['Профиль', 'Профиль', 'Profile'],

  'assets.total': ['Жалпы: {n} жабдық тіркелген', 'Всего в учёте: {n}', 'Total registered: {n}'],
  'assets.title': ['Жабдықтар каталогы және жылдам инспекция', 'Каталог оборудования и быстрая проверка', 'Equipment catalog and quick inspection'],
  'assets.add': ['Жабдық қосу', 'Добавить оборудование', 'Add equipment'],
  'assets.quickScan': ['Жылдам QR сканер', 'Быстрый QR-сканер', 'Quick QR scan'],
  'kpi.active': ['Белсенді қорда', 'В работе', 'Active'],
  'kpi.repair': ['Жөндеуде / сервисте', 'В ремонте / на сервисе', 'In repair / service'],
  'kpi.unchecked': ['Тексерілмеген', 'Не проверено', 'Not checked'],
  'kpi.retired': ['Есептен шығарылған', 'Списано', 'Written off'],
  'kpi.total': ['Жалпы қор', 'Всего в фонде', 'Total stock'],
  'kpi.attention': ['Назар аударуды қажет етеді', 'Требует внимания', 'Needs attention'],
  'kpi.records': ['Журнал жазбалары', 'Записей в журнале', 'Log entries'],
  'unit.units': ['бірлік', 'ед.', 'units'],
  'unit.items': ['жабдық', 'шт.', 'items'],
  'unit.act': ['актімен', 'по акту', 'by act'],
  'unit.checks': ['тексеру', 'проверок', 'checks'],
  'search.ph': ['Түгендеу №, атауы немесе кодты іздеу…', 'Поиск по номеру, названию или коду…', 'Search by number, name or code…'],
  'search.aria': ['Жабдықты іздеу', 'Поиск оборудования', 'Search equipment'],
  'filters': ['Сүзгілер', 'Фильтры', 'Filters'],
  'filters.rooms': ['Кабинеттер', 'Кабинеты', 'Rooms'],
  'filters.status': ['Жағдайы бойынша', 'По состоянию', 'By status'],
  'filters.all': ['Барлығы', 'Все', 'All'],
  'filters.allStatus': ['Барлық жағдай', 'Любое состояние', 'Any status'],
  'room': ['№ {n} кабинет', 'Кабинет № {n}', 'Room {n}'],
  'checkedOn': ['Тексерілді: {d}', 'Проверено: {d}', 'Checked: {d}'],
  'result.line': ['{a} / {b} жабдық', '{a} из {b}', '{a} of {b}'],
  'notFound': ['Жабдық табылмады.', 'Ничего не найдено.', 'Nothing found.'],

  'journal.total': ['Барлығы: {n} жазба', 'Всего записей: {n}', 'Entries: {n}'],
  'journal.title': ['Тексеру журналы', 'Журнал проверок', 'Check log'],
  'journal.add': ['Тексеруді қосу', 'Добавить проверку', 'Add check'],
  'journal.edit': ['Өңдеу', 'Изменить', 'Edit'],
  'journal.delete': ['Жою', 'Удалить', 'Delete'],
  'journal.addTitle': ['Жаңа тексеру жазбасы', 'Новая запись проверки', 'New check record'],
  'journal.editTitle': ['Тексеру жазбасын өңдеу', 'Изменить запись проверки', 'Edit check record'],
  'journal.asset': ['Жабдық', 'Оборудование', 'Equipment'],
  'journal.checkedAt': ['Тексеру уақыты', 'Дата и время проверки', 'Check date and time'],
  'journal.note': ['Ескерту', 'Примечание', 'Note'],
  'journal.save': ['Сақтау', 'Сохранить', 'Save'],
  'journal.saving': ['Сақталуда…', 'Сохранение…', 'Saving…'],
  'journal.cancel': ['Болдырмау', 'Отмена', 'Cancel'],
  'journal.confirmAdd': ['{id} жабдығына тексеруді тіркеу керек пе?', 'Записать проверку оборудования {id}?', 'Record the check for equipment {id}?'],
  'journal.confirmDelete': ['«{id}» тексеруін журналдан жою керек пе?', 'Удалить проверку «{id}» из журнала?', 'Remove check “{id}” from the log?'],
  'journal.saved': ['Тексеру жазбасы өзгертілді.', 'Запись проверки изменена.', 'Check record updated.'],
  'journal.created': ['Тексеру жазбасы қосылды.', 'Запись проверки добавлена.', 'Check record added.'],
  'journal.deleted': ['Тексеру журналдан жойылды.', 'Проверка удалена из журнала.', 'Check removed from the log.'],
  'journal.error': ['Тексеруді сақтау мүмкін болмады: {e}', 'Не удалось сохранить проверку: {e}', 'Could not save check: {e}'],
  'journal.by': ['Тексерген:', 'Проверил:', 'Checked by:'],
  'journal.view': ['Паспортты көру', 'Открыть паспорт', 'View passport'],
  'journal.empty': ['Тексерулер жоқ.', 'Проверок пока нет.', 'No checks yet.'],

  'plan.eyebrow': ['Жоспарлау', 'Планирование', 'Planning'],
  'plan.title': ['Тексеру күнтізбесі', 'Календарь проверок', 'Inspection calendar'],
  'plan.lead': ['Жабдықтарды тексеру мерзімдері, SLA және тапсырмалар тақтасы.', 'Сроки проверок оборудования, SLA и доска задач.', 'Equipment inspection deadlines, SLA and task board.'],
  'plan.add': ['Тексеруді жоспарлау', 'Запланировать проверку', 'Schedule inspection'],
  'plan.summary': ['Тапсырмалар қорытындысы', 'Сводка задач', 'Task summary'],
  'plan.upcoming': ['Жоспарда', 'Предстоит', 'Upcoming'],
  'plan.overdue': ['Мерзімі өтті', 'Просрочено', 'Overdue'],
  'plan.completed': ['Орындалды', 'Завершено', 'Completed'],
  'plan.calendar': ['Тексеру күнтізбесі', 'Календарь проверок', 'Inspection calendar'],
  'plan.calendarHint': ['Күнді таңдаңыз, сол күнгі тапсырмалар төменде көрсетіледі.', 'Выберите день, чтобы увидеть его задачи.', 'Select a day to see its tasks.'],
  'plan.prevMonth': ['Алдыңғы ай', 'Предыдущий месяц', 'Previous month'],
  'plan.nextMonth': ['Келесі ай', 'Следующий месяц', 'Next month'],
  'plan.today': ['Бүгін', 'Сегодня', 'Today'],
  'plan.taskCount': ['{n} тапсырма', '{n} задач', '{n} tasks'],
  'plan.emptyDay': ['Бұл күнге тапсырма жоқ.', 'На этот день задач нет.', 'No tasks for this day.'],
  'plan.nearest': ['Жақын тапсырмалар', 'Ближайшие задачи', 'Next tasks'],
  'plan.noOpen': ['Ашық тапсырмалар жоқ.', 'Открытых задач нет.', 'No open tasks.'],
  'plan.board': ['Тапсырмалар тақтасы', 'Доска задач', 'Task board'],
  'plan.boardHint': ['Тапсырма тек паспортта тексеру тіркелгенде орындалады.', 'Задача завершается после записи проверки в паспорте.', 'A task completes when an inspection is recorded in the passport.'],
  'plan.emptyLane': ['Әзірге тапсырма жоқ.', 'Пока нет задач.', 'No tasks yet.'],
  'plan.sla': ['SLA мерзімі', 'Срок SLA', 'SLA deadline'],
  'plan.doneOn': ['{date} орындалды', 'Завершено {date}', 'Completed {date}'],
  'plan.lateDays': ['{n} күн кешікті', 'Просрочено на {n} дн.', '{n} days overdue'],
  'plan.dueToday': ['Бүгін аяқталады', 'Срок сегодня', 'Due today'],
  'plan.leftDays': ['{n} күн қалды', 'Осталось {n} дн.', '{n} days left'],
  'plan.passport': ['Паспортты ашу', 'Открыть паспорт', 'Open passport'],
  'plan.edit': ['Өңдеу', 'Изменить', 'Edit'],
  'plan.confirmCancel': ['«{title}» тапсырмасын болдырмау керек пе?', 'Отменить задачу «{title}»?', 'Cancel task “{title}”?'],
  'plan.editTitle': ['Жоспарды өзгерту', 'Изменить план', 'Edit plan'],
  'plan.newTitle': ['Жаңа тексеру', 'Новая проверка', 'New inspection'],
  'plan.asset': ['Жабдық', 'Оборудование', 'Equipment'],
  'plan.taskTitle': ['Тапсырма атауы', 'Название задачи', 'Task title'],
  'plan.dueDate': ['Тексеру мерзімі', 'Срок проверки', 'Inspection due date'],
  'plan.cancelTask': ['Тапсырманы болдырмау', 'Отменить задачу', 'Cancel task'],
  'plan.closeForm': ['Жабу', 'Закрыть', 'Close'],
  'plan.saving': ['Сақталуда…', 'Сохранение…', 'Saving…'],

  'accounts.eyebrow': ['Қолжетімділік', 'Доступ', 'Access'],
  'accounts.title': ['Пайдаланушыларды басқару', 'Управление пользователями', 'User management'],
  'accounts.lead': ['Жұмыс поштасы, рөлдер және тіркелгілерді басқару.', 'Рабочая почта, роли и управление учётными записями.', 'Work email, roles and account management.'],
  'accounts.add': ['Пайдаланушы қосу', 'Добавить пользователя', 'Add user'],
  'accounts.backup': ['Сақтық көшірме', 'Резервная копия', 'Backup'],
  'accounts.backupFailed': ['Сақтық көшірме жүктелмеді.', 'Не удалось скачать резервную копию.', 'Could not download the backup.'],
  'accounts.total': ['Барлығы', 'Всего', 'Total'],
  'accounts.active': ['Белсенді', 'Активные', 'Active'],
  'accounts.revoked': ['Рөлі қайтарылды', 'Доступ отозван', 'Access revoked'],
  'accounts.updated': ['Тіркелгі өзгертілді.', 'Учётная запись обновлена.', 'Account updated.'],
  'accounts.created': ['Тіркелгі құрылды.', 'Учётная запись создана.', 'Account created.'],
  'accounts.lastSignIn': ['Соңғы кіру', 'Последний вход', 'Last sign in'],
  'accounts.never': ['Әлі кірмеген', 'Ещё не входил', 'Never'],
  'accounts.edit': ['Өңдеу', 'Изменить', 'Edit'],
  'accounts.empty': ['Пайдаланушылар жоқ.', 'Пользователей нет.', 'No users.'],
  'accounts.editTitle': ['Тіркелгіні өзгерту', 'Изменить учётную запись', 'Edit account'],
  'accounts.newTitle': ['Жаңа пайдаланушы', 'Новый пользователь', 'New user'],
  'accounts.name': ['Аты-жөні', 'Имя', 'Name'],
  'accounts.email': ['Жұмыс поштасы', 'Рабочая почта', 'Work email'],
  'accounts.role': ['Рөл', 'Роль', 'Role'],
  'accounts.role.teacher': ['Оқытушы', 'Преподаватель', 'Teacher'],
  'accounts.role.employee': ['Қызметкер', 'Сотрудник', 'Employee'],
  'accounts.role.specialist': ['Маман', 'Специалист', 'Specialist'],
  'accounts.role.admin': ['Әкімші', 'Администратор', 'Administrator'],
  'accounts.revokeRole': ['Қолжетімділікті қайтару', 'Отозвать доступ', 'Revoke access'],
  'accounts.newPassword': ['Жаңа құпиясөз', 'Новый пароль', 'New password'],
  'accounts.tempPassword': ['Уақытша құпиясөз', 'Временный пароль', 'Temporary password'],
  'accounts.passwordOptional': ['Өзгерткіңіз келмесе, бос қалдырыңыз.', 'Оставьте пустым, если менять не нужно.', 'Leave blank to keep the current password.'],
  'accounts.passwordHint': ['Кемінде 8 таңба. Пайдаланушы кейін құпиясөзін пошта арқылы қалпына келтіре алады.', 'Не менее 8 символов. Пользователь сможет восстановить пароль через почту.', 'At least 8 characters. The user can later recover it by email.'],
  'accounts.selfRole': ['Өз әкімші рөліңізді алып тастауға болмайды.', 'Нельзя снять собственную роль администратора.', 'You cannot remove your own admin role.'],
  'accounts.confirmRevoke': ['{name} пайдаланушысының қолжетімділігін қайтару керек пе?', 'Отозвать доступ у {name}?', 'Revoke access for {name}?'],
  'accounts.cancel': ['Болдырмау', 'Отмена', 'Cancel'],
  'accounts.saving': ['Сақталуда…', 'Сохранение…', 'Saving…'],

  'workspace.role.teacher': ['Оқытушының жұмыс орны', 'Рабочий стол преподавателя', 'Teacher workspace'],
  'workspace.role.employee': ['Қызметкердің жұмыс орны', 'Рабочий стол сотрудника', 'Employee workspace'],
  'workspace.role.specialist': ['Маманның жұмыс орны', 'Рабочий стол специалиста', 'Specialist workspace'],
  'workspace.greeting': ['Сәлеметсіз бе, {name}', 'Здравствуйте, {name}', 'Hello, {name}'],
  'workspace.lead.teacher': ['Жабдықты табыңыз, паспортын ашыңыз және тексеруді тіркеңіз.', 'Найдите оборудование, откройте паспорт и запишите проверку.', 'Find equipment, open its passport and record an inspection.'],
  'workspace.lead.employee': ['Жабдықтардың жай-күйін, жоспарды және журналды қараңыз.', 'Просматривайте оборудование, план и журнал проверок.', 'View equipment, the plan and inspection log.'],
  'workspace.lead.specialist': ['Мерзімі өткен тексерулер мен жөндеу қажет жабдықтарға назар аударыңыз.', 'Следите за просроченными проверками и оборудованием, которому нужен ремонт.', 'Focus on overdue inspections and equipment needing repair.'],
  'workspace.overview': ['Қысқаша шолу', 'Сводка', 'Overview'],
  'workspace.upcoming': ['Алда', 'Предстоит', 'Upcoming'],
  'workspace.overdue': ['Мерзімі өтті', 'Просрочено', 'Overdue'],
  'workspace.repair': ['Жөндеу қажет', 'Нужен ремонт', 'Needs repair'],
  'workspace.priority': ['Жақын тексерулер', 'Ближайшие проверки', 'Next inspections'],
  'workspace.prioritySpecialist': ['Басым тексерулер', 'Приоритетные проверки', 'Priority inspections'],
  'workspace.sharedPlans': ['Ортақ жоспар. Жеке тапсырмалар әзірге тағайындалмайды.', 'Общий план. Персональные задачи пока не назначаются.', 'Shared plan. Personal tasks are not assigned yet.'],
  'workspace.allPlans': ['Барлық жоспар', 'Весь план', 'Full plan'],
  'workspace.open': ['Паспорт', 'Паспорт', 'Passport'],
  'workspace.noPlans': ['Ашық тапсырмалар жоқ.', 'Открытых задач нет.', 'No open tasks.'],
  'workspace.quickActions': ['Жылдам әрекеттер', 'Быстрые действия', 'Quick actions'],
  'workspace.scan': ['QR сканерлеу', 'Сканировать QR', 'Scan QR'],
  'workspace.calendar': ['Күнтізбе', 'Календарь', 'Calendar'],
  'workspace.journal': ['Тексеру журналы', 'Журнал проверок', 'Check log'],
  'workspace.readOnly': ['Бұл рөл тек оқуға арналған.', 'Для этой роли доступен только просмотр.', 'This role has read-only access.'],
  'workspace.recordHint': ['Тексеруді паспортта тіркеңіз.', 'Запишите проверку в паспорте.', 'Record an inspection in the passport.'],
  'workspace.repairTitle': ['Жөндеу қажет жабдықтар', 'Оборудование для ремонта', 'Equipment needing repair'],
  'workspace.noRepair': ['Жөндеуді қажет ететін жабдық жоқ.', 'Оборудования для ремонта нет.', 'No equipment needs repair.'],

  'passport.back': ['Жабдықтарға қайту', 'К списку оборудования', 'Back to equipment'],
  'passport.tag': ['Электронды паспорт', 'Электронный паспорт', 'Digital passport'],
  'passport.parts': ['Жабдық құрамы және сериялық нөмірлер', 'Состав и серийные номера', 'Components and serial numbers'],
  'passport.reg': ['Тіркеу мәліметтері', 'Регистрационные данные', 'Registration details'],
  'passport.qr': ['QR жапсырмасы', 'QR-наклейка', 'QR label'],
  'passport.qrSub': ['Корпустағы физикалық стикер', 'Физическая наклейка на предмете', 'Physical sticker on the item'],
  'passport.qrAlt': ['Паспорттың QR-коды', 'QR-код паспорта', 'Passport QR code'],
  'passport.edit': ['Өңдеу', 'Изменить', 'Edit'],
  'passport.loading': ['Паспорт жүктелуде…', 'Паспорт загружается…', 'Loading passport…'],
  'part.system': ['Жүйелік блок', 'Системный блок', 'System unit'],
  'part.monitor': ['Монитор', 'Монитор', 'Monitor'],
  'part.keyboard': ['Пернетақта', 'Клавиатура', 'Keyboard'],
  'part.mouse': ['Тінтуір', 'Мышь', 'Mouse'],
  'check.title': ['Тексеруді тіркеу', 'Записать проверку', 'Record a check'],
  'check.result': ['Нәтиже', 'Результат', 'Result'],
  'check.note': ['Ескерту', 'Примечание', 'Note'],
  'check.notePh': ['Жабдық күйі туралы қысқаша жазба…', 'Коротко о состоянии оборудования…', 'A short note about the condition…'],
  'check.review': ['Тексеруді қарау', 'Проверить и отправить', 'Review and submit'],
  'check.history': ['Тексеру тарихы', 'История проверок', 'Check history'],
  'check.noHistory': ['Бұл жабдық әлі тексерілмеген.', 'Это оборудование ещё не проверяли.', 'This item has not been checked yet.'],
  'check.saved': ['Тексеру журналға жазылды.', 'Проверка записана в журнал.', 'Check saved to the log.'],
  'check.fail': ['Тексеру әлі жазылғаны расталмады: {e} Қайта жіберуге болады.', 'Запись проверки не подтверждена: {e} Можно отправить ещё раз.', 'The check was not confirmed as saved: {e} You can try again.'],

  'f.id': ['Код', 'Код', 'Code'],
  'f.name': ['Атауы', 'Название', 'Name'],
  'f.room': ['Кабинет', 'Кабинет', 'Room'],
  'f.building': ['Корпус', 'Корпус', 'Building'],
  'f.inventoryNo': ['Түгендеу нөмірі', 'Инвентарный номер', 'Inventory no.'],
  'f.status': ['Жағдайы', 'Состояние', 'Status'],
  'f.notes': ['Ескерту', 'Примечание', 'Notes'],
  'f.cpu': ['Процессор', 'Процессор', 'Processor'],
  'f.systemSerial': ['Жүйелік блоктың сериялық нөмірі', 'Серийный номер системного блока', 'System unit serial'],
  'f.monitor': ['Монитор', 'Монитор', 'Monitor'],
  'f.monitorSerial': ['Монитордың сериялық нөмірі', 'Серийный номер монитора', 'Monitor serial'],
  'f.keyboard': ['Пернетақта', 'Клавиатура', 'Keyboard'],
  'f.keyboardSerial': ['Пернетақтаның сериялық нөмірі', 'Серийный номер клавиатуры', 'Keyboard serial'],
  'f.mouse': ['Тінтуір', 'Мышь', 'Mouse'],
  'f.mouseSerial': ['Тінтуірдің сериялық нөмірі', 'Серийный номер мыши', 'Mouse serial'],

  // дерекқордағы мәндер (өзгермейді) → көрсетілетін аударма
  'v.Жұмыс істейді': ['Жұмыс істейді', 'Работает', 'Working'],
  'v.Жөндеу қажет': ['Жөндеу қажет', 'Нужен ремонт', 'Needs repair'],
  'v.Қолданыста емес': ['Қолданыста емес', 'Не используется', 'Out of use'],
  'v.Сәйкес': ['Сәйкес', 'Соответствует', 'OK'],
  'v.Ақау анықталды': ['Ақау анықталды', 'Обнаружен дефект', 'Defect found'],
  'v.Құрылғы жетіспейді': ['Құрылғы жетіспейді', 'Устройство отсутствует', 'Device missing'],

  'admin.mode': ['Әкімшілік режим', 'Режим администратора', 'Admin mode'],
  'admin.title': ['Жабдықтарды басқару және деректер аудиті', 'Управление оборудованием и аудит данных', 'Equipment management and data audit'],
  'admin.lead': ['Университеттің материалдық базасын бақылау, жабдықтарды қосу және Excel есебін жүктеу панелі.', 'Контроль материальной базы университета, добавление оборудования и выгрузка отчёта Excel.', 'Monitor university assets, add equipment and export an Excel report.'],
  'admin.list': ['Жабдықтар тізімі', 'Список оборудования', 'Equipment list'],
  'admin.csv': ['Экспорт', 'Экспорт', 'Export'],
  'admin.addNew': ['Жаңа жабдық қосу', 'Добавить оборудование', 'Add new equipment'],
  'admin.colCode': ['Инвентарьлық код', 'Инвентарный код', 'Inventory code'],
  'admin.colLast': ['Соңғы тексеру', 'Последняя проверка', 'Last check'],
  'admin.colStatus': ['Мәртебе', 'Статус', 'Status'],
  'admin.colAction': ['Әрекет', 'Действие', 'Action'],
  'admin.passport': ['Паспорт', 'Паспорт', 'Passport'],
  'admin.none': ['Жабдық тіркелмеген.', 'Оборудование не зарегистрировано.', 'No equipment registered.'],

  'confirm.title': ['Тексеруді растау хаттамасы', 'Подтверждение проверки', 'Confirm the check'],
  'confirm.sub': ['Электрондық инвентаризация қорытындысы', 'Итог электронной инвентаризации', 'Electronic inventory summary'],
  'confirm.code': ['Нысан коды', 'Код объекта', 'Item code'],
  'confirm.name': ['Атауы', 'Название', 'Name'],
  'confirm.place': ['Орналасуы', 'Расположение', 'Location'],
  'confirm.result': ['Тіркелетін нәтиже', 'Будет записано', 'Result to record'],
  'confirm.note': ['Қорытынды жазбасы:', 'Примечание:', 'Note:'],
  'confirm.edit': ['Өңдеуге қайта оралу', 'Вернуться к правке', 'Back to editing'],
  'confirm.ok': ['Растау және сақтау', 'Подтвердить и сохранить', 'Confirm and save'],
  'confirm.sending': ['Жіберілуде…', 'Отправка…', 'Sending…'],
  'edit.add': ['Жабдық қосу', 'Добавить оборудование', 'Add equipment'],
  'edit.edit': ['Жабдықты өңдеу', 'Изменить оборудование', 'Edit equipment'],
  'edit.aria': ['Жабдықты басқару', 'Управление оборудованием', 'Manage equipment'],
  'edit.passport': ['Жабдық паспорты', 'Паспорт оборудования', 'Equipment passport'],
  'edit.intro': ['Алдымен негізгі мәліметтерді толтырыңыз. Қалған өрістерді қажет болса ашыңыз.', 'Сначала заполните основные данные. Остальные поля откройте при необходимости.', 'Enter the essentials first. Open the other fields when needed.'],
  'edit.more': ['Қосымша мәліметтер', 'Дополнительные сведения', 'Additional details'],
  'edit.parts': ['Құрам мен сериялық нөмірлер', 'Комплект и серийные номера', 'Components and serial numbers'],
  'edit.filled': ['({n} өріс толтырылған)', '({n} полей заполнено)', '({n} fields filled)'],
  'edit.optional': ['(міндетті емес)', '(необязательно)', '(optional)'],
  'edit.system': ['Жүйелік блок', 'Системный блок', 'System unit'],
  'edit.model': ['Модель', 'Модель', 'Model'],
  'edit.serial': ['Сериялық нөмір', 'Серийный номер', 'Serial number'],
  'edit.cancel': ['Болдырмау', 'Отмена', 'Cancel'],
  'edit.saving': ['Сақталуда…', 'Сохранение…', 'Saving…'],
  'asset.saved': ['Жабдық сақталды.', 'Оборудование сохранено.', 'Equipment saved.'],
  'asset.deleted': ['Жабдық тізімнен өшірілді.', 'Оборудование удалено из списка.', 'Equipment removed from the list.'],
  'asset.confirmDelete': ['{id} жабдығын өшіруді растаңыз.', 'Подтвердите удаление: {id}.', 'Confirm deletion of {id}.'],

  'scan.title': ['Сканерлеу', 'Сканирование', 'Scan'],
  'scan.s.idle': ['Камераны қосыңыз.', 'Включите камеру.', 'Turn the camera on.'],
  'scan.s.stopped': ['Камера тоқтатылды.', 'Камера выключена.', 'Camera stopped.'],
  'scan.s.loading': ['Камера жүктелуде…', 'Камера запускается…', 'Starting the camera…'],
  'scan.s.aim': ['Камераны жабдықтағы QR-кодқа бағыттаңыз.', 'Наведите камеру на QR-код на оборудовании.', 'Point the camera at the QR code on the item.'],
  'scan.s.noQr': ['QR танылмады. Qural-Zhabdyq Center мекенжайын немесе жабдық кодын тексеріңіз.', 'QR не распознан. Проверьте адрес Qural-Zhabdyq Center или код оборудования.', 'QR not recognised. Check the Qural-Zhabdyq Center address or the item code.'],
  'scan.s.found': ['Код табылды. Паспорт ашылуда…', 'Код найден. Открываем паспорт…', 'Code found. Opening the passport…'],
  'scan.s.denied': ['Камераға рұқсат жоқ немесе камера ашылмады. Кодты қолмен енгізіңіз.', 'Нет доступа к камере или она не открылась. Введите код вручную.', 'No camera access, or it failed to open. Enter the code manually.'],
  'scan.s.invalid': ['Код немесе паспорт сілтемесі дұрыс емес.', 'Код или ссылка на паспорт указаны неверно.', 'The code or passport link is not valid.'],
  'scan.start': ['Камераны қосу', 'Включить камеру', 'Start camera'],
  'scan.manual': ['Кодты қолмен енгізу', 'Ввести код вручную', 'Enter the code manually'],
  'scan.manualHint': ['Камера зақымдалған немесе код оқылмаған жағдайда.', 'Если камера не работает или код не читается.', 'If the camera does not work or the code cannot be read.'],
  'scan.manualLabel': ['Инвентарьлық код немесе паспорт сілтемесі', 'Инвентарный код или ссылка на паспорт', 'Inventory code or passport link'],
  'scan.open': ['Паспортты ашу', 'Открыть паспорт', 'Open passport'],

  'cal.pick': ['Күнді таңдаңыз', 'Выберите дату', 'Pick a date'],
  'cal.none': ['күн таңдалмаған', 'дата не выбрана', 'no date selected'],
  'cal.from': ['Бастап', 'С даты', 'From'],
  'cal.to': ['Дейін', 'По дату', 'To'],
  'cal.today': ['Бүгін', 'Сегодня', 'Today'],
  'cal.prev': ['Алдыңғы ай', 'Предыдущий месяц', 'Previous month'],
  'cal.next': ['Келесі ай', 'Следующий месяц', 'Next month'],
  'journal.noMatch': ['Таңдалған кезеңде тексеру жоқ.', 'За выбранный период проверок нет.', 'No checks in the selected period.'],
  'journal.period': ['Кезең бойынша сүзу', 'Фильтр по периоду', 'Filter by period'],
  'theme.toDark': ['Қараңғы режимге ауысу', 'Включить тёмную тему', 'Switch to dark mode'],
  'theme.toLight': ['Ашық режимге ауысу', 'Включить светлую тему', 'Switch to light mode'],
  'cal.prevYear': ['Алдыңғы жыл', 'Предыдущий год', 'Previous year'],
  'cal.nextYear': ['Келесі жыл', 'Следующий год', 'Next year'],
  'cal.chooseMonth': ['Айды және жылды таңдау', 'Выбрать месяц и год', 'Choose month and year'],
  'cal.backToDays': ['Күндерге оралу', 'Вернуться к дням', 'Back to days'],
  'guide.btn': ['Гид', 'Гид', 'Guide'],
  'guide.hint': ['Не істеу керек?', 'Не знаете, что делать?', 'Need help?'],
  'guide.title': ['Қысқаша нұсқаулық', 'Короткая инструкция', 'Quick guide'],
  'guide.step': ['{n} / {m}-қадам', 'Шаг {n} из {m}', 'Step {n} of {m}'],
  'guide.next': ['Келесі', 'Далее', 'Next'],
  'guide.prev': ['Артқа', 'Назад', 'Back'],
  'guide.done': ['Түсінікті', 'Понятно', 'Got it'],
  'guide.s1.t': ['1. Жабдықты табыңыз', '1. Найдите оборудование', '1. Find the item'],
  'guide.s1.d': ['«Жабдықтар тізімі» бетінде іздеу жолына атауын немесе кодын жазыңыз. Қажет болса, «Сүзгілер» арқылы кабинетті таңдаңыз.', 'На странице «Список оборудования» введите название или код в строку поиска. При необходимости выберите кабинет в «Фильтрах».', 'On the “Equipment list” page type a name or code in the search box. Use “Filters” to pick a room if needed.'],
  'guide.s2.t': ['2. Немесе QR-кодты сканерлеңіз', '2. Или отсканируйте QR-код', '2. Or scan the QR code'],
  'guide.s2.d': ['Үлкен көк «Сканерлеу» батырмасын басып, камераны жабдықтағы жапсырмаға бағыттаңыз. Паспорт өзі ашылады. Камера істемесе, кодты қолмен енгізіңіз.', 'Нажмите большую синюю кнопку «Сканирование» и наведите камеру на наклейку. Паспорт откроется сам. Если камера не работает, введите код вручную.', 'Press the big blue “Scan” button and point the camera at the sticker. The passport opens by itself. If the camera fails, type the code in.'],
  'guide.s3.t': ['3. Паспортты қараңыз', '3. Откройте паспорт', '3. Open the passport'],
  'guide.s3.d': ['Паспортта жабдықтың орны, күйі, сериялық нөмірлері және бұрынғы тексерулер көрсетіледі.', 'В паспорте видно, где находится оборудование, его состояние, серийные номера и прошлые проверки.', 'The passport shows where the item is, its condition, serial numbers and earlier checks.'],
  'guide.s4.t': ['4. Тексеруді жазыңыз', '4. Запишите проверку', '4. Record the check'],
  'guide.s4.d': ['Паспорттағы «Тексеруді тіркеу» бөлімінде нәтижені таңдап, қаласаңыз ескертпе жазыңыз, «Тексеруді қарау» түймесін басып, соңында «Растау және сақтау» дегенді басыңыз.', 'В блоке «Записать проверку» выберите результат, при желании добавьте примечание, нажмите «Проверить и отправить», затем «Подтвердить и сохранить».', 'In “Record a check” choose a result, add a note if you like, press “Review and submit”, then “Confirm and save”.'],
  'guide.s5.t': ['5. Журналды қараңыз', '5. Смотрите журнал', '5. See the log'],
  'guide.s5.d': ['«Тексеру журналы» бетінде барлық тексерулер: кім, қашан және қандай нәтиже жазғаны көрінеді. Тіл мен шығу түймелері сол жақ панельде.', 'В «Журнале проверок» видны все проверки: кто, когда и с каким результатом. Кнопки языка и выхода — в левой панели.', 'The “Check log” lists every check: who, when and the result. Language and sign-out buttons are in the left panel.']
};

const kkMonths = ['Қаңтар','Ақпан','Наурыз','Сәуір','Мамыр','Маусым','Шілде','Тамыз','Қыркүйек','Қазан','Қараша','Желтоқсан'];
const kkMonthsShort = ['қаң','ақп','нау','сәу','мам','мау','шіл','там','қыр','қаз','қар','жел'];
const kkDays = ['Дүйсенбі','Сейсенбі','Сәрсенбі','Бейсенбі','Жұма','Сенбі','Жексенбі'];
const kkDaysShort = ['Дс','Сс','Ср','Бс','Жм','Сб','Жс'];
const monDay = (d: Date) => (d.getDay() + 6) % 7;
export type CalFmt = { monthYear: (d: Date) => string; month: (d: Date) => string; monthShort: (d: Date) => string; weekday: (index: number, style: 'short' | 'long') => string; full: (d: Date) => string; short: (d: Date) => string };
function makeCalFmt(lang: Lang, locale: string): CalFmt {
  if (lang === 'kk') return {
    monthYear: d => kkMonths[d.getMonth()] + ' ' + d.getFullYear(), month: d => kkMonths[d.getMonth()], monthShort: d => kkMonthsShort[d.getMonth()],
    weekday: (index, style) => (style === 'short' ? kkDaysShort : kkDays)[index],
    full: d => kkDays[monDay(d)] + ', ' + d.getDate() + ' ' + kkMonths[d.getMonth()].toLowerCase() + ' ' + d.getFullYear(),
    short: d => d.getDate() + ' ' + kkMonthsShort[d.getMonth()] + ' ' + d.getFullYear()
  };
  const monthYear = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }), month = new Intl.DateTimeFormat(locale, { month: 'long' }), monthShort = new Intl.DateTimeFormat(locale, { month: 'short' });
  const full = new Intl.DateTimeFormat(locale, { dateStyle: 'full' }), short = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric' });
  return { monthYear: d => monthYear.format(d), month: d => month.format(d), monthShort: d => monthShort.format(d), full: d => full.format(d), short: d => short.format(d),
    weekday: (index, style) => new Intl.DateTimeFormat(locale, { weekday: style }).format(new Date(2024, 0, 1 + index)) };
}

type Vars = Record<string, string | number>;
type Ctx = { lang: Lang; locale: string; cal: CalFmt; setLang: (lang: Lang) => void; t: (key: string, vars?: Vars) => string; value: (raw: string) => string; date: (iso?: string) => string };
const I18nContext = createContext<Ctx | null>(null);
const initialLang = (): Lang => {
  const saved = localStorage.getItem(storageKey);
  if (saved === 'kk' || saved === 'ru' || saved === 'en') return saved;
  const nav = navigator.language.toLowerCase();
  return nav.startsWith('kk') ? 'kk' : nav.startsWith('ru') ? 'ru' : nav.startsWith('en') ? 'en' : 'kk';
};

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(initialLang);
  const setLang = useCallback((next: Lang) => { localStorage.setItem(storageKey, next); setLangState(next); }, []);
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);
  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.storageArea !== localStorage || (event.key !== storageKey && event.key !== null)) return;
      const next = event.newValue;
      setLangState(next === 'kk' || next === 'ru' || next === 'en' ? next : initialLang());
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);
  const ctx = useMemo<Ctx>(() => {
    const index = lang === 'kk' ? 0 : lang === 'ru' ? 1 : 2;
    const locale = langs.find(item => item.code === lang)!.locale;
    const formatter = new Intl.DateTimeFormat(locale, { dateStyle: 'short', timeStyle: 'short' });
    const t = (key: string, vars?: Vars) => {
      const entry = m[key];
      const text = entry ? entry[index] : key;
      return vars ? text.replace(/\{(\w+)\}/g, (_, name: string) => String(vars[name] ?? '')) : text;
    };
    return { lang, locale, cal: makeCalFmt(lang, locale), setLang, t, value: raw => (m['v.' + raw] ? m['v.' + raw][index] : raw), date: iso => iso ? formatter.format(new Date(iso)) : '—' };
  }, [lang, setLang]);
  return <I18nContext.Provider value={ctx}>{children}</I18nContext.Provider>;
}

export function useI18n(): Ctx {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('I18nProvider is missing');
  return ctx;
}
