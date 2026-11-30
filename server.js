// Tiny planes+weather proxy for the Small Porterville viewer.
// Runs on Railway (or any Node host) because the Cloudflare Worker egress
// gets blocked: adsb.lol/adsb.fi serve a Cloudflare bot challenge to Worker
// IPs, OpenSky times out (522) from Worker, airplanes.live is 403-gated.
// All three work fine from a normal datacenter egress (this VM) — test
// Railway's IP the same way before wiring the viewer to it.
// No keys, no personal data. GET /planes?lat&lon&dist and /weather?lat&lon.
const http = require("http");

const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const cache = new Map(); // url -> {at, status, body}

async function cached(url, ttlMs) {
  const hit = cache.get(url);
  if (hit && Date.now() - hit.at < ttlMs) return hit;
  const res = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json" } });
  const body = await res.text();
  const entry = { at: Date.now(), status: res.status, body, ctype: res.headers.get("Content-Type") || "" };
  if (res.ok && entry.ctype.includes("application/json")) cache.set(url, entry);
  return entry;
}

const server = http.createServer(async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  if (req.method === "OPTIONS") { res.writeHead(204); res.end(); return; }
  const u = new URL(req.url, "http://localhost");
  const lat = parseFloat(u.searchParams.get("lat"));
  const lon = parseFloat(u.searchParams.get("lon"));
  if (u.pathname === "/") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ ok: true, service: "small-porterville-planes-proxy", routes: ["/planes", "/weather"] }));
    return;
  }
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    res.writeHead(400, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "lat and lon required" }));
    return;
  }
  if (u.pathname === "/planes") {
    const dist = Math.min(100, Math.max(5, parseFloat(u.searchParams.get("dist")) || 50));
    for (const upstream of [
      `https://api.adsb.lol/v2/point/${lat}/${lon}/${dist}`,
      `https://opendata.adsb.fi/api/v2/lat/${lat}/lon/${lon}/dist/${dist}`,
    ]) {
      try {
        const r = await cached(upstream, 10_000);
        if (r.status === 200 && r.ctype.includes("application/json")) {
          res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "public, max-age=10" });
          res.end(r.body);
          return;
        }
      } catch { /* try next upstream */ }
    }
    res.writeHead(502, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ ac: [], error: "adsb upstreams unavailable" }));
    return;
  }
  if (u.pathname === "/weather") {
    const upstream = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,weather_code,cloud_cover,wind_speed_10m,is_day&daily=sunrise,sunset&temperature_unit=fahrenheit&wind_speed_unit=mph&timezone=America%2FLos_Angeles&forecast_days=1`;
    const r = await cached(upstream, 900_000);
    res.writeHead(r.status, { "Content-Type": "application/json", "Cache-Control": "public, max-age=900" });
    res.end(r.body);
    return;
  }
  res.writeHead(404, { "Content-Type": "application/json" });
  res.end(JSON.stringify({ error: "not found" }));
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`planes proxy on ${PORT}`));
