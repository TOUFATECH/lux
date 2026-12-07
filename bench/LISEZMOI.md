# Refaire le comparatif LUX / Next.js

```bash
cd bench/next-app && npm install && npx next build && npx next start -p 3500 &
cd bench/lux-app  && node ../../bin/lux.js build . && LUX_RATE_LIMIT=100000000 PORT=3501 node ../../bin/lux.js start . &
npx autocannon -c 50 -d 10 localhost:3500/   # Next.js
npx autocannon -c 50 -d 10 localhost:3501/   # LUX
python3 bench/navigateur.py                   # chargement navigateur (Playwright)
```
