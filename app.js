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
    ${tile("New orders", d.orders.Pending || 0, `${d.orders.Confirmed || 0} to pack · ${d.orders.Shipped || 0} on the way`, "#orders?tab=Pending", d.orders.Pending ? "warn" : "")}
    ${tile("Re-order reminders", d.rmDue, "customers whose product is finishing", "#reorder", d.rmDue ? "warn" : "")}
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
  let L = S.products.filter(p => (!q || (p.n + " " + p.b + " " + p.sku + " " + p.bc + " " + p.id).toLowerCase().includes(q)) && (!F.cat || p.c === F.cat));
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
      <td class="name"><b>${esc(p.n)}</b><small class="muted">${esc(p.c)}${p.sku ? " · SKU " + esc(p.sku) : ""}${(S.ed[p.id] && "bc" in S.ed[p.id] ? S.ed[p.id].bc : p.bc) ? " · ▥ " + esc(S.ed[p.id] && "bc" in S.ed[p.id] ? S.ed[p.id].bc || "(remove)" : p.bc) : ""}${p.wsOut ? ` · <span class="st out">Out at wholesale</span>` : ""}</small></td>
      <td data-l="Purchase">${inp(p.id, "cost", v.cost, "৳ cost", "Purchase price of " + p.n)}</td>
      <td data-l="Regular">${inp(p.id, "reg", v.reg, "৳ price", "Regular price of " + p.n)}</td>
      <td data-l="Discount">${inp(p.id, "disc", v.disc, "none", "Discount price of " + p.n)}<small class="bad-note" ${v.bad ? "" : "hidden"}>Must be less than regular</small></td>
      <td data-l="Qty">${inp(p.id, "qty", v.qty, "0", "Quantity of " + p.n)}<small class="st ${sc}">${st}</small></td>
      <td data-l="Profit" class="profit">${profitHtml(v)}</td>
      <td class="rowacts"><button type="button" class="btn sm" data-move="${esc(p.id)}" data-type="in" title="Stock in">+ In</button><button type="button" class="btn sm ghost" data-move="${esc(p.id)}" data-type="out" title="Stock out">− Out</button><button type="button" class="btn sm ghost" data-bc="${esc(p.id)}" title="Barcode" aria-label="Barcode">▥</button><a class="btn sm ghost" href="#history?pid=${encodeURIComponent(p.id)}" title="History" aria-label="History">↻</a></td></tr>`;
  }).join("");
  return `<div class="head"><h1>Stock &amp; prices</h1><div class="acts"><a class="btn" href="#scan">📷 Scan</a><label class="btn ghost" title="Change many prices, quantities or barcodes from a CSV file (Excel: Save as CSV)">Upload CSV<input type="file" accept=".csv,text/csv" data-csvup hidden></label><button type="button" class="btn ghost" data-act="csv">Download CSV</button></div></div>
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
    <button type="button" class="btn ghost sm" data-act="addline">+ Add line</button> <button type="button" class="btn ghost sm" data-act="plscan">📷 Scan products</button>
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
  const opts = Object.entries(S.types).filter(([k]) => !["purchase", "order", "unorder"].includes(k));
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
  const rows = [["id", "sku", "barcode", "brand", "category", "name", "purchase_price", "regular_price", "discount_price", "quantity", "stock_value_at_cost", "sold"].join(",")]
    .concat(stockList().map(p => { const v = vals(p); return [p.id, p.sku, p.bc, p.b, p.c, p.n, v.cost, v.reg, v.disc, v.qty, v.c == null ? "" : Math.round(v.c * Math.max(0, num(v.qty))), p.sold].map(q).join(","); }));
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["﻿" + rows.join("\n")], { type: "text/csv" })); a.download = `inventory-${today()}.csv`; a.click();
}

/* ---------- barcode scanner (camera) ----------
   Uses the browser's own barcode reader where there is one (Chrome on Android), otherwise the ZXing library (iPhone, others),
   loaded only when the camera is opened. USB / Bluetooth scanners type the code like a keyboard: the code boxes take them too. */
const Scanner = {
  async open(onCode, title) {
    this.stop(); this.onCode = onCode; this.last = ""; this.lastAt = 0;
    const box = document.createElement("div"); box.className = "scanbox"; box.id = "scanbox";
    box.innerHTML = `<div class="scanhead"><b>${esc(title || "Scan a barcode")}</b><button type="button" class="btn sm ghost" data-act="scanclose">Close</button></div><div class="scanvid"><video playsinline muted></video><span class="scanline"></span></div><p class="muted sm" id="scanmsg">Starting the camera…</p>`;
    document.body.appendChild(box);
    const video = $("video", box), msg = $("#scanmsg");
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error("This browser cannot use the camera here. Open the inventory with https in Chrome or Safari.");
      if ("BarcodeDetector" in window) {
        const fm = await BarcodeDetector.getSupportedFormats(); const det = new BarcodeDetector({ formats: fm.length ? fm : undefined });
        this.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
        video.srcObject = this.stream; await video.play(); msg.textContent = "Hold the barcode inside the frame.";
        const tick = async () => { if (!this.stream) return; try { const r = await det.detect(video); if (r[0]) this.hit(r[0].rawValue); } catch (e) { } this.raf = setTimeout(tick, 120); };
        tick();
      } else {
        await new Promise((ok, bad) => { if (window.ZXing) return ok(); const s = document.createElement("script"); s.src = "vendor/zxing.min.js"; s.onload = ok; s.onerror = () => bad(new Error("Could not load the barcode reader.")); document.head.appendChild(s); });
        this.zx = new ZXing.BrowserMultiFormatReader(); msg.textContent = "Hold the barcode inside the frame.";
        await this.zx.decodeFromConstraints({ video: { facingMode: "environment" } }, video, r => { if (r) this.hit(r.getText()); });
      }
    } catch (e) { msg.textContent = e.name === "NotAllowedError" ? "Camera permission was refused. Allow the camera for this site in the browser settings, or type the code instead." : (e.message || "Could not start the camera."); }
  },
  hit(code) {
    code = String(code || "").trim(); const now = Date.now();
    if (!code || (code === this.last && now - this.lastAt < 2500)) return;   // the same code again within 2.5 s is the same scan
    this.last = code; this.lastAt = now;
    if (navigator.vibrate) navigator.vibrate(60);
    try { const a = new (window.AudioContext || window.webkitAudioContext)(), o = a.createOscillator(); o.frequency.value = 1200; o.connect(a.destination); o.start(); o.stop(a.currentTime + .08); } catch (e) { }
    this.onCode && this.onCode(code);
  },
  stop() {
    clearTimeout(this.raf); if (this.stream) { this.stream.getTracks().forEach(t => t.stop()); this.stream = null; }
    if (this.zx) { try { this.zx.reset(); } catch (e) { } this.zx = null; }
    const b = $("#scanbox"); if (b) b.remove();
  }
};
function byCode(code) {
  const c = String(code).trim().toLowerCase(); if (!c) return null;
  return S.products.find(p => p.bc && p.bc.toLowerCase() === c) || S.products.find(p => p.sku && String(p.sku).toLowerCase() === c) || S.byId[code] || null;
}

/* ---------- Scan page: scan, see the product, change its stock ---------- */
S.sc = S.sc || { mode: "show", code: "", log: [] };
V.scan = async () => {
  await loadProducts(); if (!Object.keys(S.types).length) await loadMe();
  const C = S.sc, p = C.code ? byCode(C.code) : null;
  const modes = [["show", "Just show the product"], ["in", "Each scan: +1 stock in"], ["sale", "Each scan: −1 sold (offline)"]];
  let card = "";
  if (C.code && p) {
    const [sc, st] = qtyState(p.qty);
    card = `<div class="panel scard"><span class="pic big">${img(p)}</span><div class="grow"><h2>${esc(p.n)}</h2><p class="muted">${esc(p.c)} · Barcode ${esc(p.bc || C.code)}</p>
      <p class="qbig"><b>${p.qty}</b> in stock <span class="st ${sc}">${st}</span></p><p class="muted sm">Price ${tk2(p.disc ?? p.reg)}${p.cost != null ? " · Purchase " + tk2(p.cost) : ""}</p>
      <div class="acts left"><button type="button" class="btn" data-quick="in">+1 Stock in</button><button type="button" class="btn ghost" data-quick="sale">−1 Sold</button><button type="button" class="btn ghost" data-move="${esc(p.id)}" data-type="in">More…</button><a class="btn ghost" href="#history?pid=${encodeURIComponent(p.id)}">History</a></div></div></div>`;
  } else if (C.code) {
    card = `<div class="panel"><h2>Barcode ${esc(C.code)} is not linked yet</h2><p class="muted">Choose the product this barcode belongs to. Next time it is found at once.</p>
      <form data-form="link" class="linkrow"><input type="hidden" name="code" value="${esc(C.code)}"><input class="in grow" list="plist" name="p" placeholder="Type the product name…" required aria-label="Product"><button class="btn">Link barcode</button></form>
      <datalist id="plist">${S.products.map(p => `<option value="${esc(p.n)} · ${esc(p.id)}"></option>`).join("")}</datalist></div>`;
  }
  return `<div class="head"><h1>Scan</h1></div>
  <div class="panel scanpanel"><button type="button" class="btn big" data-act="scan">📷 Scan with camera</button>
    <form data-form="code" class="linkrow"><input class="in grow" name="code" placeholder="…or type the barcode / use a USB scanner" autocomplete="off" aria-label="Barcode" autofocus><button class="btn ghost">Find</button></form>
    <div class="chips">${modes.map(([k, l]) => `<button type="button" class="chip ${C.mode === k ? "on" : ""}" data-scmode="${k}">${l}</button>`).join("")}</div>
    ${C.mode !== "show" ? `<p class="muted sm">Fast mode: every scan saves at once. Good for counting a delivery or selling in the shop.</p>` : ""}</div>
  ${card}
  ${C.log.length ? `<section class="panel"><div class="ph"><h2>This session</h2><button type="button" class="btn sm ghost" data-act="sclear">Clear</button></div><ul class="list">${C.log.slice(0, 30).map(l => `<li><span class="grow"><b>${esc(l.n)}</b><small class="muted">${esc(l.what)}</small></span><b class="chg ${l.d < 0 ? "neg" : "pos"}">${l.d ? signed(l.d) : ""}</b><span class="muted sm">→ ${l.after}</span></li>`).join("")}</ul></section>` : ""}`;
};
async function scanned(code) {
  await loadProducts(); const C = S.sc; C.code = code; const p = byCode(code);
  if (p && C.mode !== "show") await quickMove(p, C.mode);
  else if (route().name === "scan") rerender();
  if (p && C.mode === "show") Scanner.stop();
  if (!p) { Scanner.stop(); toast(`Barcode ${code} is not linked to a product yet`, true); }
}
async function quickMove(p, type) {
  try {
    const r = await api("move", { id: p.id, type, qty: 1, note: "Scanned" });
    p.qty = r.after; S.sc.log.unshift({ n: p.n, what: typeLabel(type), d: type === "in" ? 1 : -1, after: r.after });
    toast(`${p.n}: ${r.before} → ${r.after}`);
  } catch (e) { toast(e.message, true); }
  if (route().name === "scan") rerender();
}
function barcodeForm(pid) {
  const p = S.byId[pid]; if (!p) return;
  modal(`<form data-form="barcode"><h2>Barcode</h2><p class="muted">${esc(p.n)}</p><input type="hidden" name="id" value="${esc(pid)}">
    <label>Barcode number<span class="linkrow"><input class="in grow" name="code" value="${esc(p.bc)}" placeholder="Scan or type" autocomplete="off"><button type="button" class="btn ghost" data-act="scanbc">📷 Scan</button></span></label>
    <p class="muted sm">The number printed under the lines on the pack. Leave empty to remove it.</p>
    <div class="macts"><span class="grow"></span><button type="button" class="btn ghost" data-act="close">Cancel</button><button class="btn">Save</button></div></form>`);
}

