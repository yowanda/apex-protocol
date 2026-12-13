# APEX PROTOCOL — Online Leaderboard Server

Backend ringan tanpa dependensi eksternal (`Node.js 18+`), menyimpan data secara atomik di `server/data/leaderboard.json`, dilengkapi validasi batas skor (*anti-cheat sanity cap*), *rate limit*, dan header CORS.

## Menjalankan Lokal
```bash
cd server
node index.mjs
```
Server berjalan di `http://localhost:8787`.

## Deploy di VPS (PM2)
```bash
cd server
PORT=8787 pm2 start index.mjs --name apex-leaderboard
pm2 save
```
Lalu pasang reverse proxy HTTPS (Nginx/Caddy) yang meneruskan ke `http://127.0.0.1:8787`, dan masukkan URL publiknya (misal `https://api.domainkamu.com`) di menu **Global Leaderboard → Server Online** di dalam game (atau set `VITE_ONLINE_API_URL` saat `npm run build`).
