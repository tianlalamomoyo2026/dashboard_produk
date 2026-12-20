/* Radar Produk Terlaris - data, filter, dan tampilan */
const $ = (id) => document.getElementById(id);
const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ESC[c]);
const rp = (n) => (n == null ? "–" : "Rp" + Math.round(n).toLocaleString("id-ID"));
const fmt = (n) => (n == null ? "–" : n.toLocaleString("id-ID"));

// dipakai juga oleh keywords.js
window.Radar = { data: { items: [], updated: null, interval: 120, errors: [] } };

function image(url, cls) {
  if (!url) return cls === "th" ? '<span class="th"></span>' : "";
  const onerr = cls === "th" ? "this.style.visibility='hidden'" : "this.remove()";
  return `<img class="${cls}" src="${esc(url)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="${onerr}">`;
}

function load() {
  fetch("/api/data")
    .then((r) => r.json())
    .then((d) => { Radar.data = d; draw(); })
    .catch(() => {
      $("st").textContent = "Server dashboard tidak terhubung";
      $("dot").className = "dot off";
    });
}

function filtered() {
  const D = Radar.data;
  const kws = $("kw").value.toLowerCase().split(",").map((s) => s.trim()).filter(Boolean);
  const src = $("src").value;
  const only = $("only").checked;
  const list = D.items.filter((i) => {
    if (src !== "all" && i.src !== src) return false;
    return !only || kws.some((k) => i.name.toLowerCase().includes(k));
  });
  return list.sort((a, b) => (b.delta || 0) - (a.delta || 0) || (b.sold || 0) - (a.sold || 0));
}

function drawStatus(list) {
  const D = Radar.data;
  const ok = D.updated && D.items.length;
  $("dot").className = "dot" + (ok ? "" : " off");
  $("st").textContent = ok ? `Terhubung, ${D.items.length} produk dari scraper` : "Belum ada data dari scraper";
  $("meta").textContent = D.updated
    ? `Diperbarui ${new Date(D.updated * 1000).toLocaleTimeString("id-ID")}, tiap ${D.interval} detik` : "";
  $("err").textContent = D.errors.length
    ? D.errors.join(" | ") + " — pastikan scraper berjalan (python run.py) di port 8000." : "";
  $("count").textContent = `(${list.length} tampil)`;
}

function drawPodium(list) {
  const top = list.slice(0, 3).map((item, n) => ({ item, rank: n + 1 }));
  const order = [top[1], top[0], top[2]].filter(Boolean); // juara 1 di tengah
  $("podium").innerHTML = order.map(({ item: i, rank }) => `
    <a class="card r${rank}" ${i.link ? `href="${esc(i.link)}" target="_blank" rel="noopener"` : ""}>
      <span class="pic">${i.image ? `<img src="${esc(i.image)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">` : ""}<span class="rk">${rank}</span></span>
      <div class="nm">${esc(i.name)}</div>
      <div class="meta">
        <span class="sold">${fmt(i.sold)}<small>terjual</small></span>
        <span class="price">${rp(i.price)}</span>
      </div>
      ${i.delta > 0 ? `<div class="gain">naik +${fmt(i.delta)} sejak pembaruan lalu</div>` : ""}
    </a>`).join("") || '<p class="empty">Belum ada produk yang cocok dengan filter.</p>';
}

function drawTable(list) {
  $("rows").innerHTML = list.slice(0, 60).map((i, n) => {
    const name = i.link ? `<a href="${esc(i.link)}" target="_blank" rel="noopener">${esc(i.name)}</a>` : esc(i.name);
    const flash = i.src === "flash";
    return `<tr>
      <td>${n + 1}</td>
      <td><div class="pc">${image(i.image, "th")}<span>${name}</span></div></td>
      <td><span class="tag${flash ? " f" : ""}">${flash ? "Flash sale" : "Trending"}</span></td>
      <td class="num">${rp(i.price)}</td>
      <td class="num">${fmt(i.sold)}</td>
      <td class="num ${i.delta > 0 ? "up" : "mute"}">${i.delta == null ? "–" : (i.delta > 0 ? "+" : "") + i.delta}</td>
      <td class="num">${i.rating == null ? "–" : i.rating.toFixed(1)}</td>
    </tr>`;
  }).join("") || '<tr><td colspan="7" class="mute">Belum ada produk yang cocok. Matikan filter kata kunci atau tunggu pembaruan berikutnya.</td></tr>';
}

function draw() {
  const list = filtered();
  drawStatus(list);
  drawPodium(list);
  drawTable(list);
  if (window.kwRefresh) window.kwRefresh();
}

/* kartu teratas miring mengikuti kursor */
const podium = $("podium");
podium.addEventListener("mousemove", (e) => {
  const c = e.target.closest(".card");
  if (!c) return;
  const r = c.getBoundingClientRect();
  const x = (e.clientX - r.left) / r.width - 0.5;
  const y = (e.clientY - r.top) / r.height - 0.5;
  c.style.setProperty("--ry", (x * 14).toFixed(1) + "deg");
  c.style.setProperty("--rx", (-y * 14).toFixed(1) + "deg");
});
podium.addEventListener("mouseout", (e) => {
  const c = e.target.closest(".card");
  if (c) { c.style.setProperty("--rx", "0deg"); c.style.setProperty("--ry", "0deg"); }
});

["kw", "src", "only"].forEach((id) => $(id).addEventListener("input", draw));
load();
setInterval(load, 10000);