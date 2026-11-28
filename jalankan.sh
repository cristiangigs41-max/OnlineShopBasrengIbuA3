#!/usr/bin/env bash
cd "$(dirname "$0")"
[ -d node_modules ] || npm install
npm run cek
# API Node menyala otomatis bersama `npm run dev`
(sleep 4; (xdg-open http://localhost:5173 || open http://localhost:5173) >/dev/null 2>&1) &
npm run dev -- --port 5173 --strictPort
