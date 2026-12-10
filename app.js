/* Buldan's mobil showroom – salt okunur katalog, stok ve satış paneli (veri parolayla şifreli) */
'use strict';
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const h = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const N = x => (x == null || isNaN(x)) ? '—' : Math.round(x).toLocaleString('tr-TR');
const TL = x => (x == null || isNaN(x)) ? '—' : Math.round(x).toLocaleString('tr-TR') + ' ₺';
const TLk = x => Math.abs(x) >= 1e6 ? (x / 1e6).toLocaleString('tr-TR', {maximumFractionDigits: 2}) + ' Mn ₺' : TL(x);
const PCT = v => v == null ? '<span class="muted">yeni</span>' : `<span class="${v < 0 ? 'badc' : 'okc'}">${v > 0 ? '+' : ''}${v.toLocaleString('tr-TR', {maximumFractionDigits: 1})} %</span>`;
const pct = (a, b) => b ? Math.round((a - b) / Math.abs(b) * 1000) / 10 : null;
const norm = s => String(s || '').toLocaleLowerCase('tr').replace(/ı/g, 'i').replace(/ş/g, 's').replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ö/g, 'o').replace(/ç/g, 'c').replace(/i̇/g, 'i');
const IMG = (id, s = 't') => `img/${id}/${s}.jpg`;
const AY = ['', 'Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const KEYSTORE = 'bld_key_v1';
let D = null;                 // çözülmüş veri
const UI = {tab: 'kat', q: '', f: {stok: 'all', kat: '', grp: '', sezon: '', loc: '', yeni: false, seg: 'main'}, sort: 'gorsel', shown: 40,
  s: {years: [], months: [], tip: 'all', kanal: '', sort: 'tutar', shown: 30, q: ''}};

function toast(t) { const d = document.createElement('div'); d.className = 'toast'; d.textContent = t; document.body.appendChild(d); setTimeout(() => d.remove(), 2600); }
const b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

/* ------------------------------------------------------------------ şifre çözme */
async function deriveKey(pw, salt, iter) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({name: 'PBKDF2', salt, iterations: iter, hash: 'SHA-256'}, base, 256);
  return new Uint8Array(bits);
}
async function decrypt(env, raw) {
  const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']);
  const plain = await crypto.subtle.decrypt({name: 'AES-GCM', iv: b64(env.iv)}, key, b64(env.data));
  const ds = new Response(new Blob([plain]).stream().pipeThrough(new DecompressionStream('gzip')));
  return JSON.parse(await ds.text());
}
async function fetchEnv() {
  const r = await fetch('veri.json?t=' + Date.now(), {cache: 'no-store'});
  if (!r.ok) throw new Error('Veri dosyası alınamadı (' + r.status + ')');
  return r.json();
}
async function load(pw) {
  const env = await fetchEnv();
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(KEYSTORE) || 'null'); } catch (e) {}
  let raw;
  if (pw) raw = await deriveKey(pw, b64(env.salt), env.iter);
  else if (saved && saved.salt === env.salt) raw = b64(saved.key);
  else return false;
  try { D = await decrypt(env, raw); } catch (e) { if (pw) throw new Error('Parola hatalı'); localStorage.removeItem(KEYSTORE); return false; }
  try { localStorage.setItem(KEYSTORE, JSON.stringify({salt: env.salt, key: btoa(String.fromCharCode(...raw))})); } catch (e) {}
  prep();
  return true;
}

/* ------------------------------------------------------------------ veri hazırlığı */
function prep() {
  D.L = D.locs.map(([id, short, kind]) => ({id, short, kind}));
  const n = D.L.length;
  D.G = D.g.map((g, i) => ({i, gkey: g[0], kod: g[1], ad: g[2], renk: g[3], ana: g[4], alt: g[5], sezon: g[6], kol: g[7], imgs: g[8], tems: g[9], yeni: g[10],
    vs: [], st: new Array(n).fill(0), tot: 0, psf: [], q: ''}));
  for (const v of D.v_) {
    const g = D.G[v[0]];
    const o = {beden: v[1], barkod: v[2], psf: v[3], tsf: v[4], st: v[5]};
    g.vs.push(o);
    v[5].forEach((q, j) => { g.st[j] += q; g.tot += q; });
    if (v[3] != null) g.psf.push(v[3]);
  }
  D.byKod = {};
  for (const g of D.G) { g.q = norm([g.kod, g.ad, g.renk, g.ana, g.alt, g.vs.map(v => v.barkod).join(' ')].join(' ')); (D.byKod[g.kod] = D.byKod[g.kod] || []).push(g); }
  D.depo = D.L.map((l, j) => l.kind === 'depo' ? j : -1).filter(j => j >= 0);
  D.mag = D.L.map((l, j) => l.kind === 'magaza' ? j : -1).filter(j => j >= 0);
  D.cats = [...new Set(D.G.map(g => g.ana).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'tr'));
  D.alts = [...new Set(D.G.map(g => g.alt).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'tr'));
  D.sezons = [...new Set(D.G.map(g => g.sezon).filter(Boolean))].sort();
  if (D.sales) {
    const S = D.sales;
    S.I = S.items.map(r => ({gkey: r[0], kod: r[1], ad: r[2], renk: r[3], kat: r[4], grp: r[5], img: r[6], tems: r[7], gi: r[8], q: norm([r[1], r[2], r[3]].join(' '))}));
    S.K = S.kanallar.map(([tip, ad]) => ({tip, ad}));
    S.years = [...new Set(S.rows.map(r => r[2]))].sort();
    S.lastY = S.years[S.years.length - 1];
    S.lastM = Math.max(...S.rows.filter(r => r[2] === S.lastY).map(r => r[3]));
    S.lastD = S.son || '';
    if (!UI.s.years.length) UI.s.years = [S.lastY];
    S.byItem = {};
    S.rows.forEach(r => (S.byItem[r[0]] = S.byItem[r[0]] || []).push(r));
    S.order = S.order || {};
  }
}
const prices = g => { if (!g.psf.length) return '—'; const a = Math.min(...g.psf), b = Math.max(...g.psf); return a === b ? TL(a) : `${TL(a)} – ${TL(b)}`; };