/* ---------- Reports ---------- */
const RP = [["month", "This month"], ["last", "Last month"], ["d30", "Last 30 days"], ["year", "This year"], ["custom", "Choose dates"]];
S.rp = S.rp || { p: "month", from: "", to: "" };
function rpRange() {
  const R = S.rp, d = new Date(), f = x => new Date(x - x.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
  if (R.p === "last") return [f(new Date(d.getFullYear(), d.getMonth() - 1, 1)), f(new Date(d.getFullYear(), d.getMonth(), 0))];
  if (R.p === "d30") return [f(new Date(d - 29 * 864e5)), f(d)];
  if (R.p === "year") return [f(new Date(d.getFullYear(), 0, 1)), f(d)];
  if (R.p === "custom" && R.from && R.to) return [R.from, R.to];
  return [f(new Date(d.getFullYear(), d.getMonth(), 1)), f(d)];
}
V.report = async () => {
  const [from, to] = rpRange(), d = await api("report", null, { from, to }); S.rpd = d;
  const k = d.kpi, st = d.status, margin = k.goods - k.nocost > 0 ? k.profit / (k.goods - k.nocost - k.disc * ((k.goods - k.nocost) / (k.goods || 1))) * 100 : null;
  const tile = (l, v, sub, cls = "") => `<div class="tile ${cls}"><small>${l}</small><b>${v}</b>${sub ? `<span>${sub}</span>` : ""}</div>`;
  const pend = st.Pending ? st.Pending.n : 0, canc = st.Cancelled ? st.Cancelled.n : 0;
  return `<div class="head"><h1>Reports</h1><div class="acts"><button type="button" class="btn ghost" data-act="rpcsv">Download CSV</button></div></div>
  <div class="filters"><div class="chips" style="margin:0">${RP.map(([x, l]) => `<button type="button" class="chip ${S.rp.p === x ? "on" : ""}" data-rp="${x}">${l}</button>`).join("")}</div>
    ${S.rp.p === "custom" ? `<label class="lbl">From <input class="in" type="date" data-rpd="from" value="${esc(S.rp.from || from)}"></label><label class="lbl">To <input class="in" type="date" data-rpd="to" value="${esc(S.rp.to || to)}"></label>` : ""}</div>
  <p class="muted sm">${esc(fmtDay(d.from))} – ${esc(fmtDay(d.to))}. Sales are shop orders that are Confirmed, Shipped or Delivered.</p>
  <div class="tiles">
    ${tile("Sales", tk(k.goods - k.disc), `${k.orders} orders · ${k.units} pieces`)}
    ${tile("Profit", tk(k.profit), margin == null ? "Add purchase prices to see profit" : margin.toFixed(0) + "% of sales", k.profit < 0 ? "bad" : "good")}
    ${tile("Cost of goods sold", tk(k.cogs), k.nocost ? `${tk(k.nocost)} of sales have no purchase price` : "At today's purchase prices", k.nocost ? "warn" : "")}
    ${tile("Bought from suppliers", tk(d.purchases.total), `${d.purchases.n} purchases · ${tk(d.purchases.total - d.purchases.paid)} not paid`)}
    ${tile("Delivery charges", tk(k.ship), "Collected from customers")}
    ${tile("Discounts given", tk(k.disc), "Coupons and offers")}
    ${tile("Damaged / expired", tk(d.moves.damage.value), d.moves.damage.qty + " pieces", d.moves.damage.qty ? "warn" : "")}
    ${tile("Waiting / cancelled", `${pend} / ${canc}`, "Pending and cancelled orders (not counted)")}
  </div>
  <section class="panel"><div class="ph"><h2>${d.days.length > 62 ? "Sales per month" : "Sales per day"}</h2><span class="muted sm">Sales after discounts, delivery not included</span></div>${dayChart(d.days)}</section>
  <section class="panel tablewrap" style="margin-top:16px"><div class="ph pad0"><h2>Products sold</h2><span class="muted sm">${d.items.length} products</span></div>
    ${d.items.length ? `<table><thead><tr><th>Product</th><th>Sold</th><th>Sales</th><th>Cost</th><th>Profit</th></tr></thead><tbody>${d.items.slice(0, 100).map(i => `<tr><td data-l="Product"><a href="#history?pid=${encodeURIComponent(i.id)}">${esc(i.n)}</a></td><td data-l="Sold">${i.qty}</td><td data-l="Sales">${tk(i.sales)}</td><td data-l="Cost">${i.nocost ? `<span class="muted">No purchase price</span>` : tk(i.cost)}</td><td data-l="Profit">${i.profit == null ? "—" : `<b class="${i.profit < 0 ? "neg" : "pos"}">${tk(i.profit)}</b>`}</td></tr>`).join("")}</tbody></table>` : `<p class="muted pad">No sales in these dates.</p>`}</section>
  <section class="panel" style="margin-top:16px"><h2>Orders by status</h2><table class="small"><tbody>${["Pending", "Confirmed", "Shipped", "Delivered", "Cancelled"].map(s => `<tr><td>${s}</td><td>${st[s] ? st[s].n : 0}</td><td>${tk(st[s] ? st[s].total : 0)}</td></tr>`).join("")}</tbody></table></section>`;
};
const fmtDay = s => new Date(s + "T00:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
function dayChart(days) {
  const monthly = days.length > 62;   // long ranges: one bar per month, so the bars stay readable
  if (monthly) { const m = {}; days.forEach(x => { const k = x.day.slice(0, 7); const t = m[k] || (m[k] = { day: k + "-01", sales: 0, orders: 0, profit: 0, month: true }); t.sales += x.sales; t.orders += x.orders; t.profit += x.profit; }); days = Object.values(m); }
  const lbl = x => x.month ? new Date(x.day + "T00:00:00").toLocaleDateString("en-GB", { month: "short", year: "numeric" }) : fmtDay(x.day);
  const max = Math.max(...days.map(x => x.sales), 0);
  if (!max) return `<p class="muted">No sales in these dates.</p>`;
  const n = days.length, W = 900, H = 220, L = 48, B = 26, T = 10, slot = (W - L) / n, bw = Math.min(24, Math.max(2, slot - 2));
  const step = niceStep(max), top = Math.ceil(max / step) * step, y = v => T + (H - T - B) * (1 - v / top);
  const ticks = []; for (let v = 0; v <= top; v += step) ticks.push(v);
  const every = Math.ceil(n / 10);
  const bars = days.map((x, i) => { const cx = L + slot * i + slot / 2, h = (H - T - B) * x.sales / top, x0 = cx - bw / 2, y0 = H - B - h, r = Math.min(4, bw / 2, h);
    const path = h > 0 ? `M${x0},${H - B}V${y0 + r}Q${x0},${y0} ${x0 + r},${y0}H${x0 + bw - r}Q${x0 + bw},${y0} ${x0 + bw},${y0 + r}V${H - B}Z` : "";
    return `<g class="bar" tabindex="0" data-tip="${esc(lbl(x))}: ${tk(x.sales)} · ${x.orders} order${x.orders === 1 ? "" : "s"} · profit ${tk(x.profit)}"><rect x="${L + slot * i}" y="${T}" width="${slot}" height="${H - T - B}" fill="transparent"/>${path ? `<path d="${path}"/>` : ""}</g>
      ${i % every === 0 ? `<text x="${cx}" y="${H - 8}" text-anchor="middle">${new Date(x.day + "T00:00:00").toLocaleDateString("en-GB", x.month ? { month: "short" } : { day: "numeric", month: "short" })}</text>` : ""}`; }).join("");
  return `<div class="chart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Sales per day">${ticks.map(v => `<line x1="${L}" x2="${W}" y1="${y(v)}" y2="${y(v)}"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${v >= 1e5 ? Math.round(v / 1e3) + "K" : v.toLocaleString("en-IN")}</text>`).join("")}${bars}</svg><div class="tip" hidden></div></div>
  <details class="sm"><summary>Show as a table</summary><table class="small"><tbody>${days.filter(x => x.orders).map(x => `<tr><td>${lbl(x)}</td><td>${x.orders} orders</td><td>${tk(x.sales)}</td><td>profit ${tk(x.profit)}</td></tr>`).join("")}</tbody></table></details>`;
}
function niceStep(max) { const raw = max / 4, p = Math.pow(10, Math.floor(Math.log10(raw))), m = raw / p; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * p; }
function rpCsv() {
  const d = S.rpd; if (!d) return; const q = v => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const rows = [["product_id", "product", "quantity_sold", "sales", "cost", "profit"].join(",")].concat(d.items.map(i => [i.id, i.n, i.qty, i.sales, i.nocost ? "" : i.cost, i.profit ?? ""].map(q).join(",")));
  dl(rows, `sales-report-${d.from}-to-${d.to}.csv`);
}
function dl(rows, name) { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["﻿" + rows.join("\n")], { type: "text/csv" })); a.download = name; a.click(); }

