"""Radar Produk Terlaris - server lokal.
Mengambil data dari omkarcloud/shopee-scraper (python run.py, port 8000),
menyimpan snapshot, menghitung selisih penjualan, dan menyajikan dashboard.

Jalankan:  python server.py      lalu buka http://localhost:8080
Opsi (env): SCRAPER_URL, COUNTRY, INTERVAL (detik), PORT
"""
import json, os, threading, time, urllib.request
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler

SCRAPER = os.environ.get("SCRAPER_URL", "http://localhost:8000")
COUNTRY = os.environ.get("COUNTRY", "id")
INTERVAL = int(os.environ.get("INTERVAL", "120"))
PORT = int(os.environ.get("PORT", "8080"))
HERE = os.path.dirname(os.path.abspath(__file__))
ENDPOINTS = {"trending": "/products/trending", "flash": "/deals/flash-sale"}

lock = threading.Lock()
state = {"items": {}, "updated": None, "errors": [], "raw": {}}


def fetch(path):
    url = f"{SCRAPER}{path}?country={COUNTRY}"
    with urllib.request.urlopen(url, timeout=90) as r:
        return json.loads(r.read().decode("utf-8"))


def rows(data):
    """Cari daftar produk di dalam respons (bentuknya belum dipastikan)."""
    if isinstance(data, list):
        return data
    if isinstance(data, dict):
        for k in ("items", "products", "deals", "results", "data"):
            if isinstance(data.get(k), list):
                return data[k]
        for v in data.values():
            if isinstance(v, list):
                return v
            if isinstance(v, dict):
                found = rows(v)
                if found:
                    return found
    return []


def pick(d, keys):
    for k in keys:
        if d.get(k) not in (None, ""):
            return d[k]
    return None


def num(v):
    if isinstance(v, dict):
        v = pick(v, ["average", "value", "count"])
    try:
        return float(v)
    except (TypeError, ValueError):
        return None


def img_url(r):
    """Ambil gambar produk. Nama kolom belum dipastikan, jadi coba beberapa kemungkinan."""
    v = pick(r, ["image", "image_url", "thumbnail", "cover", "images", "pictures", "pic"])
    if isinstance(v, list) and v:
        v = v[0]
    if isinstance(v, dict):
        v = pick(v, ["url", "src", "image"])
    if not isinstance(v, str):
        return None
    if v.startswith("//"):
        return "https:" + v
    if v.startswith("http"):
        return v
    return "https://down-id.img.susercontent.com/file/" + v  # hash gambar Shopee (belum diverifikasi)


def norm(r, src):
    name = pick(r, ["name", "title"])
    if not name:
        return None
    price = num(pick(r, ["price", "current_price", "price_min", "sale_price"]))
    if price and price >= 1e8:  # Shopee kadang memakai satuan x100000
        price = price / 1e5
    sold = num(pick(r, ["sold", "units_sold", "historical_sold", "sold_count", "sales"]))
    return {
        "id": str(pick(r, ["id", "item_id", "itemid"]) or name),
        "src": src, "name": str(name), "price": price,
        "sold": int(sold) if sold is not None else None,
        "rating": num(pick(r, ["rating", "rating_average", "item_rating"])),
        "discount": pick(r, ["discount", "discount_percent"]),
        "link": pick(r, ["link", "url"]),
        "image": img_url(r),
    }


def poll():
    new, errors, raw = {}, [], {}
    for src, path in ENDPOINTS.items():
        try:
            data = fetch(path)
            raw[src] = rows(data)[:2]
            for r in rows(data):
                it = norm(r, src) if isinstance(r, dict) else None
                if it:
                    new[(src, it["id"])] = it
        except Exception as e:
            errors.append(f"{src}: {e}")
    now = time.time()
    with lock:
        old = state["items"]
        for k, it in new.items():
            prev = old.get(k)
            hist = (prev["hist"] if prev else []) + [[now, it["sold"]]]
            it["hist"] = hist[-30:]
            ok = prev and prev["sold"] is not None and it["sold"] is not None
            it["delta"] = it["sold"] - prev["sold"] if ok else None
        state["items"], state["errors"], state["raw"] = new, errors, raw
        if new:
            state["updated"] = now


def loop():
    while True:
        poll()
        time.sleep(INTERVAL)


class H(BaseHTTPRequestHandler):
    def send(self, body, ctype="application/json"):
        b = body.encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", ctype + "; charset=utf-8")
        self.send_header("Content-Length", str(len(b)))
        self.end_headers()
        self.wfile.write(b)

    def do_GET(self):
        if self.path in ("/", "/index.html"):
            with open(os.path.join(HERE, "dashboard.html"), encoding="utf-8") as f:
                return self.send(f.read(), "text/html")
        with lock:
            if self.path.startswith("/api/data"):
                items = [{k: v for k, v in i.items() if k != "hist"} for i in state["items"].values()]
                return self.send(json.dumps({"updated": state["updated"], "interval": INTERVAL,
                                             "errors": state["errors"], "items": items}))
            if self.path.startswith("/api/raw"):
                return self.send(json.dumps(state["raw"], indent=2, ensure_ascii=False))
        self.send_response(404)
        self.end_headers()

    def log_message(self, *a):
        pass


if __name__ == "__main__":
    threading.Thread(target=loop, daemon=True).start()
    print(f"Dashboard: http://localhost:{PORT}  (scraper: {SCRAPER}, negara: {COUNTRY})")
    ThreadingHTTPServer(("0.0.0.0", PORT), H).serve_forever()