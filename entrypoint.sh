#!/bin/bash

set -e

DB_DIR="$(dirname "${SQLITE_DB_PATH:-/usr/src/app/db.sqlite3}")"
mkdir -p "$DB_DIR"

if [ -z "${DJANGO_SECRET_KEY:-}" ] && [ -n "${DJANGO_SECRET_KEY_FILE:-}" ] && [ ! -f "$DJANGO_SECRET_KEY_FILE" ]; then
    echo "Gerando DJANGO_SECRET_KEY criptográfica persistente no volume Docker..."
    mkdir -p "$(dirname "$DJANGO_SECRET_KEY_FILE")"
    python -c 'import secrets, sys; open(sys.argv[1], "w", encoding="utf-8").write(secrets.token_urlsafe(50))' "$DJANGO_SECRET_KEY_FILE"
    chmod 600 "$DJANGO_SECRET_KEY_FILE"
fi

echo "Aplicando migrações do banco de dados SQLite..."
python manage.py makemigrations
python manage.py migrate

echo "Configurando acesso do Professor Igor..."

python manage.py shell -c "
from django.contrib.auth.models import User
if not User.objects.filter(username='igor').exists():
    User.objects.create_superuser('igor', 'igor@faculdade.edu.br', 'senha123')
    print('Superusuário Igor criado com sucesso!')
else:
    print('Superusuário Igor já existe no banco de dados.')
"

echo "Iniciando o servidor backend..."

exec "$@"