/* ------------------------------------------------------------------ çatı */
function shell() {
  $('#app').innerHTML = `<header><div class="top"><img src="logo.png" alt="Buldan's"><div class="upd">Güncelleme: ${h(fmtD(D.yayin))}<br>Stok: ${h(fmtD(D.stok_tarihi))}</div></div><div id="hx"></div></header>
    <main id="main"></main>
    <nav class="tabs"><button data-t="kat" class="${UI.tab === 'kat' ? 'on' : ''}"><span class="i">▦</span>Katalog</button>
      <button data-t="sat" class="${UI.tab === 'sat' ? 'on' : ''}"><span class="i">₺</span>Satışlar</button>
      <button data-t="bil" class="${UI.tab === 'bil' ? 'on' : ''}"><span class="i">ⓘ</span>Bilgi</button></nav>`;
  $$('nav.tabs button').forEach(b => b.onclick = () => { UI.tab = b.dataset.t; $$('nav.tabs button').forEach(x => x.classList.toggle('on', x === b)); render(); window.scrollTo(0, 0); });
  render();
}
function fmtD(s) { if (!s) return '—'; const m = String(s).match(/(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/); return m ? `${m[3]}.${m[2]}.${m[1]}${m[4] ? ' ' + m[4] + ':' + m[5] : ''}` : s; }
function render() { ({kat: renderKat, sat: renderSat, bil: renderBil})[UI.tab](); }

/* ------------------------------------------------------------------ KATALOG */
function catList() {
  const q = norm(UI.q).split(/\s+/).filter(Boolean), f = UI.f;
  const li = f.loc === '' ? -1 : +f.loc;
  let L = D.G.filter(g => {
    if ((f.seg === 'depo2') !== !/^\s*T/i.test(g.kod)) return false;
    if (q.length && !q.every(t => g.q.includes(t))) return false;
    if (f.kat && g.ana !== f.kat) return false;
    if (f.grp && g.alt !== f.grp) return false;
    if (f.sezon && g.sezon !== f.sezon) return false;
    if (f.yeni && !g.yeni) return false;
    const tot = li >= 0 ? g.st[li] : g.tot;
    if (f.stok === 'var' && tot <= 0) return false;
    if (f.stok === 'yok' && tot > 0) return false;
    if (f.stok === 'mag' && !D.mag.some(j => g.st[j] > 0)) return false;
    if (f.stok === 'depo' && !D.depo.some(j => g.st[j] > 0)) return false;
    return true;
  });
  const key = {stok: g => -(li >= 0 ? g.st[li] : g.tot), ad: g => g.ad + g.renk, kod: g => g.kod + g.renk, gorsel: g => (g.imgs.length ? 0 : 1e9) - (li >= 0 ? g.st[li] : g.tot)}[UI.sort];
  L.sort((a, b) => { const x = key(a), y = key(b); return typeof x === 'number' ? x - y : String(x).localeCompare(String(y), 'tr'); });
  return {L, li};
}
function renderKat() {
  const f = UI.f;
  const sel = (id, lab, opts, val) => `<select class="chip ${val !== '' ? 'on' : ''}" id="${id}"><option value="">${lab}</option>${opts.map(o => `<option value="${h(o[0])}" ${String(val) === String(o[0]) ? 'selected' : ''}>${h(o[1])}</option>`).join('')}</select>`;
  $('#hx').innerHTML = `<div class="chips" style="padding-top:6px"><div class="seg">${[['main', 'Stok & Katalog'], ['depo2', 'Depo 2']].map(([k, l]) => `<button class="${f.seg === k ? 'on' : ''}" data-seg="${k}">${l}</button>`).join('')}</div></div>
    <div class="search"><input type="search" id="q" placeholder="Ürün, kod, renk, barkod ara…" value="${h(UI.q)}"></div>
    <div class="chips">${[['all', 'Tümü'], ['var', 'Stokta olan'], ['mag', 'Mağazada'], ['depo', 'Depoda'], ['yok', 'Stokta yok']].map(([k, l]) => `<button class="chip ${f.stok === k ? 'on' : ''}" data-st="${k}">${l}</button>`).join('')}
      <button class="chip ${f.yeni ? 'on' : ''}" id="fy">Yeni</button></div>
    <div class="chips">${sel('fl', 'Tüm lokasyonlar', D.L.map((l, j) => [j, l.short]), f.loc)}${sel('fk', 'Kategori', D.cats.map(x => [x, x]), f.kat)}${sel('fg', 'Grup', D.alts.map(x => [x, x]), f.grp)}${sel('fs', 'Sezon', D.sezons.map(x => [x, x]), f.sezon)}
      ${sel('so', 'Sırala', [['gorsel', 'Görselli önce, stoka göre'], ['stok', 'Stok (çoktan aza)'], ['ad', 'Ürün adı'], ['kod', 'Ürün kodu']], UI.sort).replace('class="chip on"', 'class="chip"')}</div>`;
  const re = () => { UI.shown = 40; drawKat(); };
  $('#q').oninput = debounce(() => { UI.q = $('#q').value; re(); }, 200);
  $$('[data-st]').forEach(b => b.onclick = () => { f.stok = b.dataset.st; renderKat(); });
  $$('[data-seg]').forEach(b => b.onclick = () => { f.seg = b.dataset.seg; f.kat = f.grp = f.sezon = ''; UI.shown = 40; renderKat(); window.scrollTo(0, 0); });
  $('#fy').onclick = () => { f.yeni = !f.yeni; renderKat(); };
  $('#fl').onchange = e => { f.loc = e.target.value; renderKat(); };
  $('#fk').onchange = e => { f.kat = e.target.value; renderKat(); };
  $('#fg').onchange = e => { f.grp = e.target.value; renderKat(); };
  $('#fs').onchange = e => { f.sezon = e.target.value; renderKat(); };
  $('#so').onchange = e => { UI.sort = e.target.value || 'gorsel'; renderKat(); };
  drawKat();
}
function drawKat() {
  const {L, li} = catList();
  const tot = L.reduce((a, g) => a + (li >= 0 ? g.st[li] : g.tot), 0);
  $('#main').innerHTML = `<div class="sum"><span><b>${N(L.length)}</b> ürün + renk</span><span>${li >= 0 ? h(D.L[li].short) + ' stoku' : 'Toplam stok'}: <b>${N(tot)}</b></span></div>
    ${L.length ? `<div class="grid">${L.slice(0, UI.shown).map(g => card(g, li)).join('')}</div>${L.length > UI.shown ? `<button class="btn more" id="more">Daha fazla (${N(L.length - UI.shown)})</button>` : ''}` : '<div class="empty">Bu filtrelerde ürün yok.</div>'}`;
  $$('.pc', $('#main')).forEach(c => c.onclick = () => openProduct(+c.dataset.i));
  const m = $('#more'); if (m) { m.onclick = () => { UI.shown += 60; drawKat(); }; autoMore(m); }
}
function card(g, li) {
  const q = li >= 0 ? g.st[li] : g.tot;
  return `<div class="pc" data-i="${g.i}"><div class="im">${g.imgs[0] ? `<img loading="lazy" src="${IMG(g.imgs[0])}" alt="">` : '<span class="muted small">Görsel yok</span>'}
    <span class="st ${q > 0 ? '' : 'z'}">${N(q)}</span>${g.tems ? '<span class="tag">Temsili</span>' : ''}</div>
    <div class="bd"><div class="nm">${h(g.ad)}</div><div class="meta">${h(g.kod)} · ${h(g.renk)}</div><div class="row"><span class="muted">PSF</span><b>${prices(g)}</b></div></div></div>`;
}
function autoMore(btn) { if (!('IntersectionObserver' in window)) return; const io = new IntersectionObserver(es => { if (es[0].isIntersecting) { io.disconnect(); btn.click(); } }, {rootMargin: '600px'}); io.observe(btn); }
function debounce(f, ms) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => f(...a), ms); }; }

