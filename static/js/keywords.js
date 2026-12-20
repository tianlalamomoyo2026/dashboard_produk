/* Pemilih kata kunci (chip). Sinkron dua arah dengan input #kw. */
(function () {
  const GROUPS = {
    "Umum 3D print": ["3d print", "cetak 3d", "3d printed", "hasil printer 3d", "custom 3d", "lithophane", "pla", "petg"],
    "Aksesoris HP & gadget": ["holder hp", "phone stand", "stand hp", "dudukan hp", "stand tablet", "stand laptop", "cable organizer", "cable holder", "headset stand", "airpods case", "tempat earphone", "charger stand", "holder mobil", "holder remote"],
    "Gantungan & merchandise": ["gantungan kunci", "keychain", "name tag", "gantungan nama", "gantungan tas", "magnet kulkas", "pin", "stempel", "logo custom", "custom nama", "bookmark", "pembatas buku"],
    "Dekorasi & miniatur": ["miniatur", "figure", "patung", "hiasan meja", "hiasan dinding", "pajangan", "lampu tidur", "lampu hias", "lampu meja", "pigura", "jam dinding", "dekorasi kamar", "diorama", "papan nama meja", "topper kue"],
    "Organizer & rak": ["organizer", "rak", "rak dinding", "rak sepatu", "tempat pensil", "tempat kartu", "tempat kunci", "tempat sikat gigi", "tempat sabun", "tempat remote", "hook", "gantungan baju", "gantungan topi", "tempat kabel", "tray", "kotak penyimpanan"],
    "Dapur & rumah tangga": ["cetakan kue", "cookie cutter", "cetakan coklat", "tempat sendok", "penjepit", "klip kantong", "penahan pintu", "tutup botol", "handle", "knob", "pegangan"],
    "Mainan & hobi": ["action figure", "mainan anak", "puzzle", "model kit", "chess", "catur", "dadu", "miniatur game", "tabletop", "cosplay", "props", "robot", "kendaraan mini", "fidget", "fidget toy"],
    "Otomotif & motor": ["aksesoris motor", "holder motor", "emblem", "emblem mobil", "cover", "dudukan plat", "gantungan mobil", "tutup pentil"],
    "Tanaman & taman": ["pot", "pot mini", "pot kaktus", "pot tanaman", "vas", "vas bunga", "tempat tanaman", "label tanaman", "penyangga tanaman"],
    "Spare part & klip": ["spare part", "klip", "bracket", "penyangga", "dudukan", "kancing", "engsel", "adapter", "connector", "gear", "roda", "penutup", "cover lubang"],
    "Hadiah & souvenir": ["hadiah custom", "souvenir", "kado", "hampers", "hadiah ulang tahun", "hadiah wisuda", "hadiah pernikahan", "cinderamata", "trofi", "plakat"],
    "Kantor & sekolah": ["tempat alat tulis", "stand buku", "penyangga buku", "penahan kertas", "pembatas meja", "tempat name card", "tempat stapler", "stand nama"],
    "Hewan & anak": ["mainan kucing", "tempat makan hewan", "tempat snack hewan", "mainan edukasi", "huruf angka", "alphabet", "mainan bayi", "gigitan bayi"],
  };
  const STORE_KEY = "radar_kata_kunci";
  const CUSTOM_KEY = "radar_kata_tambahan";

  const input = $("kw");
  const listEl = $("kw-list");
  const selected = new Set();
  const chips = new Map();        // kata -> elemen chip
  const customWords = new Set();  // kata yang diketik sendiri
  const counts = {};
  let hasData = false, showAll = false, query = "";

  const store = {
    get(k, fallback) { try { const v = localStorage.getItem(k); return v === null ? fallback : v; } catch (e) { return fallback; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
  };
  const words = () => input.value.split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);

  /* ---------- tampilan ---------- */
  function applyVisibility() {
    let hidden = 0;
    chips.forEach((chip, w) => {
      const zero = hasData && counts[w] === 0;
      const drop = zero && !customWords.has(w) && !selected.has(w) && !showAll;
      if (drop) hidden++;
      chip.classList.toggle("kw-dim", zero);
      chip.classList.toggle("kw-hide", drop || (!!query && !w.includes(query)));
      chip.querySelector(".kw-n").textContent = hasData ? " " + counts[w] : "";
    });
    listEl.querySelectorAll(".kw-group").forEach((g) =>
      g.classList.toggle("kw-hide", !g.querySelector(".kw-chip:not(.kw-hide)")));
    $("kw-hint").textContent = !hasData ? "Menunggu data dari scraper..."
      : showAll ? "Menampilkan semua kata kunci. Angka = jumlah produk yang cocok di data scraper."
      : `Angka = jumlah produk yang cocok di data scraper. ${hidden} kata kunci tanpa produk disembunyikan.`;
    $("kw-showall").textContent = showAll ? "Sembunyikan yang kosong" : "Tampilkan yang kosong";
  }

  function updateCount() {
    $("kw-count").textContent = selected.size + " dipilih";
    $("kw-sum").textContent = `(${selected.size} dipilih)`;
    applyVisibility();
  }

  /* ---------- chip ---------- */
  function setChip(w, on) {
    on ? selected.add(w) : selected.delete(w);
    if (chips.has(w)) chips.get(w).classList.toggle("on", on);
  }

  function makeChip(w, parent) {
    const chip = document.createElement("span");
    chip.className = "kw-chip";
    chip.append(w);
    const n = document.createElement("span");
    n.className = "kw-n";
    chip.append(n);
    chip.onclick = () => { readFromInput(true); setChip(w, !selected.has(w)); syncToInput(); };
    parent.append(chip);
    chips.set(w, chip);
  }

  Object.entries(GROUPS).forEach(([name, ws]) => {
    const g = document.createElement("div");
    g.className = "kw-group";
    g.innerHTML = `<b>${name}</b>`;
    ws.forEach((w) => { if (!chips.has(w)) makeChip(w, g); });
    listEl.append(g);
  });

  const customGroup = document.createElement("div");
  customGroup.className = "kw-group kw-hide";
  customGroup.innerHTML = "<b>Kata kunci tambahan (ketikan sendiri)</b>";
  listEl.prepend(customGroup);

  function addCustom(w) {
    if (chips.has(w)) return;
    customWords.add(w);
    makeChip(w, customGroup);
    customGroup.classList.remove("kw-hide");
    store.set(CUSTOM_KEY, JSON.stringify([...customWords]));
  }

  /* ---------- sinkron dengan input ---------- */
  let syncing = false;

  function syncToInput() {          // chip -> input
    updateCount();
    syncing = true;
    input.value = [...selected].join(", ");
    input.dispatchEvent(new Event("input", { bubbles: true }));
    syncing = false;
  }

  function readFromInput(create) {  // input -> chip
    const ws = words();
    if (create) ws.forEach(addCustom);
    selected.clear();
    chips.forEach((c) => c.classList.remove("on"));
    ws.forEach((w) => { if (chips.has(w)) setChip(w, true); });
    updateCount();
  }

  // pulihkan simpanan sebelumnya
  try { JSON.parse(store.get(CUSTOM_KEY, "[]")).forEach((w) => addCustom(String(w).toLowerCase())); } catch (e) {}
  input.value = store.get(STORE_KEY, input.value);

  input.addEventListener("input", () => {
    if (!syncing) readFromInput(false);
    store.set(STORE_KEY, input.value);
  });
  input.addEventListener("change", () => { if (!syncing) readFromInput(true); });
  readFromInput(true);

  /* ---------- kontrol ---------- */
  $("kw-custom").addEventListener("keydown", (e) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    const w = e.target.value.trim().toLowerCase();
    if (!w) return;
    readFromInput(true);
    addCustom(w);
    setChip(w, true);
    e.target.value = "";
    syncToInput();
  });
  $("kw-search").addEventListener("input", (e) => { query = e.target.value.trim().toLowerCase(); applyVisibility(); });
  $("kw-showall").onclick = () => { showAll = !showAll; applyVisibility(); };
  $("kw-all").onclick = () => {
    readFromInput(true);
    chips.forEach((c, w) => { if (!c.classList.contains("kw-hide")) setChip(w, true); });
    syncToInput();
  };
  $("kw-clear").onclick = () => { [...selected].forEach((w) => setChip(w, false)); syncToInput(); };

  /* dipanggil app.js setiap data diperbarui / sumber diganti */
  window.kwRefresh = function () {
    const src = $("src").value;
    const items = Radar.data.items || [];
    const names = items.filter((i) => src === "all" || i.src === src).map((i) => String(i.name).toLowerCase());
    hasData = items.length > 0;
    chips.forEach((_, w) => { counts[w] = names.filter((n) => n.includes(w)).length; });
    applyVisibility();
  };
  window.getKeywords = () => [...selected];
})();