/* ---------- CSV upload: many prices / quantities / barcodes at once (checked on screen, then saved with "Save changes") ---------- */
function csvParse(t) {
  const rows = []; let row = [], f = "", q = false; t = String(t).replace(/^﻿/, "");
  for (let i = 0; i < t.length; i++) { const c = t[i];
    if (q) { if (c === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true; else if (c === "," || c === ";" || c === "\t") { row.push(f); f = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && t[i + 1] === "\n") i++; row.push(f); f = ""; if (row.some(x => x.trim() !== "")) rows.push(row); row = []; } else f += c; }
  row.push(f); if (row.some(x => x.trim() !== "")) rows.push(row); return rows;
}
async function csvUpload(file) {
  await loadProducts();
  const rows = csvParse(await file.text()); if (rows.length < 2) return toast("The file is empty", true);
  const h = rows[0].map(x => x.trim().toLowerCase().replace(/[\s-]+/g, "_")), col = (...n) => { for (const x of n) { const i = h.indexOf(x); if (i >= 0) return i; } return -1; };
  const ci = { id: col("id", "product_id"), sku: col("sku", "code"), bc: col("barcode", "bar_code", "ean", "upc"), name: col("name", "product", "product_name"),
    cost: col("purchase_price", "cost", "purchase", "buy_price", "kena_dam"), reg: col("regular_price", "regular", "mrp", "price"), disc: col("discount_price", "discount", "sale_price", "offer_price"), qty: col("quantity", "qty", "stock") };
  if (ci.id < 0 && ci.sku < 0 && ci.bc < 0 && ci.name < 0) return toast("The file needs one of these columns: id, sku, barcode or name", true);
  const bySku = {}, byBc = {}, byName = {}; S.products.forEach(p => { if (p.sku) bySku[String(p.sku).toLowerCase()] = p; if (p.bc) byBc[p.bc.toLowerCase()] = p; byName[p.n.toLowerCase()] = p; });
  const cell = (r, i) => i >= 0 ? String(r[i] ?? "").trim() : null;
  let n = 0; const miss = [];
  rows.slice(1).forEach((r, ri) => {
    const p = (ci.id >= 0 && S.byId[cell(r, ci.id)]) || (ci.sku >= 0 && bySku[cell(r, ci.sku).toLowerCase()]) || (ci.bc >= 0 && byBc[cell(r, ci.bc).toLowerCase()]) || (ci.name >= 0 && byName[cell(r, ci.name).toLowerCase()]);
    if (!p) { miss.push(ri + 2); return; }
    const base = { cost: p.cost ?? "", reg: p.reg, disc: p.disc ?? "", qty: p.qty, bc: p.bc }, e = {};
    for (const k of ["cost", "reg", "disc", "qty"]) { const s = cell(r, ci[k]); if (s === null) continue; const v = s === "" ? "" : String(num(s.replace(/[^\d.]/g, ""))); if (String(v) !== String(base[k])) e[k] = v; }
    if (ci.bc >= 0 && (ci.id >= 0 || ci.sku >= 0 || ci.name >= 0)) { const b = cell(r, ci.bc); if (b !== p.bc) e.bc = b; }
    if (Object.keys(e).length) { S.ed[p.id] = { ...(S.ed[p.id] || {}), ...e }; n++; }
  });
  S.f.view = n ? "edited" : S.f.view; S.f.page = 1; location.hash = "#stock"; rerender();
  toast(`${n} product${n === 1 ? "" : "s"} changed${miss.length ? `, ${miss.length} row${miss.length === 1 ? "" : "s"} not matched (row ${miss.slice(0, 5).join(", ")}${miss.length > 5 ? "…" : ""})` : ""}. Check them, then press Save changes.`, !!miss.length);
}

/* ---------- wholesale shop link (wholesalemart.bd) ---------- */
const wsAgo = t => { if (!t) return "never"; const s = Math.max(0, Date.now() / 1000 - t); return s < 60 ? "just now" : s < 3600 ? Math.round(s / 60) + " min ago" : s < 86400 ? Math.round(s / 3600) + " h ago" : when(t * 1000); };
const wsReady = c => c.mode === "feed" ? !!c.url : !!c.site;
async function wsLoad() { S.ws = await api("wscfg"); S.wsD = null; S.wsDirty = false; }
V.wholesale = async () => {
  await loadProducts();
  if (!S.ws) await wsLoad();
  if (!S.wsSugg) S.wsSugg = (await api("wssugg")).sugg || [];
  const C = S.ws.cfg, D = S.wsD || (S.wsD = JSON.parse(JSON.stringify(C))), last = S.ws.last || null, log = S.ws.log || [], site = D.mode !== "feed";
  const on = D.on && wsReady(D), running = S.ws.running || S.wsBusy === "sync";
  const linked = S.products.filter(p => p.wk).map(p => ({ p, ws: p.ws || null, v: vals(p) }));
  const lq = (S.wsQ || "").toLowerCase(), shown = linked.filter(x => !lq || [x.p.n, x.p.b, x.p.wk, x.ws && x.ws.n].join(" ").toLowerCase().includes(lq));
  const warn = linked.filter(x => x.ws && x.ws.price && x.ws.price >= x.v.sale);
  const sugg = S.wsSugg.filter(x => { const p = S.byId[x.id]; return p && !p.wk && !(p.rej || []).includes(x.k); });
  const sn = S.wsSN || 30, items = S.wsItems;
  const sw = (k, t, s) => `<label class="wsopt"><input type="checkbox" data-wssw="${k}" ${D[k] ? "checked" : ""}><span><b>${t}</b><small class="muted">${s}</small></span></label>`;
  const tile = (label, value, sub, cls = "") => `<div class="tile ${cls}"><small>${label}</small><b>${value}</b>${sub ? `<span>${sub}</span>` : ""}</div>`;
  return `<div class="head"><h1>Wholesale sync</h1><div class="acts"><button type="button" class="btn" data-wsa="sync" ${wsReady(C) && !running ? "" : "disabled"}>${running ? "Syncing… about a minute" : "Sync now"}</button></div></div>
  <div class="tiles">
    ${tile("Auto sync", on ? "On" : "Off", on ? `every ${D.every < 60 ? D.every + " min" : D.every / 60 + " h"}` : "switched off", on ? "good" : "")}
    ${tile("Last sync", running ? "Running…" : last ? wsAgo(last.at) : "Never", running ? "takes about a minute" : last ? (last.ok ? `${last.items} in-stock items read` : "failed") : "press Sync now", last && !last.ok ? "warn" : "")}
    ${tile("Linked products", linked.length, sugg.length ? `${sugg.length} suggestions to check` : "of " + S.products.length)}
    ${tile("Wholesale prices", last && last.ok ? (last.priced ? "Reading" : "Not visible") : "—", warn.length ? `${warn.length} selling at or below wholesale` : last && last.ok && site && !last.priced ? "save your member login" : "none below wholesale", warn.length || (last && last.ok && site && !last.priced) ? "warn" : "")}
  </div>
  ${last && !last.ok ? `<div class="notice"><b>Last sync failed:</b> ${esc(last.error || "")}</div>` : ""}
  ${last && last.ok && last.note ? `<div class="notice">${esc(last.note)}</div>` : ""}
  ${last && last.ok && last.complete === false ? `<div class="notice">Some wholesale pages could not be read last time (${last.okPages} of ${last.pages}), so no product was marked out of stock. It tries again at the next sync.</div>` : ""}

  <section class="panel wsset"><div class="ph"><h2>Connect wholesalemart.bd</h2><label class="wsopt"><input type="checkbox" data-wssw="on" ${D.on ? "checked" : ""}><span><b>Auto sync</b></span></label></div>
    <p class="muted sm">The inventory reads your wholesale shop by itself. Our products and selling prices stay separate; only the purchase price and stock status follow the wholesale shop.</p>
    <div class="chips">${[["site", "Read the wholesale website (recommended)"], ["feed", "Feed from a developer"]].map(([k, l]) => `<button type="button" class="chip ${(k === "site") === site ? "on" : ""}" data-wsmode="${k}">${l}</button>`).join("")}</div>
    ${site ? `<p class="muted sm">Nothing to change on wholesalemart.bd. Stock comes from its product list (only in-stock products are listed there). To read <b>wholesale prices</b>, add the email and password of an <b>approved member</b> account.</p>
    <div class="fgrid"><label class="f"><span>Wholesale shop address</span><input class="in" data-wsf="site" value="${esc(D.site || "")}" placeholder="https://wholesalemart.bd" inputmode="url" autocomplete="off"></label>
      <label class="f"><span>Member email</span><input class="in" type="email" data-wsf="user" value="${esc(D.user || "")}" placeholder="you@example.com" autocomplete="off"></label>
      <label class="f"><span>Password ${C.hasPass ? `<small class="muted">saved</small>` : ""}</span><input class="in" type="password" data-wsf="pass" value="" placeholder="${C.hasPass ? "Leave empty to keep it" : "Member password"}" autocomplete="new-password">
        ${C.hasPass ? `<label class="lbl"><input type="checkbox" data-wssw="clearPass" ${D.clearPass ? "checked" : ""}> Remove the saved password</label>` : ""}</label></div>`
    : `<div class="fgrid"><label class="f"><span>Feed address</span><input class="in" data-wsf="url" value="${esc(D.url || "")}" placeholder="https://wholesalemart.bd/api/ownbeauty/feed" inputmode="url" autocomplete="off"></label>
      <label class="f"><span>API key ${C.hasKey ? `<small class="muted">saved ${esc(C.keyHint)}</small>` : ""}</span><input class="in" type="password" data-wsf="key" value="" placeholder="${C.hasKey ? "Leave empty to keep the saved key" : "Paste the key"}" autocomplete="new-password">
        ${C.hasKey ? `<label class="lbl"><input type="checkbox" data-wssw="clearKey" ${D.clearKey ? "checked" : ""}> Remove the saved key</label>` : ""}</label></div>`}
    <label class="f" style="max-width:260px"><span>Check every</span><select class="in" data-wsf="every">${[15, 30, 60, 180, 360, 720, 1440].map(m => `<option value="${m}" ${+D.every === m ? "selected" : ""}>${m < 60 ? m + " minutes" : m / 60 + " hour" + (m > 60 ? "s" : "")}</option>`).join("")}</select></label>
    <div class="wsopts">${sw("cost", "Wholesale price = purchase price", "Fills the purchase price so profit is always right.")}
      ${sw("out", "Out at wholesale → out of stock here", "When the wholesale shop runs out, the product shows as out of stock. When it comes back, your old quantity returns.")}
      ${sw("autoName", "Link products by name by themselves", "Same brand, same size and nearly the same name. Unsure ones come to you as suggestions.")}
      ${sw("autoSku", "Link products with the same SKU / code", "When our SKU is the same as the wholesale code.")}
      ${site ? "" : sw("qty", "Use the wholesale quantity as our quantity", "For products you don't keep yourself. Overrides the out-of-stock option.")}</div>
    <div class="macts"><button class="btn" type="button" data-wsa="save" ${S.wsBusy ? "disabled" : ""}>${S.wsBusy === "save" ? "Saving…" : "Save settings"}</button>${S.wsDirty ? `<span class="muted sm">Not saved yet</span>` : ""}</div>
    ${site ? "" : `<details class="wsdev"><summary>Instant update (webhook) and feed format for your developer</summary>
      <p class="muted sm">When a price or stock changes on the wholesale shop, it can call this address so the inventory updates at once:</p>
      <div class="linkrow"><input class="in grow" readonly value="${esc(C.hookUrl || "")}" aria-label="Webhook address" style="font:12.5px monospace"><button class="btn ghost sm" type="button" data-wsa="copyhook">Copy</button><button class="btn ghost sm" type="button" data-wsa="newhook">New address</button></div>
      <pre class="wspre">{"products":[{"sku":"OB-1023","name":"COSRX Snail Mucin 96% Essence 100ml","brand":"COSRX","wholesale_price":1150,"stock":42,"in_stock":true}]}</pre></details>`}
  </section>

  ${sugg.length ? `<section class="panel"><div class="ph"><h2>Check these matches (${sugg.length})</h2><button class="btn ghost sm" type="button" data-wsa="okall">Same: all ${Math.min(sn, sugg.length)} shown</button></div>
    <p class="muted sm">These look like the same product but we are not sure. Press <b>Same</b> to link, or <b>Not same</b> so it is never suggested again.</p>
    <div class="wssugg">${sugg.slice(0, sn).map(x => { const p = S.byId[x.id]; return `<div class="wssg"><div><small class="muted">Ours</small><b>${esc(p.n)}</b></div><div><small class="muted">Wholesale · ${Math.round(x.s * 100)}% alike</small><b>${esc(x.n)}</b></div>
      <div class="rowacts"><button class="btn sm" type="button" data-wsok="${esc(x.id)}|${esc(x.k)}">Same</button><button class="btn ghost sm" type="button" data-wsno="${esc(x.id)}|${esc(x.k)}">Not same</button></div></div>`; }).join("")}</div>
    ${sugg.length > sn ? `<button class="btn ghost sm" type="button" data-wsa="more">Show more (${sugg.length - sn} left)</button>` : ""}</section>` : ""}

  ${warn.length ? `<section class="panel"><div class="ph"><h2>Selling at or below the wholesale price</h2></div><ul class="list">${warn.map(x => `<li><span class="grow"><b>${esc(x.p.n)}</b></span><span>wholesale <b>${tk(x.ws.price)}</b> · ours <b class="neg">${tk(x.v.sale)}</b></span></li>`).join("")}</ul><p class="muted sm">Change the selling price in <a href="#stock">Stock &amp; prices</a>.</p></section>` : ""}

  ${last && last.ok ? `<section class="panel"><div class="ph"><h2>Last sync · ${esc(wsAgo(last.at))}</h2></div><p class="muted sm">${last.items} in-stock items on the wholesale shop · ${last.linked} of our products linked · ${last.products} updated${last.mode === "site" ? ` · prices ${last.priced ? "read" : "not visible"}` : ""} · ${last.secs}s${last.why === "manual" ? " · started by you" : last.why === "webhook" ? " · started by the wholesale shop" : ""}</p>
    ${last.sample && last.sample.length ? `<p class="muted sm">Prices read, for example: ${last.sample.map(x => `${esc(x.n)} <b>${tk(x.price)}</b>`).join(" · ")}. If these are not the wholesale prices you see when logged in, check the member login.</p>` : ""}
    ${last.changes && last.changes.length ? `<ul class="wslog">${last.changes.slice(0, 40).map(c => `<li>${esc(c)}</li>`).join("")}${last.changes.length > 40 || last.more ? `<li class="muted">…and ${last.changes.length - 40 + (last.more || 0)} more</li>` : ""}</ul>` : `<p class="muted sm">Nothing changed.</p>`}</section>` : ""}

  <section class="panel"><div class="ph"><h2>Linked products (${linked.length})</h2><input class="in" type="search" data-wsq placeholder="Search linked products" value="${esc(S.wsQ || "")}" style="max-width:240px" aria-label="Search linked products"></div>
    <form data-form="wslink" class="wslink"><input class="in" name="p" list="wsPL" placeholder="Our product (type to search)" autocomplete="off" aria-label="Our product"><input class="in" name="k" list="wsKL" placeholder="Wholesale product (type to search)" autocomplete="off" aria-label="Wholesale product"><button class="btn sm">Link</button></form>
    <datalist id="wsPL">${S.products.map(p => `<option value="${esc(p.n)} [${esc(p.id)}]">`).join("")}</datalist>
    <datalist id="wsKL">${(items || []).map(it => `<option value="${esc(it.n || it.k)} [${esc(it.k)}]">${it.used ? "already linked" : ""}</option>`).join("")}</datalist>
    <p class="muted sm">${items ? `${items.length} wholesale products, ${items.filter(i => !i.used).length} not linked to any of ours.` : `<button type="button" class="btn ghost sm" data-wsa="items">Load the wholesale product list</button> to link one by hand.`}</p>
    ${linked.length ? `<div class="tablewrap"><table class="wstab"><thead><tr><th>Our product</th><th>Wholesale product</th><th>Wholesale price</th><th>Our price</th><th>Wholesale stock</th><th></th></tr></thead><tbody>
      ${shown.slice(0, 200).map(x => `<tr><td class="name"><b>${esc(x.p.n)}</b><small class="muted">${esc(x.p.b || "")}${x.p.wauto ? " · linked automatically" : ""}</small></td><td data-l="Wholesale"><small>${esc(x.ws && x.ws.n || x.p.wk)}</small></td>
        <td data-l="Wholesale price" class="n">${x.ws && x.ws.price ? tk(x.ws.price) : "—"}</td><td data-l="Our price" class="n">${tk(x.v.sale)}</td>
        <td data-l="Stock">${!x.ws ? `<span class="st low">Next sync</span>` : x.ws.missing ? `<span class="st low">Not read</span>` : `<span class="st ${x.ws.in ? "ok" : "out"}">${x.ws.in ? "In stock" : "Out"}${x.ws.in && x.ws.stock != null ? " · " + num(x.ws.stock) : ""}</span>`}</td>
        <td class="rowacts"><button class="btn ghost sm" type="button" data-wsunlink="${esc(x.p.id)}">Unlink</button></td></tr>`).join("")}</tbody></table></div>${shown.length > 200 ? `<p class="muted sm">Showing 200 of ${shown.length}. Search to find others.</p>` : ""}`
      : `<p class="muted">No products are linked yet. Press <b>Save settings</b> and then <b>Sync now</b>: products with the same brand, size and name link by themselves.</p>`}</section>

  ${log.length ? `<section class="panel"><div class="ph"><h2>Change history</h2></div>${log.map(l => `<details class="wshist"><summary><b>${esc(wsAgo(l.at))}</b> · ${l.n} change${l.n === 1 ? "" : "s"}${l.why === "webhook" ? " · instant" : l.why === "manual" ? " · by you" : " · automatic"}</summary><ul class="wslog">${(l.changes || []).map(c => `<li>${esc(c)}</li>`).join("")}</ul></details>`).join("")}</section>` : ""}`;
};
async function wsSave(extra) {
  if (S.wsBusy) return; S.wsBusy = "save"; rerender();
  try { const r = await api("wscfg", { save: 1, cfg: { ...S.wsD, ...(extra || {}) } }); S.ws = r; S.wsD = null; S.wsDirty = false; toast(extra && extra.newHook ? "New webhook address made" : "Wholesale settings saved"); }
  catch (e) { toast(e.message, true); }
  S.wsBusy = ""; rerender();
}
async function wsSync() {
  if (S.wsBusy) return; if (S.wsDirty) { toast("Save the settings first", true); return; }
  S.wsBusy = "sync"; rerender();
  const before = (S.ws.last || {}).at || 0;
  try { const r = await api("wssync", {}); if (r.error) throw new Error(r.error); if (r.running) toast("A sync is already running"); }
  catch (e) { toast(e.message, true); S.wsBusy = ""; rerender(); return; }
  for (let i = 0; i < 60; i++) {
    await new Promise(f => setTimeout(f, 5000));
    try { const w = await api("wscfg"); if (w.last && w.last.at > before && !w.running) { const D = S.wsD, dirty = S.wsDirty; S.ws = w; S.wsD = dirty ? D : null; break; } } catch (e) { }
  }
  S.wsBusy = ""; const L = S.ws.last || {};
  toast(L.at > before ? (L.ok ? `Sync done: ${L.products} product${L.products === 1 ? "" : "s"} updated${L.newLinks ? `, ${L.newLinks} linked` : ""}` : (L.error || "Sync failed")) : "Still running — look again in a minute", L.at > before && !L.ok);
  S.wsItems = null; S.wsSugg = null; await loadProducts(true); if (route().name === "wholesale") rerender();
}
async function wsDo(a, id, k) { await api(a, { id, k }); }
async function wsLink(id, k, quiet) {
  if (!S.byId[id]) { toast("Pick one of our products from the list", true); return false; }
  if (!String(k || "").trim()) { toast("Pick the wholesale product", true); return false; }
  try { await wsDo("wslink", id, String(k).trim()); if (!quiet) toast("Linked. Price and stock come at the next sync."); return true; } catch (e) { toast(e.message, true); return false; }
}
async function wsAfter() { await loadProducts(true); rerender(); }

document.addEventListener("input", e => {
  const t = e.target, d = t.dataset || {};
  if (d.wsf && S.wsD) { S.wsD[d.wsf] = t.value; if (!S.wsDirty) { S.wsDirty = true; const m = $(".wsset .macts"); m && !$(".muted", m) && m.insertAdjacentHTML("beforeend", `<span class="muted sm">Not saved yet</span>`); } }
  else if ("wsq" in d) { S.wsQ = t.value; clearTimeout(S.wsQt); S.wsQt = setTimeout(async () => { await rerender(); const n = $("[data-wsq]"); if (n) { n.focus(); n.selectionStart = n.selectionEnd = n.value.length; } }, 250); }
});
document.addEventListener("change", e => {
  const t = e.target, d = t.dataset || {};
  if (d.wssw && S.wsD) { S.wsD[d.wssw] = t.checked; S.wsDirty = true; rerender(); }
  else if (d.wsf && S.wsD && t.tagName === "SELECT") { S.wsD[d.wsf] = t.value; S.wsDirty = true; rerender(); }
});
document.addEventListener("click", async e => {
  const el = e.target.closest && e.target.closest("[data-wsa],[data-wsunlink],[data-wsmode],[data-wsok],[data-wsno]"); if (!el) return; const d = el.dataset;
  if (d.wsa === "save") wsSave();
  else if (d.wsa === "sync") wsSync();
  else if (d.wsa === "items") { try { S.wsItems = (await api("wsitems")).items || []; if (!S.wsItems.length) toast("Nothing yet — press Sync now first"); } catch (er) { toast(er.message, true); } rerender(); }
  else if (d.wsa === "newhook") { if (confirm("Make a new webhook address? The old one stops working, so give the new one to wholesalemart.bd.")) wsSave({ newHook: 1 }); }
  else if (d.wsa === "copyhook") { const v = S.ws && S.ws.cfg.hookUrl || ""; (navigator.clipboard ? navigator.clipboard.writeText(v) : Promise.reject()).then(() => toast("Copied"), () => toast(v)); }
  else if (d.wsmode && S.wsD) { S.wsD.mode = d.wsmode; S.wsDirty = true; rerender(); }
  else if (d.wsok) { const [id, k] = d.wsok.split("|"); if (await wsLink(id, k, true)) { toast("Linked"); wsAfter(); } }
  else if (d.wsno) { const [id, k] = d.wsno.split("|"); try { await wsDo("wsreject", id, k); wsAfter(); } catch (er) { toast(er.message, true); } }
  else if (d.wsa === "more") { S.wsSN = (S.wsSN || 30) + 30; rerender(); }
  else if (d.wsa === "okall") {
    const L = $$("[data-wsok]").map(b => b.dataset.wsok.split("|")); if (!L.length || !confirm(`Link all ${L.length} shown matches?`)) return;
    let n = 0; for (const [id, k] of L) if (await wsLink(id, k, true)) n++; toast(`${n} linked`); wsAfter();
  }
  else if (d.wsunlink) { if (!confirm("Unlink this product from the wholesale shop?")) return; try { await wsDo("wsunlink", d.wsunlink); toast("Unlinked. It won't link automatically again."); wsAfter(); } catch (er) { toast(er.message, true); } }
});
document.addEventListener("submit", async e => {
  const f = e.target; if (f.dataset.form !== "wslink") return; e.preventDefault();
  const m = /\[([^\]]+)\]\s*$/.exec(f.p.value), k = /\[([^\]]+)\]\s*$/.exec(f.k.value);
  if (await wsLink(m ? m[1] : "", k ? k[1] : f.k.value)) wsAfter();
});

