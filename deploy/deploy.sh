#!/usr/bin/env bash
# Déploiement sur l'hébergement (à lancer depuis le dépôt cloné sur le serveur) :
#   bash deploy/deploy.sh
# Le front est construit sur le serveur avec le Node d'o2switch (NODE_BIN), sinon web/dist doit avoir été envoyé.
set -euo pipefail
umask 022

APP_DIR="$(cd "$(dirname "$0")/.." && pwd)"
WEB_ROOT="${WEB_ROOT:-$HOME/playbipcode.com/public}"
PHP="${PHP:-php}"
COMPOSER="${COMPOSER:-$(command -v composer)}"
NODE_BIN="${NODE_BIN:-/opt/alt/alt-nodejs22/root/usr/bin}"

cd "$APP_DIR"
git pull --ff-only

cd api
if [ ! -f .env.local ]; then
  echo "api/.env.local manquant : copie deploy/env.prod.example et remplis-le." >&2
  exit 1
fi
APP_ENV=prod "$PHP" "$COMPOSER" install --no-dev --optimize-autoloader --no-interaction
"$PHP" "$COMPOSER" dump-env prod
"$PHP" bin/console doctrine:migrations:migrate --no-interaction --allow-no-migration
"$PHP" bin/console app:content:load
"$PHP" bin/console cache:clear
"$PHP" bin/console cache:warmup

# Front React
if [ -x "$NODE_BIN/npm" ]; then
  cd "$APP_DIR/web"
  PATH="$NODE_BIN:$PATH" npm ci --no-audit --no-fund
  PATH="$NODE_BIN:$PATH" npm run build
fi

# Racine web : build React + point d'entrée de l'API + règles Apache
# Les pages déjà ouvertes chargent encore leurs anciens fichiers (écrans chargés à la demande) :
# on écrase sans rien vider, et les anciens fichiers de assets/ restent 7 jours.
if [ -d "$APP_DIR/web/dist" ]; then
  cp -R "$APP_DIR/web/dist/." "$WEB_ROOT/"
  find "$WEB_ROOT/assets" -type f -mtime +7 -delete
fi
sed "s#__API_DIR__#$APP_DIR/api#" "$APP_DIR/deploy/index.php" > "$WEB_ROOT/index.php"
cp "$APP_DIR/deploy/.htaccess" "$WEB_ROOT/.htaccess"
echo "Déployé dans $WEB_ROOT"