/* ------------------------------------------------------------------ ürün detayı */
function sheet(title, html) {
  const s = document.createElement('div'); s.className = 'sheet';
  s.innerHTML = `<div class="bar"><button class="btn" data-x>‹ Geri</button><b>${title}</b></div>${html}`;
  document.body.appendChild(s);
  requestAnimationFrame(() => s.classList.add('in'));
  const close = () => { s.classList.remove('in'); setTimeout(() => s.remove(), 300); };
  $('[data-x]', s).onclick = () => history.back();
  history.pushState({sheet: 1}, '');
  s._close = close;
  return s;
}
window.addEventListener('popstate', () => { const s = $$('.sheet').pop(); if (s) s._close(); });
function gallery(ids, s) {
  if (!ids.length) return '<div class="gal"><div class="noimg">Görsel bulunamadı</div></div>';
  return `<div class="gal">${ids.map(id => `<img src="${IMG(id, 'm')}" loading="lazy" alt="">`).join('')}</div>${ids.length > 1 ? `<div class="dots">${ids.map((_, i) => `<i class="${i ? '' : 'on'}"></i>`).join('')}</div>` : ''}`;
}
function bindGal(s) {
  const g = $('.gal', s); if (!g) return;
  g.onscroll = debounce(() => { const i = Math.round(g.scrollLeft / g.clientWidth); $$('.dots i', s).forEach((d, j) => d.classList.toggle('on', i === j)); }, 60);
}
function openProduct(i) {
  const g = D.G[i];
  const sibs = (D.byKod[g.kod] || []).slice().sort((a, b) => a.renk.localeCompare(b.renk, 'tr'));
  const info = (D.info || {})[g.kod] || {};
  const mx = Math.max(1, ...g.st);
  const sItem = D.sales ? D.sales.I.findIndex(x => x.gkey === g.gkey) : -1;
  let salesHtml = '';
  if (sItem >= 0) {
    const S = D.sales, y = S.lastY;
    const rows = (S.byItem[sItem] || []).filter(r => r[2] === y);
    const byK = {}; rows.forEach(r => { byK[r[1]] = (byK[r[1]] || 0) + r[4]; });
    const ks = Object.entries(byK).filter(([, a]) => a).sort((a, b) => b[1] - a[1]);
    const t = rows.reduce((a, r) => a + r[4], 0);
    salesHtml = `<h3>${y} satışları · ${N(t)} adet</h3><div class="box bars">${ks.map(([k, a]) => `<div class="b"><span>${h(S.K[k].ad)}</span><div class="tr"><i style="width:${a / Math.max(...ks.map(x => x[1])) * 100}%"></i></div><span>${N(a)}</span></div>`).join('') || '<span class="muted small">Bu yıl satış yok</span>'}
      <button class="btn" style="margin-top:8px;width:100%" id="goS">Satış ayrıntısı →</button></div>`;
  }
  const s = sheet(h(g.ad), `${gallery(g.imgs)}${g.tems ? '<div class="sec small muted" style="padding-bottom:0">Temsili görsel: bu renk fotoğraflanmamış</div>' : ''}
    <div class="sec"><h2>${h(g.ad)}</h2><div class="muted small">${h(g.ana)}${g.alt ? ' / ' + h(g.alt) : ''}</div>
      <div class="pills" style="margin-top:8px"><span class="pill">${h(g.kod)}</span><span class="pill">${h(g.renk)}</span>${g.sezon ? `<span class="pill">Sezon ${h(g.sezon)}</span>` : ''}${g.yeni ? '<span class="pill">Yeni</span>' : ''}</div>
      ${sibs.length > 1 ? `<h3>Renk seçenekleri (${sibs.length})</h3><div class="colors">${sibs.map(x => `<div class="c ${x.i === g.i ? 'on' : ''}" data-i="${x.i}">${x.imgs[0] ? `<img src="${IMG(x.imgs[0])}" loading="lazy">` : '<div class="ph"></div>'}${h(x.renk)}<br><b>${N(x.tot)}</b></div>`).join('')}</div>` : ''}
      <h3>Fiyat ve stok</h3><dl class="facts box"><dt>PSF</dt><dd class="serif" style="font-size:18px">${prices(g)}</dd><dt>Toplam stok</dt><dd><b>${N(g.tot)}</b> <span class="muted small">(depo ${N(D.depo.reduce((a, j) => a + g.st[j], 0))} · mağazalar ${N(D.mag.reduce((a, j) => a + g.st[j], 0))})</span></dd></dl>
      <h3>Mağaza / depo</h3><div class="box bars">${D.L.map((l, j) => `<div class="b"><span>${h(l.short)}</span><div class="tr"><i style="width:${g.st[j] / mx * 100}%"></i></div><span>${N(g.st[j])}</span></div>`).join('')}</div>
      <h3>Beden / ölçü bazında stok</h3><div class="box tw"><table class="t"><thead><tr><th>Beden</th>${D.L.map(l => `<th class="n">${h(l.short)}</th>`).join('')}<th class="n">Top.</th><th class="n">PSF</th></tr></thead><tbody>
        ${g.vs.map(v => `<tr><td>${h(v.beden)}<div class="muted" style="font-size:10px">${h(v.barkod)}</div></td>${v.st.map(q => `<td class="n">${q ? N(q) : '<span class="muted">0</span>'}</td>`).join('')}<td class="n"><b>${N(v.st.reduce((a, b) => a + b, 0))}</b></td><td class="n">${v.psf != null ? N(v.psf) : '—'}</td></tr>`).join('')}</tbody></table></div>
      ${info.malzeme || info.ebat || info.aciklama ? `<h3>Ürün bilgisi</h3><div class="box info">${info.malzeme ? `<p><span class="muted">İçerik:</span> ${h(info.malzeme)}</p>` : ''}${info.ebat ? `<p><span class="muted">Ebat:</span> ${h(info.ebat)}</p>` : ''}${info.aciklama ? `<p>${h(info.aciklama)}</p>` : ''}</div>` : ''}
      ${salesHtml}</div>`);
  bindGal(s);
  $$('.colors .c', s).forEach(c => c.onclick = () => { history.back(); setTimeout(() => openProduct(+c.dataset.i), 320); });
  const gs = $('#goS', s); if (gs) gs.onclick = () => openSales(sItem);
}