/* ---------- orders from the shop ---------- */
const OST = ["Pending", "Confirmed", "Shipped", "Delivered", "Cancelled"];
const oDate = s => { const d = new Date(s); return isNaN(d) ? "" : d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }); };
const waNum = ph => { const d = String(ph || "").replace(/\D/g, "").replace(/^880/, "0").replace(/^88/, ""); return /^01\d{9}$/.test(d) ? "88" + d : ""; };
const pill = s => `<span class="pill s-${esc(s)}">${esc(s)}</span>`;
async function loadOrders() { const d = await api("orders"); S.orders = d.orders; S.oById = {}; d.orders.forEach(o => S.oById[o.doc + "|" + o.id] = o); }
V.orders = async params => {
  await loadOrders();
  const F = S.of || (S.of = { tab: "all", q: "", page: 1 }); if (params.tab) { F.tab = params.tab; F.page = 1; }
  const q = F.q.trim().toLowerCase();
  const cnt = s => S.orders.filter(o => s === "all" || o.status === s).length;
  const L = S.orders.filter(o => (F.tab === "all" || o.status === F.tab) && (!q || [o.id, o.name, o.phone, o.district, o.items.map(i => i.n).join(" ")].join(" ").toLowerCase().includes(q)));
  const per = 50, pages = Math.max(1, Math.ceil(L.length / per)); if (F.page > pages) F.page = 1;
  const today0 = today(), counted = o => ["Confirmed", "Shipped", "Delivered"].includes(o.status);
  const td = S.orders.filter(o => o.date.slice(0, 10) === today0 && o.status !== "Cancelled");
  return `<div class="head"><h1>Orders</h1><div class="acts"><a class="btn ghost" href="${esc(S.shop)}/admin/orders" target="_blank" rel="noopener">Open in shop admin ↗</a></div></div>
  <div class="tiles">
    <a class="tile ${cnt("Pending") ? "warn" : ""}" href="#orders?tab=Pending"><small>Waiting to confirm</small><b>${cnt("Pending")}</b><span>call and confirm</span></a>
    <a class="tile" href="#orders?tab=Confirmed"><small>To pack and ship</small><b>${cnt("Confirmed")}</b><span>confirmed</span></a>
    <a class="tile" href="#orders?tab=Shipped"><small>On the way</small><b>${cnt("Shipped")}</b><span>with the courier</span></a>
    <div class="tile"><small>Today</small><b>${td.length}</b><span>${tk(td.reduce((a, o) => a + o.total, 0))}</span></div>
  </div>
  <div class="filters"><input class="in" type="search" placeholder="Search order no., name, phone, product…" value="${esc(F.q)}" data-of="q" aria-label="Search orders"></div>
  <div class="chips">${["all", ...OST].map(s => `<button type="button" class="chip ${F.tab === s ? "on" : ""}" data-otab="${s}"><b>${cnt(s)}</b>${s === "all" ? "All" : s}</button>`).join("")}</div>
  <div class="panel tablewrap">${L.length ? `<table class="otab"><thead><tr><th>Order</th><th>Customer</th><th>Products</th><th>Total</th><th>Status</th></tr></thead><tbody>
    ${L.slice((F.page - 1) * per, F.page * per).map(o => `<tr class="click" data-oopen="${esc(o.doc + "|" + o.id)}">
      <td><b>${esc(o.id)}</b><small class="muted">${oDate(o.date)}</small></td>
      <td data-l="Customer"><span><b>${esc(o.name || "—")}</b><small class="muted">${esc(o.phone)}${o.district ? " · " + esc(o.district) : ""}</small></span></td>
      <td data-l="Products"><small>${o.items.map(i => `${esc(i.n)} ×${i.q}`).join("<br>")}</small></td>
      <td data-l="Total" class="n"><b>${tk(o.total)}</b>${o.coupon ? `<small class="muted">${esc(o.coupon)}</small>` : ""}</td>
      <td data-l="Status"><select class="in sm st-sel s-${esc(o.status)}" data-ostatus="${esc(o.doc + "|" + o.id)}" aria-label="Status of ${esc(o.id)}">${OST.map(s => `<option ${s === o.status ? "selected" : ""}>${s}</option>`).join("")}</select></td></tr>`).join("")}</tbody></table>`
    : `<p class="muted pad">No orders here.</p>`}</div>
  ${pager(F.page, pages, "data-opage")}
  <p class="muted sm">Orders come from the shop by themselves. Changing the status here works as in the shop: from <b>Confirmed</b> the goods leave the stock (written in Stock history as "Online order"), a cancelled order puts them back, and the customer gets the status SMS you set in the shop. Delivered orders start a <a href="#reorder">re-order reminder</a>.</p>`;
};
function orderModal(key) {
  const o = S.oById[key]; if (!o) return;
  const ph = waNum(o.phone), dl = o.history.filter(h => h.s === "Delivered").pop();
  modal(`<div class="ph"><h2>Order ${esc(o.id)}</h2>${pill(o.status)}</div>
    <p class="muted sm">${oDate(o.date)} · ${o.pay === "cod" ? "Cash on delivery" : esc(o.pay)}${o.trx ? " · TrxID " + esc(o.trx) : ""}${o.paid ? " · paid" : ""}</p>
    <div class="ocust"><b>${esc(o.name || "—")}</b><span>${esc(o.phone)}</span><span class="muted">${esc([o.addr, o.district].filter(Boolean).join(", "))}</span>
      <span class="acts left">${ph ? `<a class="btn sm ghost" href="tel:+${ph}">📞 Call</a><a class="btn sm ghost" href="https://wa.me/${ph}" target="_blank" rel="noopener">WhatsApp</a>` : ""}</span></div>
    ${o.note ? `<p class="notice">${esc(o.note)}</p>` : ""}
    <table class="lines"><thead><tr><th>Product</th><th>Qty</th><th>Price</th><th>${o.status === "Delivered" ? "Runs out" : ""}</th></tr></thead><tbody>
      ${o.items.map(i => `<tr><td>${esc(i.n)}${i.shade ? ` <small class="muted">${esc(i.shade)}</small>` : ""}</td><td>${i.q}</td><td>${tk(i.p * i.q)}</td><td>${i.rm ? `<a href="#reorder">${fmtDay(i.rm.due)}</a>` : ""}</td></tr>`).join("")}</tbody></table>
    <div class="sumbox"><small>Subtotal ${tk(o.sub)} · delivery ${tk(o.ship)}${o.disc ? ` · discount −${tk(o.disc)}` : ""}${o.coupon ? ` (${esc(o.coupon)})` : ""}</small><b>${tk(o.total)}</b></div>
    <h3 class="sm">Status</h3><div class="chips">${OST.map(s => `<button type="button" class="chip ${s === o.status ? "on" : ""}" data-oset="${esc(key)}|${s}">${s}</button>`).join("")}</div>
    ${o.history.length ? `<ul class="olog">${o.history.map(h => `<li><b>${esc(h.s)}</b> · ${h.at ? when(new Date(h.at).getTime()) : ""}${h.by ? " · " + esc(h.by) : ""}</li>`).join("")}</ul>` : ""}
    <div class="macts"><span class="grow"></span><button type="button" class="btn ghost" data-act="close">Close</button></div>`);
}
async function setOStatus(key, status) {
  const o = S.oById[key]; if (!o || o.status === status) return;
  if (status === "Cancelled" && !confirm(`Cancel order ${o.id}?${["Confirmed", "Shipped", "Delivered"].includes(o.status) ? " Its products go back into stock." : ""}`)) { rerender(); return; }
  const [doc, id] = [key.slice(0, key.lastIndexOf("|")), o.id];
  try {
    const r = await api("order_status", { doc, id, status });
    toast(`${id} → ${status}` + (r.warn && r.warn.length ? " · " + r.warn.join("; ") : ""), !!(r.warn && r.warn.length));
    S.products = null; await loadOrders();
    if (!$("#modal").hidden) orderModal(key); if (route().name === "orders") rerender();
  } catch (e) { toast(e.message, true); rerender(); }
}

