#!/usr/bin/env bash
# Test complet sur le moteur de Cloudflare (workerd), en local :
#   bash test/platforms/cloudflare.sh [dossier du projet]   (par défaut : la boutique)
# Puis ouvre http://localhost:8787 ; ou lance : LUX_URL=http://localhost:8787 python3 test/browsers/boutique.py
set -euo pipefail
cd "${1:-test/fixtures/boutique}"
node "$(dirname "$0")/../../bin/lux.js" build . --target cloudflare
npx --yes wrangler@4 dev --port 8787
