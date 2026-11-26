#!/bin/sh
set -eu

app_dir=/home/baga/apps/qural-zhabdyq-center
site=/etc/nginx/sites-available/qural.senim-office.kz
enabled=/etc/nginx/sites-enabled/qural.senim-office.kz

if [ "$(id -u)" -ne 0 ]; then
  echo 'Run this script with sudo.' >&2
  exit 1
fi
if [ -e "$site" ] || [ -L "$enabled" ]; then
  echo 'Qural Nginx site already exists; inspect it before changing it.' >&2
  exit 1
fi

mkdir -p /var/www/certbot
cp "$app_dir/docker/nginx.acme.conf" "$site"
ln -s "$site" "$enabled"
nginx -t
systemctl reload nginx

certbot certonly --webroot -w /var/www/certbot -d qural.senim-office.kz

cp "$app_dir/docker/nginx.server.conf" "$site"
nginx -t
systemctl reload nginx
install -m 755 "$app_dir/docker/nginx-renew-hook.sh" /etc/letsencrypt/renewal-hooks/deploy/qural-nginx-reload.sh
certbot renew --cert-name qural.senim-office.kz --dry-run
curl --fail --silent --show-error https://qural.senim-office.kz/api/health
