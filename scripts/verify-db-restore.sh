#!/usr/bin/env bash
set -euo pipefail
: "${POSTGRES_CONTAINER:?Set POSTGRES_CONTAINER to a disposable PostgreSQL container ID}"
container() { docker exec -i "$POSTGRES_CONTAINER" "$@"; }
container createdb -U postgres storefront_source
container createdb -U postgres storefront_restored
container psql -U postgres -d storefront_source -v ON_ERROR_STOP=1 < whos-steering/backend/db/schema.sql
container psql -U postgres -d storefront_source -v ON_ERROR_STOP=1 \
  -c "INSERT INTO customers (email, first_name) VALUES ('restore-fixture@example.test', 'Restore check')"
container pg_dump -U postgres -Fc storefront_source |
  container pg_restore -U postgres --exit-on-error --no-owner -d storefront_restored
restored=$(container psql -U postgres -d storefront_restored -At -v ON_ERROR_STOP=1 \
  -c "SELECT first_name FROM customers WHERE email = 'restore-fixture@example.test'")
test "$restored" = 'Restore check'