/* ---------- re-order reminders ---------- */
const RMT = [["due", "Remind now"], ["soon", "Coming up"], ["sent", "Reminded"], ["won", "Ordered again"], ["closed", "Closed"], ["days", "Product use time"]];
const dayDiff = (a, b) => Math.round((new Date(a + "T00:00:00Z") - new Date(b + "T00:00:00Z")) / 864e5);
V.reorder = async params => {
  const d = await api("rm_list"); S.rm = d; await loadProducts(); const C = d.cfg, T = d.today, R = d.reminders;
  const F = S.rf || (S.rf = { tab: "due", q: "", page: 1 }); if (params.tab) { F.tab = params.tab; F.page = 1; }
  const lim = new Date(Date.parse(T + "T00:00:00Z") + C.before * 864e5).toISOString().slice(0, 10);
  const grp = { due: r => r.status === "wait" && r.due <= lim, soon: r => r.status === "wait" && r.due > lim, sent: r => r.status === "sent", won: r => r.status === "reordered", closed: r => r.status === "closed" };
  const sent30 = R.filter(r => r.sent_at && r.sent_at > Date.now() - 30 * 864e5), won = R.filter(r => r.status === "reordered" && r.sent_at), wonAll = R.filter(r => r.status === "reordered");
  const sentAll = R.filter(r => r.sent_at), rate = sentAll.length ? Math.round(won.length / sentAll.length * 100) : null;
  const tiles = `<div class="tiles">
    <a class="tile ${R.filter(grp.due).length ? "warn" : ""}" href="#reorder?tab=due"><small>Remind now</small><b>${R.filter(grp.due).length}</b><span>finishing in ${C.before} days or less</span></a>
    <a class="tile" href="#reorder?tab=soon"><small>Coming up</small><b>${R.filter(r => grp.soon(r) && r.due <= new Date(Date.parse(T) + 30 * 864e5).toISOString().slice(0, 10)).length}</b><span>in the next 30 days</span></a>
    <a class="tile" href="#reorder?tab=sent"><small>Reminded (30 days)</small><b>${sent30.length}</b><span>${R.filter(grp.sent).length} still waiting</span></a>
    <a class="tile good" href="#reorder?tab=won"><small>Ordered again</small><b>${wonAll.length}</b><span>${rate == null ? "" : rate + "% after a reminder · "}${tk(wonAll.reduce((a, r) => a + r.re_total, 0))}</span></a></div>`;
  const tabs = `<div class="chips">${RMT.map(([k, l]) => `<button type="button" class="chip ${F.tab === k ? "on" : ""}" data-rtab="${k}">${k === "days" ? "" : `<b>${R.filter(grp[k]).length}</b>`}${l}</button>`).join("")}</div>`;
  const head = `<div class="head"><h1>Re-order reminders</h1><div class="acts"><button type="button" class="btn ghost" data-rmcfg>⚙ Settings</button></div></div>`;
  const intro = `<p class="muted sm rmintro">When an order is <b>Delivered</b>, each product gets a date when it will probably run out (delivery day + how long one piece lasts × quantity). A few days before, it shows here so you can remind the customer, with a personal coupon if you like. When they order the same product again (or use the coupon), it moves to <b>Ordered again</b> by itself.${d.sync.new ? ` <b>${d.sync.new} new</b> from delivered orders.` : ""}</p>`;
  if (F.tab === "days") return head + tiles + tabs + rmDays();
  const q = F.q.trim().toLowerCase();
  const L = R.filter(grp[F.tab]).filter(r => !q || [r.cname, r.phone, r.pname, r.oid].join(" ").toLowerCase().includes(q));
  if (F.tab === "sent" || F.tab === "won" || F.tab === "closed") L.sort((a, b) => (b.re_at || b.sent_at || b.created) - (a.re_at || a.sent_at || a.created));
  const per = 50, pages = Math.max(1, Math.ceil(L.length / per)); if (F.page > pages) F.page = 1;
  const left = r => { const n = dayDiff(r.due, T); return n < 0 ? `<span class="st out">ran out ${-n} day${n === -1 ? "" : "s"} ago</span>` : n === 0 ? `<span class="st out">runs out today</span>` : `<span class="st ${n <= C.before ? "low" : "ok"}">in ${n} day${n === 1 ? "" : "s"}</span>`; };
  const rows = L.slice((F.page - 1) * per, F.page * per).map(r => `<tr>
    <td><b>${esc(r.cname || "—")}</b><small class="muted">${esc(r.phone)} · <a href="#orders" data-oq="${esc(r.oid)}">${esc(r.oid)}</a></small></td>
    <td data-l="Product"><span>${esc(r.pname)}${r.qty > 1 ? ` <b>×${r.qty}</b>` : ""}<small class="muted">delivered ${fmtDay(new Date(r.delivered + 6 * 36e5).toISOString().slice(0, 10))}</small></span></td>
    <td data-l="Lasts"><button type="button" class="linkish" data-rmdays="${r.id}" title="Change how long it lasts">${r.days} days ✎</button></td>
    <td data-l="Runs out"><input class="in sm" type="date" value="${esc(r.due)}" data-rmdue="${r.id}" aria-label="Runs out on"><small>${r.status === "wait" ? left(r) : ""}</small></td>
    <td data-l="">${r.status === "reordered" ? `<span class="st ok">✓ ${esc(r.re_oid)} · ${tk(r.re_total)}</span>${r.sent_at ? `<small class="muted">after a reminder${r.coupon ? " · " + esc(r.coupon) : ""}</small>` : `<small class="muted">by themselves</small>`}`
      : r.status === "sent" ? `<small class="muted">Reminded ${when(r.sent_at)} by ${esc(r.sent_via)}${r.sent_n > 1 ? ` (${r.sent_n}×)` : ""}${r.coupon ? " · " + esc(r.coupon) : ""}</small>` : r.status === "closed" ? `<small class="muted">Closed</small>` : ""}
      ${r.note ? `<small class="muted">📝 ${esc(r.note)}</small>` : ""}</td>
    <td class="rowacts">${r.status === "closed" || r.status === "reordered" ? `<button type="button" class="btn sm ghost" data-rmset="${r.id}|wait">Open again</button>`
      : `<button type="button" class="btn sm" data-rmsend="${r.id}">${r.status === "sent" ? "Remind again" : "Remind"}</button><button type="button" class="btn sm ghost" data-rmnote="${r.id}" title="Note">📝</button><button type="button" class="btn sm ghost" data-rmset="${r.id}|closed" title="Finished: no reminder">Close</button>`}</td></tr>`).join("");
  const empty = { due: "Nobody needs a reminder right now.", soon: "Nothing coming up. Reminders appear when orders are delivered.", sent: "No reminders sent yet.", won: "Nobody has ordered again yet.", closed: "Nothing closed." }[F.tab];
  return head + tiles + intro + tabs + `<div class="filters"><input class="in" type="search" placeholder="Search name, phone, product…" value="${esc(F.q)}" data-rf="q" aria-label="Search reminders"></div>
  <div class="panel tablewrap">${L.length ? `<table class="rmtab"><thead><tr><th>Customer</th><th>Product</th><th>Lasts</th><th>Runs out</th><th></th><th></th></tr></thead><tbody>${rows}</tbody></table>` : `<p class="muted pad">${empty}</p>`}</div>${pager(F.page, pages, "data-rpage")}`;
};
function rmDays() {
  const q = (S.rf.dq || "").toLowerCase(), L = S.products.filter(p => !q || (p.n + " " + p.c).toLowerCase().includes(q));
  return `<p class="muted sm rmintro">How many days one piece lasts when used as directed. The guess comes from the size in the name (for example 87 ml cleanser ÷ 1.5 ml a day ≈ 58 days). Type your own number to change it; it is used for the next delivered orders. Empty = use the guess.</p>
  <div class="filters"><input class="in" type="search" placeholder="Search products…" value="${esc(S.rf.dq || "")}" data-rf="dq" aria-label="Search products"></div>
  <div class="panel tablewrap"><table class="rmtab"><thead><tr><th>Product</th><th>Guess</th><th>Lasts (days)</th></tr></thead><tbody>
  ${L.slice(0, 300).map(p => `<tr><td><b>${esc(p.n)}</b><small class="muted">${esc(p.c)}</small></td><td data-l="Guess"><span>${p.dguess[0]} days<small class="muted">${esc(p.dguess[1])}</small></span></td>
    <td data-l="Lasts"><input class="in num sm" type="number" min="1" max="730" value="${p.days || ""}" placeholder="${p.dguess[0]}" data-pdays="${esc(p.id)}" aria-label="Days ${esc(p.n)} lasts"></td></tr>`).join("")}</tbody></table></div>
  ${L.length > 300 ? `<p class="muted sm">Showing 300 of ${L.length}. Search to find others.</p>` : ""}`;
}
async function rmSendForm(id) {
  const r = S.rm.reminders.find(x => x.id === +id); if (!r) return;
  const C = S.rm.cfg, want = S.rmCp ?? C.coupon.on;
  let m; try { m = await api("rm_msg", { id: r.id, coupon: want }); } catch (e) { toast(e.message, true); return; }
  const ph = waNum(r.phone), offer = C.coupon.type === "percent" ? C.coupon.value + "%" : C.coupon.type === "ship" ? "free delivery" : tk(C.coupon.value);
  modal(`<h2>Remind ${esc(r.cname || r.phone)}</h2>
    <p class="muted sm">${esc(r.pname)}${r.qty > 1 ? " ×" + r.qty : ""} · runs out ${fmtDay(r.due)} · ${esc(r.phone)}</p>
    <label class="check"><input type="checkbox" data-rmcp="${r.id}" ${want ? "checked" : ""}> Give a personal coupon (${esc(offer)} off, valid ${C.coupon.days} days${C.coupon.min ? `, on orders over ${tk(C.coupon.min)}` : ""})</label>
    ${m.code ? `<p class="cpcode">Coupon <b>${esc(m.code)}</b> <small class="muted">valid till ${fmtDay(m.exp)} · for one order · not shown on the shop's offer page</small></p>` : ""}
    <form data-form="rmsend"><input type="hidden" name="id" value="${r.id}">
    <label>Message<textarea class="in" name="msg" rows="4" maxlength="600" data-rmmsg>${esc(m.msg)}</textarea><small class="muted" data-rmlen>${m.msg.length} letters · ${/[^\x00-\x7F]/.test(m.msg) ? Math.ceil(m.msg.length / 67) : Math.ceil(m.msg.length / 153)} SMS</small></label>
    <div class="rmvia">
      ${S.rm.sms ? `<button class="btn" name="via" value="sms">✉ Send SMS</button>` : `<span class="muted sm">SMS is off in the shop (Admin → SMS).</span>`}
      ${ph ? `<button type="button" class="btn ghost" data-rmwa="${r.id}">WhatsApp</button><a class="btn ghost" href="tel:+${ph}" data-rmcall="${r.id}">📞 Call</a>` : ""}
      <button type="button" class="btn ghost" data-rmcopy>Copy</button></div></form>
    <div class="macts"><span class="muted sm">WhatsApp and Call open on your phone; the reminder is then marked as sent.</span><span class="grow"></span><button type="button" class="btn ghost" data-act="close">Cancel</button></div>`);
}
async function rmMark(id, via, msg) { await api("rm_send", { id: +id, via, msg }); closeModal(); toast("Marked as reminded"); rerender(); }
function rmCfgForm() {
  const C = S.rm.cfg, cp = C.coupon;
  modal(`<h2>Re-order reminder settings</h2><form data-form="rmcfg">
    <div class="fgrid"><label>Show this many days before it runs out<input class="in" type="number" name="before" min="0" max="60" value="${C.before}"></label>
      <label>Orders delivered in the last (days)<input class="in" type="number" name="maxAge" min="30" max="730" value="${C.maxAge}"></label><span></span></div>
    <label class="check"><input type="checkbox" name="cpon" ${cp.on ? "checked" : ""}> Give a personal coupon by default</label>
    <div class="fgrid"><label>Coupon<select class="in" name="type">${[["percent", "Percent off"], ["flat", "Taka off"], ["ship", "Free delivery"]].map(([k, l]) => `<option value="${k}" ${cp.type === k ? "selected" : ""}>${l}</option>`).join("")}</select></label>
      <label>Value<input class="in" type="number" name="value" min="0" step="any" value="${cp.value}"></label>
      <label>Valid for (days)<input class="in" type="number" name="days" min="1" max="90" value="${cp.days}"></label>
      <label>Minimum order (৳)<input class="in" type="number" name="min" min="0" value="${cp.min}"></label></div>
    <label>Message with a coupon<textarea class="in" name="tpl" rows="3" maxlength="500">${esc(C.tpl)}</textarea></label>
    <label>Message without a coupon<textarea class="in" name="tplNoCode" rows="3" maxlength="500">${esc(C.tplNoCode)}</textarea></label>
    <p class="muted sm">You can use {name} (first name), {product}, {code}, {offer}, {until} (coupon end date), {link} (product page) and {hotline}. Short English messages cost 1 SMS (160 letters); Bangla costs 1 SMS per 70 letters.</p>
    <div class="macts"><span class="grow"></span><button type="button" class="btn ghost" data-act="close">Cancel</button><button class="btn">Save</button></div></form>`);
}

document.addEventListener("click", async e => {
  const el = e.target.closest && e.target.closest("[data-otab],[data-opage],[data-oopen],[data-oset],[data-rtab],[data-rpage],[data-rmsend],[data-rmset],[data-rmdays],[data-rmnote],[data-rmcfg],[data-rmwa],[data-rmcall],[data-rmcopy],[data-oq]"); if (!el) return;
  const d = el.dataset;
  if (d.otab) { S.of.tab = d.otab; S.of.page = 1; history.replaceState(null, "", "#orders"); rerender(); }
  else if (d.opage) { S.of.page = +d.opage; render(); }
  else if (d.oopen) { if (e.target.closest("select,a,button")) return; orderModal(d.oopen); }
  else if (d.oset) { const i = d.oset.lastIndexOf("|"); setOStatus(d.oset.slice(0, i), d.oset.slice(i + 1)); }
  else if (d.oq) { S.of = { tab: "all", q: d.oq, page: 1 }; }
  else if (d.rtab) { S.rf.tab = d.rtab; S.rf.page = 1; history.replaceState(null, "", "#reorder"); rerender(); }
  else if (d.rpage) { S.rf.page = +d.rpage; render(); }
  else if (d.rmsend) rmSendForm(d.rmsend);
  else if (d.rmcfg !== undefined) rmCfgForm();
  else if (d.rmset) { const [id, st] = d.rmset.split("|"); try { await api("rm_edit", { id: +id, status: st }); toast(st === "closed" ? "Closed: no reminder for this one" : "Opened again"); rerender(); } catch (er) { toast(er.message, true); } }
  else if (d.rmdays) {
    const r = S.rm.reminders.find(x => x.id === +d.rmdays), n = prompt(`How many days does it last? (${r.pname}${r.qty > 1 ? " ×" + r.qty : ""})`, r.days); if (n === null) return;
    const all = r.qty >= 1 && confirm(`Use ${Math.round(+n / r.qty)} days for every future order of this product too?`);
    try { await api("rm_edit", { id: r.id, days: +n, all }); rerender(); } catch (er) { toast(er.message, true); }
  }
  else if (d.rmnote) { const r = S.rm.reminders.find(x => x.id === +d.rmnote), n = prompt("Note (for example: called, will order next week)", r.note || ""); if (n === null) return; try { await api("rm_edit", { id: r.id, note: n }); rerender(); } catch (er) { toast(er.message, true); } }
  else if (d.rmwa) { const r = S.rm.reminders.find(x => x.id === +d.rmwa), msg = $("[data-rmmsg]").value; window.open(`https://wa.me/${waNum(r.phone)}?text=${encodeURIComponent(msg)}`, "_blank", "noopener"); rmMark(r.id, "whatsapp", msg).catch(er => toast(er.message, true)); }
  else if (d.rmcall) { rmMark(d.rmcall, "call", $("[data-rmmsg]").value).catch(er => toast(er.message, true)); }
  else if (d.rmcopy !== undefined) { const v = $("[data-rmmsg]").value; (navigator.clipboard ? navigator.clipboard.writeText(v) : Promise.reject()).then(() => toast("Copied"), () => toast("Select the text and copy it", true)); }
});
document.addEventListener("change", async e => {
  const t = e.target, d = t.dataset || {};
  if (d.ostatus) setOStatus(d.ostatus, t.value);
  else if (d.rmdue) { try { await api("rm_edit", { id: +d.rmdue, due: t.value }); toast("Date saved"); rerender(); } catch (er) { toast(er.message, true); } }
  else if (d.pdays) { try { await api("pdays", { id: d.pdays, days: +t.value || 0 }); const p = S.byId[d.pdays]; p.days = +t.value || null; toast("Saved"); } catch (er) { toast(er.message, true); } }
  else if (d.rmcp) { S.rmCp = t.checked; rmSendForm(d.rmcp); }
});
document.addEventListener("input", e => {
  const t = e.target, d = t.dataset || {};
  if (d.of) { S.of[d.of] = t.value; S.of.page = 1; clearTimeout(S.oft); S.oft = setTimeout(async () => { await rerender(); const n = $("[data-of]"); if (n) { n.focus(); n.selectionStart = n.selectionEnd = n.value.length; } }, 300); }
  else if (d.rf) { S.rf[d.rf] = t.value; S.rf.page = 1; clearTimeout(S.rft); S.rft = setTimeout(async () => { await rerender(); const n = $(`[data-rf="${d.rf}"]`); if (n) { n.focus(); n.selectionStart = n.selectionEnd = n.value.length; } }, 300); }
  else if ("rmmsg" in d) { const v = t.value, n = $("[data-rmlen]"); if (n) n.textContent = `${v.length} letters · ${/[^\x00-\x7F]/.test(v) ? Math.ceil(v.length / 67) : Math.ceil(v.length / 153)} SMS`; }
});
document.addEventListener("submit", async e => {
  const f = e.target, kind = f.dataset.form; if (kind !== "rmsend" && kind !== "rmcfg") return; e.preventDefault(); e.stopImmediatePropagation();
  const btn = e.submitter; if (btn) btn.disabled = true;
  try {
    if (kind === "rmsend") { await api("rm_send", { id: +f.id.value, via: "sms", msg: f.msg.value }); closeModal(); toast("SMS sent"); rerender(); }
    else { const x = Object.fromEntries(new FormData(f)); await api("rm_cfg", { cfg: { before: +x.before, maxAge: +x.maxAge, tpl: x.tpl, tplNoCode: x.tplNoCode, coupon: { on: !!x.cpon, type: x.type, value: +x.value, days: +x.days, min: +x.min } } }); S.rmCp = null; closeModal(); toast("Settings saved"); rerender(); }
  } catch (er) { toast(er.message, true); }
  if (btn && document.contains(btn)) btn.disabled = false;
}, true);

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
  document.body.classList.remove("navopen"); $(".scrim").hidden = true; Scanner.stop();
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
  if (d.act === "scan") return Scanner.open(scanned, "Scan a product");
  if (d.act === "scanclose") return Scanner.stop();
  if (d.act === "sclear") { S.sc.log = []; return rerender(); }
  if (d.act === "rpcsv") return rpCsv();
  if (d.act === "scanbc") { const f = t.form; return Scanner.open(code => { f.code.value = code; Scanner.stop(); }, "Scan this product's barcode"); }
  if (d.act === "plscan") return Scanner.open(code => { const p = byCode(code); if (!p) return toast(`Barcode ${code} is not linked to a product. Link it on the Scan page.`, true); readLines(); const l = S.pl.find(x => x.id === p.id) || S.pl.find(x => !x.id && !x.qty); if (l && l.id === p.id) l.qty = String(num(l.qty) + 1); else if (l) Object.assign(l, { id: p.id, qty: "1", cost: p.cost ?? "" }); else S.pl.push({ id: p.id, qty: "1", cost: p.cost ?? "" }); $("#lines").innerHTML = S.pl.map(lineRow).join(""); $("#ptotal").textContent = tk2(plTotal()); toast(`${p.n}: ${S.pl.find(x => x.id === p.id).qty} pcs`); }, "Scan the products you bought");
  if (d.quick) { const p = byCode(S.sc.code); if (p) quickMove(p, d.quick); return; }
  if (d.scmode) { S.sc.mode = d.scmode; return rerender(); }
  if (d.rp) { S.rp.p = d.rp; return render(); }
  if (d.bc) { await loadProducts(); return barcodeForm(d.bc); }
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
function chartTip(e) {
  const g = e.target.closest && e.target.closest(".chart .bar"), c = e.target.closest && e.target.closest(".chart"); if (!c) return;
  const tip = $(".tip", c); $$(".bar.on", c).forEach(x => x.classList.remove("on"));
  if (!g) { tip.hidden = true; return; }
  g.classList.add("on"); tip.textContent = g.dataset.tip; tip.hidden = false;
  const r = c.getBoundingClientRect(), b = g.getBoundingClientRect(); tip.style.left = Math.min(Math.max(b.left - r.left + b.width / 2, 90), r.width - 90) + "px";
}
["mouseover", "focusin"].forEach(t => document.addEventListener(t, chartTip));
document.addEventListener("mouseleave", e => { if (e.target.classList && e.target.classList.contains("chart")) { $(".tip", e.target).hidden = true; $$(".bar.on", e.target).forEach(x => x.classList.remove("on")); } }, true);
document.addEventListener("keydown", e => { if (e.key === "Escape") { if ($("#scanbox")) Scanner.stop(); else if (!$("#modal").hidden) closeModal(); } });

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
  if (d.rpd !== undefined) { S.rp[d.rpd] = t.value; const [a, b] = rpRange(); S.rp.from = S.rp.from || a; S.rp.to = S.rp.to || b; return render(); }
  if (t.matches("[data-csvup]") && t.files[0]) { const f = t.files[0]; t.value = ""; return csvUpload(f).catch(err => toast(err.message, true)); }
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
    if (kind === "code") { if (fd.code.trim()) await scanned(fd.code.trim()); f.reset(); }
    else if (kind === "link") {
      const id = (fd.p.match(/ · ([^·]+)$/) || [])[1]; const p = id && S.byId[id.trim()]; if (!p) throw new Error("Choose the product from the list");
      await api("barcode", { id: p.id, code: fd.code }); p.bc = fd.code; toast(`Barcode linked to ${p.n}`); rerender();
    } else if (kind === "barcode") {
      await api("barcode", { id: fd.id, code: fd.code.trim() }); const p = S.byId[fd.id]; p.bc = fd.code.trim(); if (S.ed[fd.id]) delete S.ed[fd.id].bc;
      closeModal(); toast(p.bc ? "Barcode saved" : "Barcode removed"); rerender();
    } else if (kind === "move") {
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
  const items = ids.map(id => { const e = S.ed[id], it = { id }; for (const k of ["cost", "reg", "disc", "qty"]) if (k in e) it[k] = e[k] === "" ? (k === "qty" ? 0 : null) : num(e[k]); if ("bc" in e) it.bc = e.bc; if ("reg" in it || "disc" in it) { const v = vals(S.byId[id]); it.reg = num(v.reg); it.disc = v.disc === "" ? null : num(v.disc); } return it; });
  try {
    const r = await api("save", { items });
    await loadProducts(true);
    if (r.errors.length) { const bad = new Set(); r.errors.forEach(m => ids.forEach(id => { if (m.startsWith(S.byId[id]?.n + ":") || m.startsWith(id + ":")) bad.add(id); })); Object.keys(S.ed).forEach(id => { if (!bad.has(id)) delete S.ed[id]; }); toast(`Saved ${r.saved}. Not saved: ${r.errors.join("; ")}`, true); }
    else { S.ed = {}; toast(`Saved ${r.saved} product${r.saved === 1 ? "" : "s"}`); }
  } catch (e) { toast(e.message, true); }
  S.busy = false; rerender();
}

loadMe().catch(() => { }).finally(() => render());
