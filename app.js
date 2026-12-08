/* Own Beauty Inventory: the whole app page. Talks only to api.php. */
"use strict";
const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const num = v => { const n = parseFloat(v); return isFinite(n) ? n : 0; };
const tk = n => "৳" + Math.round(num(n)).toLocaleString("en-IN");
const tk2 = n => "৳" + (Math.round(num(n) * 100) / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 });
const when = ms => { const d = new Date(ms); return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) + " " + d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }); };
const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
const TOKEN = document.querySelector('meta[name="inv-t"]').content;

const S = { products: null, byId: {}, low: 10, shop: "", types: {}, ed: {}, f: { q: "", cat: "", view: "all", sort: "name", page: 1 }, h: { type: "", from: "", to: "", pid: "", page: 1 }, busy: false };

/* ---------- server ---------- */
async function api(a, body, params) {
  const q = new URLSearchParams({ a, ...(params || {}) });
  const r = await fetch("api.php?" + q, body ? { method: "POST", headers: { "Content-Type": "application/json", "X-INV": TOKEN }, body: JSON.stringify(body), credentials: "same-origin" } : { credentials: "same-origin" });
  let d = {}; try { d = await r.json(); } catch (e) { }
  if (r.status === 401 && d.login) { location.href = "login.php"; throw new Error(d.error); }
  if (!r.ok || d.error) throw new Error(d.error || "Could not reach the server (" + r.status + ")");
  return d;
}
async function loadProducts(force) {
  if (S.products && !force) return;
  const d = await api("products");
  S.products = d.products; S.low = d.low; S.shop = d.shop; S.byId = {};
  d.products.forEach(p => S.byId[p.id] = p);
}
async function loadMe() { const d = await api("me"); S.types = d.types; S.low = d.low; S.shop = d.shop; }

/* ---------- small pieces ---------- */
function toast(msg, bad) { const t = $("#toast"); t.textContent = msg; t.className = "toast" + (bad ? " bad" : ""); t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => t.hidden = true, bad ? 6000 : 3000); }
function img(p) {
  const s = /^https?:\/\//.test(p.img) ? p.img : /^\//.test(p.img) ? S.shop + p.img : S.shop + "/img/" + encodeURIComponent(p.id) + ".webp";
  return `<img src="${esc(s)}" alt="" loading="lazy" onerror="this.replaceWith(Object.assign(document.createElement('span'),{textContent:'${esc((p.b || p.n || "?").slice(0, 1).toUpperCase())}'}))">`;
}
function qtyState(q) { return q <= 0 ? ["out", "Out of stock"] : q <= S.low ? ["low", "Low"] : ["ok", "In stock"]; }
function pager(page, pages, attr) {
  if (pages <= 1) return "";
  return `<div class="pager"><button type="button" class="btn ghost" ${attr}="${page - 1}" ${page <= 1 ? "disabled" : ""}>← Back</button><span>Page ${page} of ${pages}</span><button type="button" class="btn ghost" ${attr}="${page + 1}" ${page >= pages ? "disabled" : ""}>Next →</button></div>`;
}
function modal(html) { const m = $("#modal"); m.innerHTML = `<div class="mbox" role="dialog" aria-modal="true">${html}</div>`; m.hidden = false; const f = $("input,select,textarea", m); f && f.focus(); }
function closeModal() { $("#modal").hidden = true; $("#modal").innerHTML = ""; }
const typeLabel = t => S.types[t] || t;
const signed = n => (n > 0 ? "+" : n < 0 ? "−" : "") + Math.abs(n);

/* values of one product with unsaved edits on top */
function vals(p) {
  const e = S.ed[p.id] || {}, has = k => Object.prototype.hasOwnProperty.call(e, k);
  const cost = has("cost") ? e.cost : p.cost ?? "", reg = has("reg") ? e.reg : p.reg, disc = has("disc") ? e.disc : p.disc ?? "", qty = has("qty") ? e.qty : p.qty;
  const r = num(reg), d = num(disc), sale = d > 0 && d < r ? d : r, c = cost === "" || cost === null ? null : num(cost);
  return { cost, reg, disc, qty, sale, c, profit: c == null ? null : sale - c, margin: c == null || !sale ? null : (sale - c) / sale * 100, bad: d > 0 && d >= r };
}

/* ---------- views ---------- */
const V = {};

