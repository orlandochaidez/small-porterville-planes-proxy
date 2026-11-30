# Small Porterville planes proxy

Tiny Node proxy (no deps, no keys) for the viewer. The Cloudflare Worker
version is blocked: adsb.lol / adsb.fi serve a bot challenge to Worker IPs,
OpenSky times out (522) from Worker, airplanes.live is 403-gated. All three
work from a normal egress, so this runs on Railway instead.

## Deploy on Railway

1. New Railway project/service from this folder (or push it to a repo and link it).
2. No env vars needed. Railway sets `PORT` itself.
3. Test: `curl "https://<your-railway-url>/planes?lat=36.0653&lon=-119.0168&dist=50"`
   - If it returns JSON with `ac`, Railway's IP gets through and the viewer can use it.
   - If it returns `{"ac":[],"error":"adsb upstreams unavailable"}`, Railway's IP is
     challenged too — fall back to an OpenSky free account or another host.
4. Point the viewer at it: set the viewer's `PLANES_API` to the Railway URL.

## Endpoints

- `GET /` — health
- `GET /planes?lat=36.0653&lon=-119.0168&dist=50` — adsb.lol first, adsb.fi fallback, 10s cache
- `GET /weather?lat=36.0653&lon=-119.0168` — Open-Meteo current + sunrise/sunset, 15 min cache