/* ------------------------------------------------------------------ SATIŞLAR */
function sFilter() {
  const S = D.sales, u = UI.s;
  const ys = new Set(u.years), ms = new Set(u.months);
  const kOK = S.K.map(k => (u.tip === 'all' || k.tip === u.tip) && (!u.kanal || k.ad === u.kanal));
  const lastD = S.lastD;
  const inP = r => ys.has(r[2]) && (ms.size ? ms.has(r[3]) : true);
  const inLY = r => ys.has(r[2] + 1) && (ms.size ? ms.has(r[3]) : (u.years.length === 1 && u.years[0] === S.lastY ? r[3] <= S.lastM : true));
  return {kOK, inP, inLY};
}
function sAgg() {
  const S = D.sales, {kOK, inP, inLY} = sFilter();
  const it = new Map(), kan = new Map();
  let ta = 0, tt = 0, la = 0, lt = 0;
  for (const r of S.rows) {
    if (!kOK[r[1]]) continue;
    const p = inP(r), l = inLY(r);
    if (!p && !l) continue;
    let x = it.get(r[0]); if (!x) it.set(r[0], x = {i: r[0], a: 0, t: 0, la: 0, lt: 0});
    let k = kan.get(r[1]); if (!k) kan.set(r[1], k = {k: r[1], a: 0, t: 0, la: 0, lt: 0});
    if (p) { x.a += r[4]; x.t += r[5]; k.a += r[4]; k.t += r[5]; ta += r[4]; tt += r[5]; }
    if (l) { x.la += r[4]; x.lt += r[5]; k.la += r[4]; k.lt += r[5]; la += r[4]; lt += r[5]; }
  }
  return {items: [...it.values()], kan: [...kan.values()], ta, tt, la, lt};
}
function periodTxt() {
  const u = UI.s, S = D.sales;
  const ms = u.months.slice().sort((a, b) => a - b);
  return (ms.length ? ms.map(m => AY[m]).join(', ') + ' ' : (u.years.length === 1 && u.years[0] === S.lastY ? '01.01–' + fmtD(S.lastD).slice(0, 5) + ' ' : '')) + u.years.join(', ');
}
function renderSat() {
  if (!D.sales) { $('#hx').innerHTML = ''; $('#main').innerHTML = '<div class="empty">Satış verisi yok.</div>'; return; }
  const S = D.sales, u = UI.s;
  const months = [...new Set(S.rows.filter(r => u.years.includes(r[2])).map(r => r[3]))].sort((a, b) => a - b);
  const stores = S.K.filter(k => k.tip === 'magaza').sort((a, b) => (S.order[a.ad] ?? 99) - (S.order[b.ad] ?? 99));
  const onl = S.K.filter(k => k.tip === 'online');
  $('#hx').innerHTML = `<div class="search"><input type="search" id="sq" placeholder="Satışlarda ürün ara…" value="${h(u.q)}"></div>
    <div class="chips">${S.years.map(y => `<button class="chip ${u.years.includes(y) ? 'on' : ''}" data-y="${y}">${y}</button>`).join('')}<button class="chip ${!u.months.length ? 'on' : ''}" data-m="0">Tüm dönem</button>${months.map(m => `<button class="chip ${u.months.includes(m) ? 'on' : ''}" data-m="${m}">${AY[m].slice(0, 3)}</button>`).join('')}</div>
    <div class="chips"><div class="seg">${[['all', 'Tümü'], ['magaza', 'Mağaza'], ['online', 'Online']].map(([k, l]) => `<button class="${u.tip === k ? 'on' : ''}" data-tp="${k}">${l}</button>`).join('')}</div>
      <select class="chip ${u.kanal ? 'on' : ''}" id="sk"><option value="">Tüm ${u.tip === 'magaza' ? 'mağazalar' : u.tip === 'online' ? 'online kanallar' : 'kanallar'}</option>
        ${u.tip !== 'online' ? `<optgroup label="Mağazalar">${stores.map(k => `<option ${u.kanal === k.ad ? 'selected' : ''}>${h(k.ad)}</option>`).join('')}</optgroup>` : ''}
        ${u.tip !== 'magaza' ? `<optgroup label="Online">${onl.map(k => `<option ${u.kanal === k.ad ? 'selected' : ''}>${h(k.ad)}</option>`).join('')}</optgroup>` : ''}</select>
      <select class="chip" id="ss">${[['tutar', 'Tutara göre'], ['adet', 'Adede göre'], ['artan', 'En çok artan'], ['dusen', 'En çok düşen']].map(([k, l]) => `<option value="${k}" ${u.sort === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>`;
  const re = () => { u.shown = 30; renderSat(); };
  $$('[data-y]').forEach(b => b.onclick = () => { const y = +b.dataset.y; u.years = u.years.includes(y) ? (u.years.length > 1 ? u.years.filter(x => x !== y) : u.years) : [...u.years, y].sort(); re(); });
  $$('[data-m]').forEach(b => b.onclick = () => { const m = +b.dataset.m; u.months = !m ? [] : (u.months.includes(m) ? u.months.filter(x => x !== m) : [...u.months, m]); re(); });
  $$('[data-tp]').forEach(b => b.onclick = () => { u.tip = b.dataset.tp; const k = S.K.find(x => x.ad === u.kanal); if (k && u.tip !== 'all' && k.tip !== u.tip) u.kanal = ''; re(); });
  $('#sk').onchange = e => { u.kanal = e.target.value; re(); };
  $('#ss').onchange = e => { u.sort = e.target.value; re(); };
  $('#sq').oninput = debounce(() => { u.q = $('#sq').value; u.shown = 30; drawSat(); }, 200);
  drawSat();
}
function drawSat() {
  const S = D.sales, u = UI.s, A = sAgg();
  const q = norm(u.q).split(/\s+/).filter(Boolean);
  let items = A.items.filter(x => x.a || x.t).map(x => Object.assign(x, S.I[x.i]));
  if (q.length) items = items.filter(x => q.every(t => x.q.includes(t)));
  const key = {tutar: x => -x.t, adet: x => -x.a, artan: x => -(pct(x.t, x.lt) ?? -1e9), dusen: x => (pct(x.t, x.lt) ?? 1e9)}[u.sort];
  items.sort((a, b) => key(a) - key(b));
  const kan = A.kan.filter(k => k.t || k.lt).sort((a, b) => (S.K[a.k].tip === S.K[b.k].tip ? b.t - a.t : S.K[a.k].tip === 'magaza' ? -1 : 1));
  const km = Math.max(1, ...kan.map(k => k.t));
  const title = (u.kanal || {all: 'Tüm kanallar', magaza: 'Tüm mağazalar', online: 'Tüm online'}[u.tip]) + ' · ' + periodTxt();
  $('#main').innerHTML = `<div class="sum"><span><b>${h(title)}</b></span></div>
    <div class="kpis"><div class="kpi"><div class="l">Satış tutarı</div><div class="v">${TLk(A.tt)}</div><div class="s">geçen yıl ${TLk(A.lt)} · ${PCT(pct(A.tt, A.lt))}</div></div>
      <div class="kpi"><div class="l">Satış adedi</div><div class="v">${N(A.ta)}</div><div class="s">geçen yıl ${N(A.la)} · ${PCT(pct(A.ta, A.la))}</div></div></div>
    ${!u.kanal && kan.length > 1 ? `<div class="box kan" style="margin-bottom:10px">${kan.map(k => `<div class="k" data-k="${h(S.K[k.k].ad)}"><span>${h(S.K[k.k].ad)} <span class="muted small">${S.K[k.k].tip === 'online' ? 'online' : ''}</span></span><b>${TLk(k.t)}</b><span class="small">${PCT(pct(k.t, k.lt))}</span><div class="bar"><i style="width:${Math.max(0, k.t) / km * 100}%"></i></div></div>`).join('')}</div>` : ''}
    <div class="sum"><span><b>${N(items.length)}</b> ürün satıldı</span><span class="muted">tutarlar KDV hariç</span></div>
    <div class="list">${items.slice(0, u.shown).map(x => `<div class="it" data-i="${x.i}">${x.img ? `<img loading="lazy" src="${IMG(x.img)}">` : '<div class="ph"></div>'}
      <div><div class="nm">${h(x.ad)}</div><div class="muted small">${h(x.kod)} · ${h(x.renk)}</div></div>
      <div class="r"><b>${N(x.a)} ad.</b>${TL(x.t)}<br>${PCT(pct(x.t, x.lt))}</div></div>`).join('') || '<div class="empty">Bu dönemde satış yok.</div>'}</div>
    ${items.length > u.shown ? `<button class="btn more" id="smore">Daha fazla (${N(items.length - u.shown)})</button>` : ''}`;
  $$('.kan .k').forEach(r => r.onclick = () => { UI.s.kanal = r.dataset.k; const k = S.K.find(x => x.ad === r.dataset.k); UI.s.tip = k.tip; renderSat(); window.scrollTo(0, 0); });
  $$('.list .it').forEach(r => r.onclick = () => openSales(+r.dataset.i));
  const m = $('#smore'); if (m) { m.onclick = () => { u.shown += 40; drawSat(); }; autoMore(m); }
}
function openSales(si) {
  const S = D.sales, it = S.I[si], u = UI.s, {inP, inLY} = sFilter();
  const rows = S.byItem[si] || [];
  const byK = new Map();
  let ta = 0, tt = 0, la = 0, lt = 0;
  for (const r of rows) {
    const p = inP(r), l = inLY(r); if (!p && !l) continue;
    let k = byK.get(r[1]); if (!k) byK.set(r[1], k = {a: 0, t: 0, la: 0, lt: 0});
    if (p) { k.a += r[4]; k.t += r[5]; ta += r[4]; tt += r[5]; } if (l) { k.la += r[4]; k.lt += r[5]; la += r[4]; lt += r[5]; }
  }
  const g = it.gi >= 0 ? D.G[it.gi] : null;
  const ks = [...byK.entries()].filter(([, k]) => k.a || k.la).sort((a, b) => (S.K[a[0]].tip === S.K[b[0]].tip ? b[1].a - a[1].a : S.K[a[0]].tip === 'magaza' ? -1 : 1));
  const stockOf = name => { if (!g) return null; const j = D.L.findIndex(l => l.short === name); return j >= 0 ? g.st[j] : null; };
  const sec = (tip, lab) => { const r = ks.filter(([k]) => S.K[k].tip === tip); if (!r.length) return '';
    return `<tr class="grp"><td colspan="5">${lab}</td></tr>${r.map(([k, x]) => `<tr><td>${h(S.K[k].ad)}</td><td class="n"><b>${N(x.a)}</b></td><td class="n">${TL(x.t)}</td><td class="n muted">${N(x.la)}</td><td class="n">${tip === 'magaza' ? (stockOf(S.K[k].ad) ?? '—') : ''}</td></tr>`).join('')}`; };
  const bed = {}; (S.beden || []).forEach(r => { if (r[0] === si && u.years.includes(r[2]) && (!u.months.length || u.months.includes(r[3]))) bed[r[1]] = (bed[r[1]] || 0) + r[4]; });
  const months = {}; rows.forEach(r => { const key = r[2] + '-' + r[3]; months[key] = (months[key] || 0) + r[4]; });
  const y = S.lastY, mm = Math.max(1, ...Object.values(months));
  const imgs = g ? g.imgs : (it.img ? [it.img] : []);
  const s = sheet(h(it.ad), `${gallery(imgs)}<div class="sec"><h2>${h(it.ad)}</h2><div class="muted small">${h(it.kod)} · ${h(it.renk)} · ${h(it.kat || '')}</div>
    <div class="muted small" style="margin-top:6px">${h((u.kanal || {all: 'Tüm kanallar', magaza: 'Tüm mağazalar', online: 'Tüm online'}[u.tip]) + ' · ' + periodTxt())}</div>
    <div class="kpis" style="margin-top:10px"><div class="kpi"><div class="l">Adet</div><div class="v">${N(ta)}</div><div class="s">geçen yıl ${N(la)} · ${PCT(pct(ta, la))}</div></div>
      <div class="kpi"><div class="l">Tutar</div><div class="v">${TLk(tt)}</div><div class="s">geçen yıl ${TLk(lt)} · ${PCT(pct(tt, lt))}</div></div></div>
    <h3>Mağaza ve online kanallara göre</h3><div class="box tw"><table class="t"><thead><tr><th>Kanal</th><th class="n">Adet</th><th class="n">Tutar</th><th class="n">Geç. yıl</th><th class="n">Stok</th></tr></thead><tbody>${sec('magaza', 'Mağazalar')}${sec('online', 'Online')}</tbody></table></div>
    ${Object.keys(bed).length ? `<h3>Bedene göre</h3><div class="pills">${Object.entries(bed).filter(([, a]) => a).sort((a, b) => b[1] - a[1]).map(([b, a]) => `<span class="pill">${h(b)}: <b>${N(a)}</b></span>`).join('')}</div>` : ''}
    <h3>Aylara göre adet (${y - 1} gri · ${y} yeşil)</h3><div class="box"><div class="mon">${Array.from({length: 12}, (_, i) => { const a = months[(y - 1) + '-' + (i + 1)] || 0, b = months[y + '-' + (i + 1)] || 0;
      return `<div><span style="display:flex;gap:1px;align-items:flex-end;height:70px;width:100%;justify-content:center"><i class="ly" style="height:${Math.max(0, a) / mm * 100}%;width:40%"></i><i style="height:${Math.max(0, b) / mm * 100}%;width:40%"></i></span>${AY[i + 1].slice(0, 1)}</div>`; }).join('')}</div></div>
    ${g ? '<button class="btn" style="width:100%;margin-top:12px" id="goP">Stok kartını aç →</button>' : '<div class="muted small" style="margin-top:12px">Bu ürün stok panelinde yok.</div>'}</div>`);
  bindGal(s);
  const gp = $('#goP', s); if (gp) gp.onclick = () => openProduct(g.i);
}

/* ------------------------------------------------------------------ BİLGİ */
function renderBil() {
  $('#hx').innerHTML = '';
  const st = D.G.reduce((a, g) => a + g.tot, 0);
  $('#main').innerHTML = `<div class="box info"><p class="serif" style="font-size:20px">Buldan's Showroom</p>
      <p>Son yayın: <b>${h(fmtD(D.yayin))}</b><br>Stok tarihi: <b>${h(fmtD(D.stok_tarihi))}</b>${D.stok_kaynak ? `<br><span class="muted small">${h(D.stok_kaynak)}</span>` : ''}</p>
      <p>${N(D.G.length)} ürün + renk · ${N(D.v_.length)} varyant · toplam stok ${N(st)}</p>
      ${D.sales ? `<p>Satışlar: ${h(fmtD(D.sales.ilk))} – ${h(fmtD(D.sales.son))}</p>` : ''}
      <p class="muted small">Veriler ofisteki bilgisayarda her güncellendiğinde bu uygulama da birkaç dakika içinde güncellenir. Bilgisayar kapalıyken son yayınlanan veriler görünür. İnternet yokken son indirilen veriler açılır.</p>
      <p class="muted small">Stok, fiyat, görsel ve satış dosyası güncellemeleri ile PDF/Excel çıktıları bilgisayardaki panelden yapılır.</p></div>
    <button class="btn wide" style="margin:12px 0" id="rf">↻ Verileri şimdi yenile</button>
    <button class="btn wide" id="lo">Bu cihazda çıkış yap</button>
    <div class="box info" style="margin-top:12px"><p><b>Ana ekrana ekleme</b></p><p class="small">iPhone: Safari'de <b>Paylaş</b> (□↑) → <b>Ana Ekrana Ekle</b>.<br>Android: Chrome'da <b>⋮</b> → <b>Uygulamayı yükle</b> / <b>Ana ekrana ekle</b>.</p></div>`;
  $('#rf').onclick = async () => { $('#rf').textContent = 'Yenileniyor…'; try { await load(); toast('Veriler güncel: ' + fmtD(D.yayin)); shell(); } catch (e) { toast(e.message); } };
  $('#lo').onclick = () => { localStorage.removeItem(KEYSTORE); D = null; lock(); };
}

/* ------------------------------------------------------------------ giriş */
function lock(msg) {
  $('#app').innerHTML = `<div class="lock"><img src="logo.png" alt="Buldan's"><h1>SHOWROOM</h1><div class="muted small">Ürün, stok ve satış paneli</div>
    <form id="lf" style="width:100%;display:flex;flex-direction:column;align-items:center;gap:12px"><input type="password" id="pw" placeholder="Parola" autocomplete="current-password" autofocus>
    <div class="err" id="er">${h(msg || '')}</div><button class="btn primary wide" id="go">Giriş</button></form></div>`;
  $('#lf').onsubmit = async e => {
    e.preventDefault(); const b = $('#go'); b.disabled = true; b.textContent = 'Açılıyor…'; $('#er').textContent = '';
    try { await load($('#pw').value); shell(); } catch (er) { $('#er').textContent = er.message; b.disabled = false; b.textContent = 'Giriş'; }
  };
}
async function start() {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  if (!window.crypto || !crypto.subtle || !window.DecompressionStream) { lock('Bu tarayıcı desteklenmiyor. Güncel Safari veya Chrome kullanın.'); return; }
  $('#app').innerHTML = '<div class="lock"><img src="logo.png" alt=""><div class="spin"></div></div>';
  try { if (await load()) { shell(); checkUpdates(); return; } } catch (e) { return lock(e.message); }
  lock();
}
// uygulama açıkken yeni yayın varsa sessizce yenile
function checkUpdates() {
  setInterval(async () => {
    try { const r = await fetch('surum.json?t=' + Date.now(), {cache: 'no-store'}); const j = await r.json();
      if (D && j.yayin && j.yayin !== D.yayin) { await load(); shell(); toast('Veriler güncellendi'); } } catch (e) {}
  }, 120000);
  document.addEventListener('visibilitychange', async () => { if (document.visibilityState === 'visible' && D) {
    try { const j = await (await fetch('surum.json?t=' + Date.now(), {cache: 'no-store'})).json(); if (j.yayin !== D.yayin) { await load(); shell(); toast('Veriler güncellendi'); } } catch (e) {} } });
}
start();