V.dashboard = async () => {
  await loadProducts(true);
  const d = await api("dashboard");
  let units = 0, atCost = 0, atSale = 0, noCost = 0, low = [], out = 0, loss = 0;
  S.products.forEach(p => { const q = Math.max(0, p.qty), v = vals(p); units += q; atSale += q * v.sale; if (v.c == null) noCost++; else { atCost += q * v.c; if (v.profit < 0) loss++; } if (q <= 0) out++; else if (q <= S.low) low.push(p); });
  low.sort((a, b) => a.qty - b.qty);
  const m = {}; d.month.moves.forEach(x => m[x.type] = { q: num(x.q), n: num(x.n) });
  const tile = (label, value, sub, href, cls = "") => `<a class="tile ${cls}" ${href ? `href="${href}"` : ""}><small>${label}</small><b>${value}</b>${sub ? `<span>${sub}</span>` : ""}</a>`;
  const go = view => `#stock?view=${view}`;
  return `<div class="head"><h1>Dashboard</h1><div class="acts"><a class="btn" href="#purchase-new">+ New purchase</a><a class="btn ghost" href="#stock">Stock &amp; prices</a></div></div>
  <div class="tiles">
    ${tile("Products", S.products.length.toLocaleString("en-IN"), units.toLocaleString("en-IN") + " pieces in stock", "#stock")}
    ${tile("Stock value (purchase price)", tk(atCost), noCost ? `${noCost} products have no purchase price` : "All products have a purchase price", noCost ? go("nocost") : "#stock")}
    ${tile("Stock value (selling price)", tk(atSale), atCost ? "Expected profit " + tk(atSale - atCost) : "", "#stock")}
    ${tile("Low stock", low.length, `${S.low} or fewer left`, go("low"), low.length ? "warn" : "")}
    ${tile("Out of stock", out, "", go("out"), out ? "bad" : "")}
    ${tile("Selling at a loss", loss, "Price below purchase price", go("loss"), loss ? "bad" : "")}
    ${tile("Bought this month", tk(d.month.bought), d.month.purchases + " purchases", "#purchases")}
    ${tile("Due to suppliers", tk(d.due), "Not paid yet", "#suppliers", d.due > 0 ? "warn" : "")}
  </div>
  <div class="grid2">
    <section class="panel"><div class="ph"><h2>Running low</h2><a href="${go("low")}">See all →</a></div>
      ${low.length ? `<ul class="list">${low.slice(0, 10).map(p => `<li><span class="pic">${img(p)}</span><span class="grow"><b>${esc(p.n)}</b><small class="muted">${esc(p.c)}</small></span><b class="st low">${p.qty} left</b><button type="button" class="btn sm" data-move="${esc(p.id)}" data-type="in">+ Stock in</button></li>`).join("")}</ul>` : `<p class="muted">Nothing is running low.</p>`}
    </section>
    <section class="panel"><div class="ph"><h2>Latest stock changes</h2><a href="#history">All history →</a></div>
      ${d.recent.length ? `<ul class="list">${d.recent.map(r => `<li><span class="grow"><b>${esc(r.name)}</b><small class="muted">${esc(typeLabel(r.type))}${r.note ? " · " + esc(r.note) : ""} · ${when(r.created)} · ${esc(r.user)}</small></span><b class="chg ${r.qty < 0 ? "neg" : "pos"}">${signed(r.qty)}</b></li>`).join("")}</ul>` : `<p class="muted">No changes yet. Changes made here (stock in, stock out, purchases) show up in this list.</p>`}
      <p class="muted sm">This month: ${num(m.purchase?.q) + num(m.in?.q)} pieces in · ${Math.abs(num(m.out?.q) + num(m.sale?.q))} out · ${Math.abs(num(m.damage?.q))} damaged</p>
    </section>
  </div>`;
};

