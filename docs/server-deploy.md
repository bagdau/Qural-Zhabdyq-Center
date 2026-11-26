# qural.senim-office.kz серверіне орналастыру

Бұл жеке Docker Compose жобасы `/home/baga/apps/qural-zhabdyq-center` қалтасында жұмыс істейді. PostgreSQL деректері жеке томда сақталады. Хосттағы Nginx HTTPS сұрауларын тек `127.0.0.1:5460` портына жібереді; DB, Auth және Mailpit порттары сыртқа жарияланбайды.

## Дайындау

1. DNS A жазбасы `qural.senim-office.kz` → `87.199.129.114` екенін, серверде 80 және 443 порттары ашық екенін тексеріңіз.
2. Репозиторийдің `main` тармағын `/home/baga/apps/qural-zhabdyq-center` қалтасына көшіріңіз. Жұмыс істеп тұрған басқа сайттардың конфигурациясын өзгертпеңіз.
3. `docker/compose.env.example` негізінде сервердің `.env` файлын жасаңыз және оған тек серверге тән, бұрын қолданылмаған мәндерді енгізіңіз. `COMPOSE_PROJECT_NAME=qural_center` қосыңыз; `LOCAL_POSTGRES_PASSWORD`, `LOCAL_APP_PASSWORD`, `LOCAL_AUTH_JWT_SECRET` (кемінде 32 таңба), бастапқы әкімші мен мұғалімнің email/құпиясөздерін ауыстырыңыз. `.env` файлына `chmod 600` қойыңыз. Оны Git-ке қоспаңыз.
4. Жаңа QR жапсырмалары осы доменге ашылсын десеңіз, `PUBLIC_APP_ORIGIN=https://qural.senim-office.kz` қойыңыз. Бұрынғы QR жапсырмаларының ішіндегі ескі URL өзгермейді және ескі сайтқа апарады. Ескі деректерді бұл бөлек PostgreSQL-ге автоматты түрде көшіру қарастырылмаған.

```sh
cd /home/baga/apps/qural-zhabdyq-center
docker compose -f compose.yaml -f compose.server.yaml config --quiet
docker compose -f compose.yaml -f compose.server.yaml up -d --build
docker compose -f compose.yaml -f compose.server.yaml ps
curl -fsS http://127.0.0.1:5460/api/health
```

`--remove-orphans` қолданбаңыз. Серверлік Compose тек `127.0.0.1:5460` веб-портын жариялайды. `compose.server.yaml` ішіндегі `!override` үшін Docker Compose 2.24.4 не одан жаңа нұсқа қажет.

## Nginx және Certbot

Алдымен тек ACME тексерісіне арналған уақытша HTTP конфигурациясын қосыңыз. Сертификат алынғаннан кейін оны HTTPS конфигурациясымен ауыстырыңыз:

```sh
cd /home/baga/apps/qural-zhabdyq-center
sudo sh docker/activate-server-https.sh
```

Скрипт `sudo` құпиясөзін және Certbot қажет етсе тіркеу email-ін терминалда сұрайды. Ол тек осы доменге жаңа Nginx конфигурациясын қосады. Қолмен орындау қажет болса, дәл осы қадамдар:

```sh
cd /home/baga/apps/qural-zhabdyq-center
sudo mkdir -p /var/www/certbot
sudo cp docker/nginx.acme.conf /etc/nginx/sites-available/qural.senim-office.kz
sudo ln -s /etc/nginx/sites-available/qural.senim-office.kz /etc/nginx/sites-enabled/qural.senim-office.kz
sudo nginx -t
sudo systemctl reload nginx
sudo certbot certonly --webroot -w /var/www/certbot -d qural.senim-office.kz
sudo cp docker/nginx.server.conf /etc/nginx/sites-available/qural.senim-office.kz
sudo nginx -t
sudo systemctl reload nginx
sudo install -m 755 docker/nginx-renew-hook.sh /etc/letsencrypt/renewal-hooks/deploy/qural-nginx-reload.sh
sudo certbot renew --cert-name qural.senim-office.kz --dry-run
curl -fsS https://qural.senim-office.kz/api/health
```

Nginx конфигурациясы нақты серверде басқа каталогтан жүктелсе, файлды сол жерге орналастырыңыз. Сілтеме бұрыннан бар болса, `ln -s` қадамын қайталамаңыз. `docker/nginx.server.conf` сертификат алынғаннан кейін ғана іске қосылады. Deploy hook сертификат жаңартылғанда Nginx-ті қайта жүктейді; Certbot таймерінің қосылғанын тексеріңіз.

## Деректер және шектеулер

Алғашқы іске қосу тек бос жеке PostgreSQL томын және `.env` ішіндегі бастапқы Auth тіркелгілерін жасайды. Тест мысалындағы `admin123`/`teacher123` мәндерін интернетке ашық серверде қолданбаңыз. `auth-seed` бар пайдаланушыны қайта жасағанда оның құпиясөзін өзгертпейді; бұрын әлсіз құпиясөзбен іске қосылған томды тек `.env` өзгертіп қауіпсіз ету мүмкін емес.

Бұл конфигурацияда SMTP жоқ. Құпиясөзді пошта арқылы қалпына келтіру және email шақыру API-ы нақты 503 жауабын береді; әкімші пайдаланушыны бастапқы құпиясөзбен тікелей қоса алады. Пошта жеткізуі қосылғанша интерфейстегі «Құпиясөзді ұмыттыңыз ба?» әрекеті қолжетімсіздік туралы хабар көрсетеді.

Резервтік көшірме жасағанда `campusasset` және `auth` схемаларын бірге сақтаңыз:

```sh
docker compose -f compose.yaml -f compose.server.yaml exec -T db pg_dump -U postgres -d campusasset_local --format=custom --schema=campusasset --schema=auth > /secure-backups/qural-$(date +%F).dump
```

Көшірмені қорғалған жерде сақтаңыз. Кері қайту үшін алдымен жаңа жазбаларды экспорттап/салыстырып, содан кейін бұрынғы қолданба нұсқасын қайта іске қосыңыз; PostgreSQL томын немесе жаңа тексерулерді ескі көшірмемен алмастырмаңыз.
