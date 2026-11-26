#!/bin/sh
set -eu
case "${RENEWED_LINEAGE:-}" in
  */qural.senim-office.kz) systemctl reload nginx ;;
esac