function stockList() {
  const F = S.f, q = F.q.trim().toLowerCase();
  let L = S.products.filter(p => (!q || (p.n + " " + p.b + " " + p.sku + " " + p.id).toLowerCase().includes(q)) && (!F.cat || p.c === F.cat));
  const test = { low: v => num(v.qty) > 0 && num(v.qty) <= S.low, out: v => num(v.qty) <= 0, nocost: v => v.c == null, loss: v => v.c != null && v.profit < 0, thin: v => v.c != null && v.profit >= 0 && v.margin < 15, edited: (v, p) => !!S.ed[p.id] }[F.view];
  if (test) L = L.filter(p => test(vals(p), p));
  const sorts = { name: (a, b) => a.n.localeCompare(b.n), qty: (a, b) => num(vals(a).qty) - num(vals(b).qty), qtyd: (a, b) => num(vals(b).qty) - num(vals(a).qty), margin: (a, b) => (vals(a).margin ?? 1e9) - (vals(b).margin ?? 1e9), value: (a, b) => num(vals(b).qty) * (vals(b).c ?? 0) - num(vals(a).qty) * (vals(a).c ?? 0), sold: (a, b) => b.sold - a.sold };
  return L.sort(sorts[F.sort] || sorts.name);
}
V.stock = async params => {
  await loadProducts();
  const F = S.f; if (params.view) { F.view = params.view; F.page = 1; }
  const cats = [...new Set(S.products.map(p => p.c).filter(Boolean))].sort();
  const count = k => k === "all" ? S.products.length : S.products.filter(p => { const v = vals(p); return { low: num(v.qty) > 0 && num(v.qty) <= S.low, out: num(v.qty) <= 0, nocost: v.c == null, loss: v.c != null && v.profit < 0, thin: v.c != null && v.profit >= 0 && v.margin < 15, edited: !!S.ed[p.id] }[k]; }).length;
  const chips = [["all", "All"], ["low", "Low stock"], ["out", "Out of stock"], ["nocost", "No purchase price"], ["loss", "Selling at a loss"], ["thin", "Profit under 15%"], ["edited", "Not saved"]];
  const list = stockList(), per = 50, pages = Math.max(1, Math.ceil(list.length / per)); if (F.page > pages) F.page = 1;
  const nEd = Object.keys(S.ed).length;
  const inp = (id, k, v, ph, lbl) => `<input class="in num" type="number" inputmode="decimal" min="0" step="${k === "qty" ? 1 : "any"}" data-ed="${esc(id)}|${k}" value="${v === "" || v == null ? "" : esc(v)}" placeholder="${ph}" aria-label="${esc(lbl)}">`;
  const rows = list.slice((F.page - 1) * per, F.page * per).map(p => {
    const v = vals(p), [sc, st] = qtyState(num(v.qty));
    return `<tr class="${S.ed[p.id] ? "edited" : ""}" data-row="${esc(p.id)}">
      <td class="pic">${img(p)}</td>
      <td class="name"><b>${esc(p.n)}</b><small class="muted">${esc(p.c)}${p.sku ? " · SKU " + esc(p.sku) : ""}${p.wsOut ? ` · <span class="st out">Out at wholesale</span>` : ""}</small></td>
      <td data-l="Purchase">${inp(p.id, "cost", v.cost, "৳ cost", "Purchase price of " + p.n)}</td>
      <td data-l="Regular">${inp(p.id, "reg", v.reg, "৳ price", "Regular price of " + p.n)}</td>
      <td data-l="Discount">${inp(p.id, "disc", v.disc, "none", "Discount price of " + p.n)}<small class="bad-note" ${v.bad ? "" : "hidden"}>Must be less than regular</small></td>
      <td data-l="Qty">${inp(p.id, "qty", v.qty, "0", "Quantity of " + p.n)}<small class="st ${sc}">${st}</small></td>
      <td data-l="Profit" class="profit">${profitHtml(v)}</td>
      <td class="rowacts"><button type="button" class="btn sm" data-move="${esc(p.id)}" data-type="in" title="Stock in">+ In</button><button type="button" class="btn sm ghost" data-move="${esc(p.id)}" data-type="out" title="Stock out">− Out</button><a class="btn sm ghost" href="#history?pid=${encodeURIComponent(p.id)}" title="History">↻</a></td></tr>`;
  }).join("");
  return `<div class="head"><h1>Stock &amp; prices</h1><div class="acts"><button type="button" class="btn ghost" data-act="csv">Download CSV</button></div></div>
  <div class="filters"><input class="in" type="search" placeholder="Search name, brand, SKU…" value="${esc(F.q)}" data-f="q" aria-label="Search products">
    <select class="in" data-f="cat" aria-label="Category"><option value="">All categories</option>${cats.map(c => `<option ${c === F.cat ? "selected" : ""}>${esc(c)}</option>`).join("")}</select>
    <select class="in" data-f="sort" aria-label="Sort">${[["name", "Name A–Z"], ["qty", "Quantity: lowest first"], ["qtyd", "Quantity: highest first"], ["margin", "Profit %: lowest first"], ["value", "Stock value: highest first"], ["sold", "Best sellers"]].map(([k, l]) => `<option value="${k}" ${F.sort === k ? "selected" : ""}>${l}</option>`).join("")}</select></div>
  <div class="chips">${chips.map(([k, l]) => `<button type="button" class="chip ${F.view === k ? "on" : ""}" data-view="${k}"><b>${count(k)}</b>${l}</button>`).join("")}</div>
  <div class="savebar" ${nEd ? "" : "hidden"}><span><b>${nEd}</b> product${nEd === 1 ? "" : "s"} changed, not saved yet</span><button type="button" class="btn ghost" data-act="undo">Undo</button><button type="button" class="btn" data-act="save" ${S.busy ? "disabled" : ""}>${S.busy ? "Saving…" : "Save changes"}</button></div>
  <div class="panel tablewrap">${list.length ? `<table class="stock"><thead><tr><th></th><th>Product</th><th>Purchase price</th><th>Regular price</th><th>Discount price</th><th>Quantity</th><th>Profit / piece</th><th></th></tr></thead><tbody>${rows}</tbody></table>` : `<p class="muted pad">No products match.</p>`}</div>
  ${pager(F.page, pages, "data-page")}
  <p class="muted sm">Prices and quantities saved here show on the shop at once. Purchase prices are private: customers never see them. Quantities changed in the table are saved in the history as "Count correction".</p>`;
};
function profitHtml(v) {
  if (v.c == null) return `<span class="muted">Add purchase price</span>`;
  const cls = v.profit < 0 ? "neg" : v.margin < 15 ? "thin" : "pos";
  return `<b class="pf ${cls}">${v.profit < 0 ? "−" : ""}${tk2(Math.abs(v.profit))}</b><small>${v.margin == null ? "" : v.margin.toFixed(0) + "%"}</small>`;
}

