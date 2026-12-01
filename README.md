# Qural-Zhabdyq Center
Веб-қосымша: https://campusasset.vercel.app/

Университеттің компьютерлері мен құрамдас жабдықтарын QR-код арқылы түгендеу. Жаңа оқшауланған стенд React + TypeScript, Node.js + TypeScript және PostgreSQL Docker Compose арқылы іске қосылады. Бұрынғы Vercel нұсқасы репозиторийде сақталған. [Контейнерлік стендті іске қосу, резервтік көшіру және қалпына келтіру](docs/container-pilot.md).

## Жобаға үлес қосқандар

- [@bagdau](https://github.com/bagdau) — жоба иесі және әзірлеуші.
- [@muhammedzhann](https://github.com/muhammedzhann) — бірлескен автор және әзірлеуші.
- Codex (OpenAI) — код жазуға және тексеруге көмектескен AI көмекші.

Жергілікті `.env` дайын. `docker compose up --build -d` пәрменінен кейін `http://localhost:8080` ашыңыз. Бастапқы сынақ тіркелгілері: `admin@local.test` / `admin123` және `teacher@local.test` / `teacher123` (маман рөлі). Қызметкер мен маман тіркелгілерін әкімші «Пайдаланушылар» экранында жасайды.

Жергілікті Compose `http://localhost:8080` мекенжайын тек компьютердің өзіне ашады. Бір Wi-Fi желісіндегі телефоннан HTTPS арқылы ашу үшін `.env` файлына компьютердің Wi-Fi IPv4 адресін `LAN_HOST_IP` ретінде жазып, `docker compose -f compose.yaml -f compose.lan.yaml up -d --build api-lan lan-proxy` орындаңыз. Телефон адресі: `https://<LAN_HOST_IP>:8443/`. Сертификатты телефонға сенімді ету, Windows брандмауэрі және ескі QR бойынша толық нұсқаулық: [docs/lan-wifi.md](docs/lan-wifi.md). API контейнерінің порты сыртқа жарияланбайды.

## MacBook M1 Pro ортасын дайындау

Homebrew орнатылған Terminal терезесінде орындаңыз.

```sh
brew install node@24 libpq
export PATH="$(brew --prefix node@24)/bin:$(brew --prefix libpq)/bin:$PATH"
node --version
npm ci
npm test
npm run build
cp -n .env.example .env
```

`data/db.json` файлын жоба қалтасынан тыс сақтап қойыңыз. Жергілікті біріктіру сынағын бос PostgreSQL дерекқорында өткізіңіз. Нақты жазбаларды жергілікті сынаққа пайдаланудың қажеті жоқ.

## Supabase жобасын баптау

1. Supabase жобасын ашыңыз. Authentication бөлімінде email/password кіруін қосып, ашық тіркелуді өшіріңіз. Auth сессиясының JWT мерзімін 10–15 минутқа орнатыңыз. Алғашқы әкімшіні Auth → Users бөлімінен жасаңыз; одан кейін пайдаланушыларды қолданбадағы әкімші экраны арқылы басқарыңыз. Таратылатын уақытша құпиясөздерді қауіпсіз арнамен жеткізіңіз.
2. Дерекқор иесінің байланысымен `supabase/migrations` каталогындағы SQL миграцияларын атауы бойынша ретімен орындаңыз. Төмендегі `psql` пәрменін немесе Supabase SQL Editor-ды пайдаланыңыз. Соңғы миграция әкімшінің журнал жазбаларын өңдеуіне және жоюына қажет.
3. `psql` ішінде серверге арналған жеке логин жасаңыз. `\password` құпиясөзді сұрайды. Кіру логиніне қажет кесте рұқсаттары миграциядағы `campusasset_runtime` рөлі арқылы беріледі.

```sh
psql "$CAMPUSASSET_DB_OWNER_URL" -v ON_ERROR_STOP=1 -f supabase/migrations/202611250001_campusasset.sql
psql "$CAMPUSASSET_DB_OWNER_URL" -v ON_ERROR_STOP=1 -f supabase/migrations/202611260001_audit_idempotency.sql
psql "$CAMPUSASSET_DB_OWNER_URL" -v ON_ERROR_STOP=1 -f supabase/migrations/202611270001_inspection_plans.sql
psql "$CAMPUSASSET_DB_OWNER_URL" -v ON_ERROR_STOP=1 -f supabase/migrations/202611270002_account_audit.sql
psql "$CAMPUSASSET_DB_OWNER_URL" -v ON_ERROR_STOP=1 -f supabase/migrations/202611270003_journal_management.sql
psql "$CAMPUSASSET_DB_OWNER_URL" -v ON_ERROR_STOP=1 -f supabase/migrations/202611280001_locations.sql
psql "$CAMPUSASSET_DB_OWNER_URL" -v ON_ERROR_STOP=1 -f supabase/migrations/202611290001_account_delete_audit.sql
psql "$CAMPUSASSET_DB_OWNER_URL" -v ON_ERROR_STOP=1
```

```sql
create role campusasset_app login inherit;
grant campusasset_runtime to campusasset_app;
\password campusasset_app
\q
```

`CAMPUSASSET_DB_OWNER_URL` — Terminal сессиясындағы Supabase иесінің Direct немесе Session pooler URI-і. TLS тексеруін қосыңыз. Connection URI арқылы құпиясөз берсеңіз, арнайы таңбаларды URL кодтау керек.

### Қызметкер рөлдерін тағайындау

Supabase SQL Editor ішінде әр адамның поштасы мен аты-жөнін қойып орындаңыз.

```sql
update auth.users
set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb)
  || jsonb_build_object('campusasset_role', 'admin', 'campusasset_name', 'Аружан Қасымова')
where lower(email) = lower('admin@example.edu');
```

Бұл SQL тек алғашқы әкімшіні дайындауға арналған. Кейін әкімші интерфейсі арқылы `specialist`, `employee` және `admin` рөлдерін басқарыңыз. Ескі `teacher` рөлі жойылды: оның тіркелгілері `specialist` ретінде жұмыс істейді. Сервер рөлді Supabase Auth арқылы әр API сұрауында тексереді. Қолданушы өзі өңдей алатын `user_metadata` рөл тағайындауға қолданылмайды.

| Әрекет | Қонақ | Қызметкер | Маман | Әкімші |
| --- | --- | --- | --- | --- |
| Паспорт, QR, журнал және ортақ жоспар | Жоқ | Иә | Иә | Иә |
| Тексеруді тіркеу | Жоқ | Жоқ | Иә | Иә |
| Жоспарды, жабдықты және пайдаланушыны басқару, Excel мен тіркелгі көшірмесін алу | Жоқ | Жоқ | Жоқ | Иә |

Тексеру жоспарының әр тапсырмасы жабдық коды мен мерзімге байланады. Күнтізбе, SLA шкаласы және канбан үш күйді көрсетеді: жоспарда, мерзімі өткен, орындалды. Тапсырма паспортта тексеру жазылғанда ғана орындалады; журнал жазбасы мен орындалу белгісі бір транзакцияда сақталады. Жоспар әзірге ортақ, қызметкерге жеке тапсырма не кабинет тағайындау бөлек кезең.

Жаңа тексерулерде тексерушінің Supabase пайдаланушы ID-і мен аты серверде тіркеледі. PostgreSQL кестелері жеке схемада орналасқан. Supabase Data API конфигурациясына `campusasset` схемасын қоспаңыз.

### JSON деректерін көшіру

Бұрынғы жүйеге жазуды тоқтатып, бастапқы JSON файлының сақтық көшірмесін алыңыз. Миграция орындалғаннан кейін деректерді импорттаңыз.

```sh
DATABASE_URL="$CAMPUSASSET_DB_OWNER_URL" npm run import:legacy -- /absolute/path/to/db.json
```

Импорт бастапқы файлды оқиды және PostgreSQL-ге бір транзакциямен жазады. Журнал жазбалары мен бұрын өшірілген компьютерлердің тексеру тарихы сақталады. Қайта іске қосқанда бар ID-лер өткізіліп, олардың саны есепте көрсетіледі. Импорт есебін JSON файлындағы компьютерлер мен тексерулер санымен салыстырыңыз. Әдепкі қолданба дерекқорға сынақ жазбаларын қоспайды.

## Environment variables

`.env` жергілікті іске қосуға арналған. Vercel жобасында сол мәндерді Project Settings → Environment Variables арқылы тиісті ортаға бөлек енгізіңіз.

| Айнымалы | Мәні |
| --- | --- |
| `DATABASE_URL` | Қолданбаның `campusasset_app` логині бар PostgreSQL URI. Vercel үшін Supabase Connect бөлімінен Transaction pooler мекенжайын алыңыз. Пайдаланушы атауы әдетте `campusasset_app.PROJECT_REF`, порт `6543`. |
| `DATABASE_CA_CERT` | Қажет болса, PostgreSQL хостының сертификатын тексеретін PEM сертификаты. Нақты немесе `\n` түріндегі жол үзілімдерін қабылдайды. |
| `DATABASE_CA_FILE` | Mac-тағы PEM файлының абсолют жолы. Vercel үшін сертификат қажет болса, `DATABASE_CA_CERT` пайдаланыңыз. |
| `SUPABASE_URL` | Supabase API жобасының URL-і. |
| `SUPABASE_PUBLISHABLE_KEY` | Supabase Publishable key, кіру және сессияны тексеру үшін. |
| `SUPABASE_SERVICE_ROLE_KEY` | Тек API серверіне берілетін Supabase secret/service role key, әкімшінің пайдаланушыларды басқаруы үшін. Браузерге жіберілмейді. Жергілікті Compose жеке тест Auth JWT құпиясын қолданады. |
| `PUBLIC_APP_ORIGIN` | Тұрақты HTTPS домені. Мысалы, `https://assets.example.edu`. QR осы доменмен жасалады. |
| `DATABASE_LOCAL_NO_TLS` | Тек жергілікті TLS-сыз PostgreSQL үшін `1`. Vercel ортасында қолданылмайды. |
| `HOST`, `PORT` | Жергілікті серверді іске қосу параметрлері. Әдепкісі `127.0.0.1:3000`. |

PostgreSQL TLS сертификаты мен хост атауы тексеріледі. Құпия мәндерді Git репозиторийіне қоспаңыз. Preview үшін бөлек Supabase ортасын пайдаланыңыз немесе Preview-ді жабық ұстаңыз.

Пайдаланушыны тек әкімші жұмыс поштасы, аты, рөлі және бастапқы құпиясөзі арқылы қосады. Құпиясөз қолданба дерекқорында сақталмайды және резервтік көшірмеге шығарылмайды: оны Supabase Auth басқарады. Рөл `app_metadata` ішінде сақталады; оны алып тастау келесі қорғалған сұрауда қолжетімділікті тоқтатады.

Әкімші «Пайдаланушылар» экранында рөлді өзгерте, қолжетімділікті қайтара және жаңа уақытша құпиясөз орната алады. «Сақтық көшірме» ID, жұмыс поштасы, аты, рөлі және күндері бар JSON жүктейді; құпиясөздер мен токендер кірмейді. Бұл көшірме Auth сессияларын қалпына келтірмейді. Әр өзгеріс пен экспорт аудитке тіркеледі.

Құпиясөзді қалпына келтіру үшін Auth жобасына **custom SMTP** және `{{ .Token }}` бар Recovery email шаблонын орнатыңыз. Supabase әдепкі пошта қызметі ұйым мүшелерінен басқа мекенжайларға жібермейді, сондықтан ол нақты қызметкерлердің жұмыс поштасына жарамайды. Жергілікті Compose тест хаттарын Mailpit-ке жібереді: `http://127.0.0.1:8025`. Mailpit хаттары сыртқы поштаға жіберілмейді. Қалпына келтіру коды, жаңа құпиясөз және сессия браузердегі JavaScript жадында тұрақты сақталмайды; сервер HttpOnly cookie пайдаланады.

## Жергілікті іске қосу

```sh
npm start
```

Mac браузерінде `http://127.0.0.1:3000` мекенжайын ашып, сынақ тіркелгілерімен кіріңіз. QR жапсырмасындағы сілтеме жергілікті беттің URL-іне тәуелсіз, ол `PUBLIC_APP_ORIGIN` арқылы құрылады. QR-ды телефоннан сканерлегенде кіру қажет болса, жүйе сол паспорттың URL-ін сақтап, кіргеннен кейін паспортты ашады.

### Біріктіру тесті

Бос жергілікті PostgreSQL серверінде алдымен Supabase-пен бірдей `anon`, `authenticated`, `service_role` топтарын жасаңыз. Миграция мен `campusasset_app` логинін жоғарыдағыдай орнатып, тестті иесінің және қолданбаның жергілікті URI-лерімен іске қосыңыз.

```sh
CAMPUSASSET_TEST_OWNER_URL='postgresql://OWNER@127.0.0.1:5432/TEST_DB' \
CAMPUSASSET_TEST_DATABASE_URL='postgresql://campusasset_app@127.0.0.1:5432/TEST_DB' \
npm test
```

Бұл тест оқшауланған жергілікті Auth қызметін пайдаланады. Екі айнымалы көрсетілмесе, PostgreSQL біріктіру тесті өткізіледі.

## Vercel-ге орналастыру

Бұл пәрмендерді жариялауға рұқсат берілгеннен кейін ғана орындаңыз.

1. Vercel-де репозиторийді импорттаңыз немесе Mac-та Vercel CLI арқылы жобаға қосылыңыз. Framework Preset — **Other**, Node.js — **24.x**. `vercel.json` build пәрменін, статикалық файлдарды, функцияға бағыттауды және қауіпсіздік тақырыптарын орнатады.
2. Тұрақты доменді жобаға қосып, Vercel көрсеткен DNS жазбаларын орнатыңыз. TLS сертификаты дайын болған соң сол доменді `PUBLIC_APP_ORIGIN` ретінде Production мәніне жазыңыз. QR жапсырмаларын басар алдында тұрақты доменді бекітіңіз. Бұрынғы жергілікті мекенжайға бағыттайтын жапсырмаларды қайта басып шығарыңыз.
3. Production айнымалыларын енгізіп, дерекқор мен рөлдерді баптағаннан кейін мақұлданған орналастыруды іске қосыңыз.

```sh
npx vercel login
npx vercel link
npx vercel deploy --prod
```

4. Шыққан күйде QR сілтемесін ашып, паспорт деректері жасырын тұрғанын тексеріңіз. Мұғалім ретінде тексеру жазыңыз. Әкімші ретінде сынақ компьютерін қосып, өңдеп, өшіріңіз. Желіге қосылған телефонда камера рұқсатын беріп, QR ашылуын тексеріңіз.

## API

- `GET /api/health` — қолданбаның күйі.
- `POST /api/auth/login`, `POST /api/auth/refresh`, `POST /api/auth/logout`, `GET /api/auth/session` — тіркелгі сессиясы.
- `GET /api/assets`, `POST /api/assets`, `GET|PUT|DELETE /api/assets/:id` — компьютерлер мен паспорт.
- `GET /api/checks`, `POST /api/assets/:id/check` — тексеру журналы.
- `GET /api/assets/:id/qr.svg`, `GET /api/assets/:id/qr.png`, `GET /api/qr-origins` — QR суреттері мен тұрақты HTTPS мекенжайы.
- `GET /api/export.csv` — әкімшіге арналған экспорт.

Браузер сессиясы HttpOnly cookie арқылы беріледі. Өзгеріс енгізетін сұраулар `X-CampusAsset-Request: 1` тақырыбын қажет етеді. JSON сұраулары `application/json` пішімінде жіберіледі.

Құжаттама: [Vercel Node.js Functions](https://vercel.com/docs/functions/runtimes/node-js) · [Vercel конфигурациясы](https://vercel.com/docs/project-configuration/vercel-json) · [Supabase PostgreSQL байланысы](https://supabase.com/docs/guides/database/connecting-to-postgres) · [Supabase Auth пайдаланушылары](https://supabase.com/docs/guides/auth/users)