V.history = async params => {
  await loadProducts(); const H = S.h;
  const pid = params.pid || ""; if (pid !== H.pid) { H.pid = pid; H.page = 1; }
  const d = await api("moves", null, { type: H.type, from: H.from, to: H.to, pid: H.pid, page: H.page });
  S.types = d.types; const p = H.pid ? S.byId[H.pid] : null;
  return `<div class="head"><h1>Stock history</h1></div>
  ${p ? `<div class="notice">Showing only <b>${esc(p.n)}</b> (now ${p.qty} in stock). <a href="#history?pid=">Show all products</a></div>` : ""}
  <div class="filters"><select class="in" data-h="type" aria-label="Type"><option value="">Every kind of change</option>${Object.entries(d.types).map(([k, l]) => `<option value="${k}" ${H.type === k ? "selected" : ""}>${esc(l)}</option>`).join("")}</select>
    <label class="lbl">From <input class="in" type="date" data-h="from" value="${esc(H.from)}"></label><label class="lbl">To <input class="in" type="date" data-h="to" value="${esc(H.to)}"></label></div>
  <div class="panel tablewrap">${d.moves.length ? `<table class="hist"><thead><tr><th>When</th><th>Product</th><th>What</th><th>Change</th><th>Stock</th><th>Note</th><th>By</th></tr></thead><tbody>${d.moves.map(r => `<tr>
    <td data-l="When">${when(r.created)}</td><td data-l="Product"><a href="#history?pid=${encodeURIComponent(r.pid)}">${esc(r.name)}</a></td><td data-l="What">${esc(typeLabel(r.type))}${r.ref ? ` <a href="#purchase-${r.ref}">#${r.ref}</a>` : ""}</td>
    <td data-l="Change"><b class="chg ${r.qty < 0 ? "neg" : "pos"}">${signed(r.qty)}</b></td><td data-l="Stock">${r.qty_before} → ${r.qty_after}</td><td data-l="Note">${esc(r.note)}${r.cost != null ? ` <small class="muted">@ ${tk2(r.cost)}</small>` : ""}</td><td data-l="By">${esc(r.user)}</td></tr>`).join("")}</tbody></table>` : `<p class="muted pad">No stock changes found.</p>`}</div>
  ${pager(H.page, d.pages, "data-hpage")}
  <p class="muted sm">${d.total} change${d.total === 1 ? "" : "s"}. Only changes made in this inventory are listed. Orders on the shop change the quantity on the shop's side.</p>`;
};

V.suppliers = async () => {
  const d = await api("suppliers"); S.suppliers = d.suppliers;
  return `<div class="head"><h1>Suppliers</h1><div class="acts"><button type="button" class="btn" data-sup="0">+ Add supplier</button></div></div>
  <div class="panel tablewrap">${d.suppliers.length ? `<table><thead><tr><th>Name</th><th>Phone</th><th>Purchases</th><th>Total bought</th><th>Due</th><th></th></tr></thead><tbody>${d.suppliers.map(s => `<tr>
    <td data-l="Name"><b>${esc(s.name)}</b>${s.address ? `<small class="muted">${esc(s.address)}</small>` : ""}</td><td data-l="Phone">${s.phone ? `<a href="tel:${esc(s.phone)}">${esc(s.phone)}</a>` : "—"}</td>
    <td data-l="Purchases"><a href="#purchases?supplier=${s.id}">${s.n}</a></td><td data-l="Total">${tk(s.total)}</td><td data-l="Due"><b class="${s.due > 0 ? "neg" : ""}">${tk(s.due)}</b></td>
    <td class="rowacts"><button type="button" class="btn sm ghost" data-sup="${s.id}">Edit</button><a class="btn sm" href="#purchase-new?supplier=${s.id}">+ Purchase</a></td></tr>`).join("")}</tbody></table>` : `<p class="muted pad">No suppliers yet. Add the shops and companies you buy from, so every purchase shows who it came from and what you still owe.</p>`}</div>`;
};
function supplierForm(id) {
  const s = (S.suppliers || []).find(x => x.id === id) || { id: 0, name: "", phone: "", address: "", note: "" };
  modal(`<form data-form="supplier"><h2>${s.id ? "Edit supplier" : "Add supplier"}</h2><input type="hidden" name="id" value="${s.id}">
    <label>Name<input class="in" name="name" required maxlength="120" value="${esc(s.name)}"></label>
    <label>Phone<input class="in" name="phone" maxlength="40" value="${esc(s.phone)}"></label>
    <label>Address<input class="in" name="address" maxlength="250" value="${esc(s.address)}"></label>
    <label>Note<input class="in" name="note" maxlength="250" value="${esc(s.note)}"></label>
    <div class="macts">${s.id && !s.n ? `<button type="button" class="btn ghost danger" data-supdel="${s.id}">Delete</button>` : ""}<span class="grow"></span><button type="button" class="btn ghost" data-act="close">Cancel</button><button class="btn">Save</button></div></form>`);
}

V.purchases = async params => {
  const d = await api("purchases", null, params.supplier ? { supplier: params.supplier } : {});
  const sum = d.purchases.reduce((a, p) => a + p.total, 0), due = d.purchases.reduce((a, p) => a + p.total - p.paid, 0);
  return `<div class="head"><h1>Purchases</h1><div class="acts"><a class="btn" href="#purchase-new${params.supplier ? "?supplier=" + esc(params.supplier) : ""}">+ New purchase</a></div></div>
  ${params.supplier ? `<div class="notice">Showing one supplier only. <a href="#purchases">Show all</a></div>` : ""}
  <div class="panel tablewrap">${d.purchases.length ? `<table><thead><tr><th>#</th><th>Date</th><th>Supplier</th><th>Invoice no.</th><th>Items</th><th>Total</th><th>Paid</th><th>Due</th></tr></thead><tbody>${d.purchases.map(p => `<tr class="click" data-href="#purchase-${p.id}">
    <td data-l="#"><a href="#purchase-${p.id}">#${p.id}</a></td><td data-l="Date">${esc(p.day)}</td><td data-l="Supplier">${esc(p.supplier || "—")}</td><td data-l="Invoice">${esc(p.ref || "—")}</td><td data-l="Items">${p.lines} products · ${p.units} pcs</td>
    <td data-l="Total">${tk(p.total)}</td><td data-l="Paid">${tk(p.paid)}</td><td data-l="Due"><b class="${p.total - p.paid > 0.005 ? "neg" : "pos"}">${p.total - p.paid > 0.005 ? tk(p.total - p.paid) : "Paid"}</b></td></tr>`).join("")}</tbody>
    <tfoot><tr><td colspan="5">Total</td><td>${tk(sum)}</td><td>${tk(sum - due)}</td><td>${tk(due)}</td></tr></tfoot></table>` : `<p class="muted pad">No purchases yet. When you buy stock, add it here: the quantities go into stock by themselves.</p>`}</div>`;
};

V["purchase-new"] = async params => {
  await loadProducts();
  const d = await api("suppliers"); S.suppliers = d.suppliers;
  S.pl = S.pl && S.pl.length ? S.pl : [{ id: "", qty: "", cost: "" }, { id: "", qty: "", cost: "" }, { id: "", qty: "", cost: "" }];
  return `<div class="head"><h1>New purchase</h1><div class="acts"><a class="btn ghost" href="#purchases">Cancel</a></div></div>
  <form class="panel" data-form="purchase">
    <div class="fgrid"><label>Supplier<select class="in" name="supplier_id"><option value="">— No supplier —</option>${d.suppliers.map(s => `<option value="${s.id}" ${String(s.id) === String(params.supplier || "") ? "selected" : ""}>${esc(s.name)}</option>`).join("")}</select><small><a href="#suppliers">Add a supplier</a></small></label>
      <label>Date<input class="in" type="date" name="day" value="${today()}" required></label>
      <label>Supplier's invoice no.<input class="in" name="ref" maxlength="80" placeholder="optional"></label></div>
    <datalist id="plist">${S.products.map(p => `<option value="${esc(p.n)} · ${esc(p.id)}"></option>`).join("")}</datalist>
    <table class="lines"><thead><tr><th>Product</th><th>Quantity</th><th>Purchase price / piece</th><th>Line total</th><th></th></tr></thead><tbody id="lines">${S.pl.map((l, i) => lineRow(l, i)).join("")}</tbody></table>
    <button type="button" class="btn ghost sm" data-act="addline">+ Add line</button>
    <div class="fgrid tot"><label>Note<input class="in" name="note" maxlength="250" placeholder="optional"></label>
      <label>Paid now (৳)<input class="in num" type="number" min="0" step="any" name="paid" value="0"></label>
      <div class="sumbox"><small>Total</small><b id="ptotal">${tk2(plTotal())}</b></div></div>
    <label class="check"><input type="checkbox" name="setCost" checked> Use these prices as the products' purchase prices (for profit)</label>
    <div class="macts"><span class="grow"></span><button class="btn" ${S.busy ? "disabled" : ""}>Save purchase and add to stock</button></div>
  </form>`;
};
function lineRow(l, i) {
  const p = S.byId[l.id];
  return `<tr data-line="${i}"><td data-l="Product"><input class="in" list="plist" data-pl="${i}|id" value="${p ? esc(p.n + " · " + p.id) : ""}" placeholder="Type to search…" aria-label="Product">${p ? `<small class="muted">Now ${p.qty} in stock${p.cost != null ? " · last price " + tk2(p.cost) : ""}</small>` : ""}</td>
    <td data-l="Quantity"><input class="in num" type="number" min="1" step="1" data-pl="${i}|qty" value="${esc(l.qty)}" aria-label="Quantity"></td>
    <td data-l="Price"><input class="in num" type="number" min="0" step="any" data-pl="${i}|cost" value="${esc(l.cost)}" aria-label="Purchase price per piece"></td>
    <td data-l="Total" class="lt">${l.qty && l.cost !== "" ? tk2(num(l.qty) * num(l.cost)) : "—"}</td>
    <td><button type="button" class="btn sm ghost" data-delline="${i}" aria-label="Remove line">✕</button></td></tr>`;
}
const plTotal = () => (S.pl || []).reduce((a, l) => a + num(l.qty) * num(l.cost), 0);

async function showPurchase(id) {
  const { purchase: p } = await api("purchase", null, { id });
  const due = p.total - p.paid;
  modal(`<h2>Purchase #${p.id}</h2><p class="muted">${esc(p.day)} · ${esc(p.supplier || "No supplier")}${p.ref ? " · Invoice " + esc(p.ref) : ""} · added by ${esc(p.user)}</p>
    <div class="tablewrap"><table><thead><tr><th>Product</th><th>Qty</th><th>Price</th><th>Total</th></tr></thead><tbody>${p.items.map(i => `<tr><td>${esc(i.n)}</td><td>${i.qty}</td><td>${tk2(i.cost)}</td><td>${tk2(i.qty * i.cost)}</td></tr>`).join("")}</tbody>
    <tfoot><tr><td colspan="3">Total</td><td>${tk2(p.total)}</td></tr></tfoot></table></div>${p.note ? `<p>${esc(p.note)}</p>` : ""}
    <form data-form="paid" class="payrow"><input type="hidden" name="id" value="${p.id}"><label>Paid to supplier (৳)<input class="in num" type="number" min="0" step="any" max="${p.total}" name="paid" value="${p.paid}"></label>
      <span class="${due > 0.005 ? "neg" : "pos"}"><b>${due > 0.005 ? "Due " + tk2(due) : "Fully paid"}</b></span><button class="btn">Save payment</button></form>
    <div class="macts"><button type="button" class="btn ghost" data-act="print">Print</button><span class="grow"></span><button type="button" class="btn ghost" data-act="close">Close</button></div>`);
}

function moveForm(pid, type) {
  const p = S.byId[pid]; if (!p) return;
  const opts = Object.entries(S.types).filter(([k]) => k !== "purchase");
  modal(`<form data-form="move"><h2>${esc(p.n)}</h2><p class="muted">Now <b>${p.qty}</b> in stock</p><input type="hidden" name="id" value="${esc(pid)}">
    <label>What happened?<select class="in" name="type">${opts.map(([k, l]) => `<option value="${k}" ${k === type ? "selected" : ""}>${esc(l)}</option>`).join("")}</select></label>
    <label><span data-qlbl>${type === "adjust" ? "Real count on the shelf" : "How many pieces?"}</span><input class="in num" type="number" min="0" step="1" name="qty" required></label>
    <label data-costrow ${type === "in" ? "" : "hidden"}>Purchase price / piece (optional)<input class="in num" type="number" min="0" step="any" name="cost" placeholder="${p.cost != null ? tk2(p.cost) : "৳"}"></label>
    <label class="check" data-costrow ${type === "in" ? "" : "hidden"}><input type="checkbox" name="setCost"> Save as this product's purchase price</label>
    <label>Note<input class="in" name="note" maxlength="250" placeholder="e.g. supplier name, reason"></label>
    <div class="macts"><span class="grow"></span><button type="button" class="btn ghost" data-act="close">Cancel</button><button class="btn">Save</button></div></form>`);
}

function csv() {
  const q = v => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const rows = [["id", "sku", "brand", "category", "name", "purchase_price", "regular_price", "discount_price", "quantity", "stock_value_at_cost", "sold"].join(",")]
    .concat(stockList().map(p => { const v = vals(p); return [p.id, p.sku, p.b, p.c, p.n, v.cost, v.reg, v.disc, v.qty, v.c == null ? "" : Math.round(v.c * Math.max(0, num(v.qty))), p.sold].map(q).join(","); }));
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["﻿" + rows.join("\n")], { type: "text/csv" })); a.download = `inventory-${today()}.csv`; a.click();
}

/* ---------- router ---------- */
function route() {
  const h = location.hash.slice(1) || "dashboard", [path, qs] = h.split("?");
  const params = Object.fromEntries(new URLSearchParams(qs || ""));
  const m = path.match(/^purchase-(\d+)$/);
  return m ? { name: "purchases", params: {}, open: +m[1] } : { name: V[path] ? path : "dashboard", params };
}
let renderN = 0;
async function render(keepScroll) {
  const r = route(), n = ++renderN, app = $("#app"), y = scrollY;
  $$(".side a").forEach(a => a.classList.toggle("on", a.dataset.r === (r.name === "purchase-new" ? "purchases" : r.name)));
  document.body.classList.remove("navopen"); $(".scrim").hidden = true;
  try {
    const html = await V[r.name](r.params);
    if (n !== renderN) return;
    app.innerHTML = html;
    if (keepScroll) scrollTo(0, y); else if (!r.open) { scrollTo(0, 0); }
    if (r.open) showPurchase(r.open).catch(e => toast(e.message, true));
  } catch (e) { if (n === renderN) app.innerHTML = `<div class="panel pad"><h2>Could not load</h2><p class="muted">${esc(e.message)}</p><button type="button" class="btn" data-act="retry">Try again</button></div>`; }
}
const rerender = () => render(true);
addEventListener("hashchange", () => render());
addEventListener("beforeunload", e => { if (Object.keys(S.ed).length) { e.preventDefault(); e.returnValue = ""; } });

/* ---------- events ---------- */
document.addEventListener("click", async e => {
  const t = e.target.closest("button,a,tr[data-href]"); if (!t) { if (e.target.id === "modal") closeModal(); return; }
  const d = t.dataset;
  if (d.href && !e.target.closest("a")) { location.hash = d.href; return; }
  if (d.act === "nav") { const o = !document.body.classList.contains("navopen"); document.body.classList.toggle("navopen", o); $(".scrim").hidden = !o; return; }
  if (d.act === "close") { closeModal(); if (/^#purchase-\d+$/.test(location.hash)) history.replaceState(null, "", "#purchases"); return; }
  if (d.act === "retry") return render();
  if (d.act === "print") { const w = open("", "_blank"); w.document.write(`<!doctype html><meta charset="utf-8"><title>Purchase</title><style>body{font:14px system-ui;margin:16mm}table{width:100%;border-collapse:collapse}td,th{border-bottom:1px solid #ddd;padding:6px;text-align:left}form,button,.macts{display:none}</style>${$("#modal .mbox").innerHTML}<script>print()<\/script>`); w.document.close(); return; }
  if (d.act === "csv") return csv();
  if (d.act === "undo") { if (confirm("Undo all changes that are not saved?")) { S.ed = {}; rerender(); } return; }
  if (d.act === "save") return saveEdits();
  if (d.view) { S.f.view = d.view; S.f.page = 1; history.replaceState(null, "", "#stock"); return rerender(); }
  if (d.page) { S.f.page = +d.page; return render(); }
  if (d.hpage) { S.h.page = +d.hpage; return render(); }
  if (d.move) { await loadProducts(); if (!Object.keys(S.types).length) await loadMe(); return moveForm(d.move, d.type); }
  if (d.sup !== undefined) return supplierForm(+d.sup);
  if (d.supdel) { if (!confirm("Delete this supplier?")) return; try { await api("supplier_del", { id: +d.supdel }); closeModal(); toast("Supplier deleted"); rerender(); } catch (err) { toast(err.message, true); } return; }
  if (d.act === "addline") { readLines(); S.pl.push({ id: "", qty: "", cost: "" }); $("#lines").innerHTML = S.pl.map(lineRow).join(""); $$("#lines input[data-pl$='|id']").pop().focus(); return; }
  if (d.delline !== undefined) { readLines(); S.pl.splice(+d.delline, 1); if (!S.pl.length) S.pl.push({ id: "", qty: "", cost: "" }); $("#lines").innerHTML = S.pl.map(lineRow).join(""); $("#ptotal").textContent = tk2(plTotal()); return; }
});
document.addEventListener("keydown", e => { if (e.key === "Escape" && !$("#modal").hidden) closeModal(); });

document.addEventListener("input", e => {
  const t = e.target, d = t.dataset;
  if (d.ed) {   // an edit in the stock table: keep it, update this row only
    const [id, k] = d.ed.split("|"), p = S.byId[id]; if (!p) return;
    const e0 = S.ed[id] || (S.ed[id] = {}); e0[k] = t.value;
    const base = { cost: p.cost ?? "", reg: p.reg, disc: p.disc ?? "", qty: p.qty };
    if (String(e0[k]) === String(base[k])) delete e0[k];
    if (!Object.keys(e0).length) delete S.ed[id];
    const row = t.closest("tr"), v = vals(p), [sc, st] = qtyState(num(v.qty));
    row.classList.toggle("edited", !!S.ed[id]); $(".profit", row).innerHTML = profitHtml(v); $(".bad-note", row).hidden = !v.bad;
    const s = $("td[data-l=Qty] .st", row); s.className = "st " + sc; s.textContent = st;
    const n = Object.keys(S.ed).length, bar = $(".savebar"); bar.hidden = !n; $("b", bar).textContent = n; bar.querySelector("span").lastChild.textContent = ` product${n === 1 ? "" : "s"} changed, not saved yet`;
    return;
  }
  if (d.f === "q") { S.f.q = t.value; S.f.page = 1; clearTimeout(S.qt); S.qt = setTimeout(() => { rerender().then(() => { const i = $('[data-f="q"]'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }); }, 250); return; }
  if (d.pl) {
    const [i, k] = d.pl.split("|"); readLines();
    if (k === "id") { const id = (t.value.match(/ · ([^·]+)$/) || [])[1]; const p = id && S.byId[id.trim()]; if (p) { S.pl[i].id = p.id; if (S.pl[i].cost === "" && p.cost != null) S.pl[i].cost = p.cost; const tr = t.closest("tr"); tr.outerHTML = lineRow(S.pl[i], +i); const nx = $(`[data-pl="${i}|qty"]`); nx && nx.focus(); } }
    const tr = $(`tr[data-line="${i}"]`); if (tr) { const l = S.pl[i]; $(".lt", tr).textContent = l.qty && l.cost !== "" ? tk2(num(l.qty) * num(l.cost)) : "—"; }
    $("#ptotal").textContent = tk2(plTotal());
  }
});
document.addEventListener("change", e => {
  const t = e.target, d = t.dataset;
  if (d.f === "cat" || d.f === "sort") { S.f[d.f] = t.value; S.f.page = 1; return rerender(); }
  if (d.h) { S.h[d.h] = t.value; S.h.page = 1; return rerender(); }
  if (t.name === "type" && t.closest('[data-form="move"]')) { const f = t.form; $$("[data-costrow]", f).forEach(x => x.hidden = t.value !== "in"); $("[data-qlbl]", f).textContent = t.value === "adjust" ? "Real count on the shelf" : "How many pieces?"; }
});
function readLines() {
  if (!S.pl) return;
  $$("#lines tr").forEach(tr => { const i = +tr.dataset.line, l = S.pl[i]; if (!l) return; const id = ($(`[data-pl="${i}|id"]`, tr).value.match(/ · ([^·]+)$/) || [])[1]; l.id = id && S.byId[id.trim()] ? id.trim() : ""; l.qty = $(`[data-pl="${i}|qty"]`, tr).value; l.cost = $(`[data-pl="${i}|cost"]`, tr).value; });
}

document.addEventListener("submit", async e => {
  const f = e.target, kind = f.dataset.form; if (!kind) return;
  e.preventDefault(); const fd = Object.fromEntries(new FormData(f)), btn = $("button:not([type=button])", f);
  if (btn) btn.disabled = true;
  try {
    if (kind === "move") {
      const r = await api("move", { ...fd, qty: +fd.qty, setCost: !!fd.setCost });
      const p = S.byId[fd.id]; p.qty = r.after; if (fd.setCost && fd.cost !== "") p.cost = num(fd.cost);
      if (S.ed[fd.id]) delete S.ed[fd.id].qty;
      closeModal(); toast(`Saved: ${r.before} → ${r.after} in stock`); rerender();
    } else if (kind === "supplier") {
      await api("supplier", fd); closeModal(); toast("Supplier saved"); rerender();
    } else if (kind === "paid") {
      await api("purchase_paid", { id: +fd.id, paid: num(fd.paid) }); closeModal(); history.replaceState(null, "", "#purchases"); toast("Payment saved"); rerender();
    } else if (kind === "purchase") {
      readLines();
      const lines = S.pl.filter(l => l.id || l.qty || l.cost);
      for (const [i, l] of lines.entries()) { if (!l.id) throw new Error(`Line ${i + 1}: choose a product from the list`); if (!(+l.qty > 0)) throw new Error(`${S.byId[l.id].n}: enter how many`); if (l.cost === "") throw new Error(`${S.byId[l.id].n}: enter the purchase price`); }
      if (!lines.length) throw new Error("Add at least one product");
      const r = await api("purchase_new", { ...fd, setCost: !!fd.setCost, paid: num(fd.paid), items: lines.map(l => ({ id: l.id, qty: +l.qty, cost: num(l.cost) })) });
      S.pl = null; S.products = null;
      if (r.errors && r.errors.length) toast("Saved, but: " + r.errors.join("; "), true); else toast(`Purchase #${r.id} saved and added to stock`);
      location.hash = "#purchase-" + r.id;
    }
  } catch (err) { toast(err.message, true); }
  if (btn && document.contains(btn)) btn.disabled = false;
});

async function saveEdits() {
  const ids = Object.keys(S.ed); if (!ids.length || S.busy) return;
  for (const id of ids) { const v = vals(S.byId[id]); if (num(v.reg) <= 0) return toast(`${S.byId[id].n}: the regular price is missing`, true); if (v.bad) return toast(`${S.byId[id].n}: the discount price must be less than the regular price`, true); }
  S.busy = true; rerender();
  const items = ids.map(id => { const e = S.ed[id], it = { id }; for (const k of ["cost", "reg", "disc", "qty"]) if (k in e) it[k] = e[k] === "" ? (k === "qty" ? 0 : null) : num(e[k]); if ("reg" in it || "disc" in it) { const v = vals(S.byId[id]); it.reg = num(v.reg); it.disc = v.disc === "" ? null : num(v.disc); } return it; });
  try {
    const r = await api("save", { items });
    await loadProducts(true);
    if (r.errors.length) { const bad = new Set(); r.errors.forEach(m => ids.forEach(id => { if (m.startsWith(S.byId[id]?.n + ":") || m.startsWith(id + ":")) bad.add(id); })); Object.keys(S.ed).forEach(id => { if (!bad.has(id)) delete S.ed[id]; }); toast(`Saved ${r.saved}. Not saved: ${r.errors.join("; ")}`, true); }
    else { S.ed = {}; toast(`Saved ${r.saved} product${r.saved === 1 ? "" : "s"}`); }
  } catch (e) { toast(e.message, true); }
  S.busy = false; rerender();
}

loadMe().catch(() => { }).finally(() => render());
