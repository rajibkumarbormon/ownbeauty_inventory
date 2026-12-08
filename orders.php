<?php
// Own Beauty Inventory: the shop's orders, and re-order reminders (when a customer's product is about to finish).
// Do not open this file in the browser.
if (!defined('INV')) { http_response_code(404); exit; }

// ---------------- orders (the shop keeps them per customer: ob_docs col "orders", id = customer, data.list = orders) ----------------
const INV_COUNTED = ['Confirmed', 'Shipped', 'Delivered'];   // the shop takes the goods out of stock from "Confirmed" on

function inv_ms(string $iso): int { $t = strtotime($iso); return $t ? $t * 1000 : 0; }
function inv_phone(string $p): string {
  $d = preg_replace('/\D/', '', $p); if (str_starts_with($d, '880')) $d = substr($d, 2); if (strlen($d) === 10 && $d[0] === '1') $d = '0' . $d;
  return preg_match('/^01[3-9]\d{8}$/', $d) ? $d : '';
}
/** When an order was delivered (its last "Delivered" step), in ms. */
function inv_delivered_at(array $o): int {
  $t = 0; foreach ((array)($o['history'] ?? []) as $h) if (($h['s'] ?? '') === 'Delivered') $t = inv_ms((string)($h['at'] ?? ''));
  return $t ?: inv_ms((string)($o['edited'] ?? $o['date'] ?? ''));
}
/** Every order of every customer, newest first. */
function inv_orders(): array {
  $out = [];
  foreach (inv_docs('orders') as $doc => $d) foreach ((array)($d['list'] ?? []) as $o) {
    if (!is_array($o) || empty($o['id']) || !empty($o['deleted'])) continue;
    $o['_doc'] = (string)$doc; $o['status'] = (string)($o['status'] ?? 'Pending'); $out[] = $o;
  }
  usort($out, fn($a, $b) => strcmp((string)($b['date'] ?? ''), (string)($a['date'] ?? '')));
  return $out;
}

/** The shop's own SMS sender and order messages (Admin → SMS in the shop). False when the shop's files are not found. */
function inv_shop_lib(): bool {
  if (function_exists('ob_sms_send')) return true;
  if (SHOP_DIR === '' || !is_file(SHOP_DIR . '/lib.php') || !is_file(SHOP_DIR . '/notify.php') || function_exists('ob_meta_get')) return false;
  if (!defined('OB')) define('OB', 1);
  $lvl = error_reporting(E_ALL & ~E_WARNING & ~E_NOTICE);   // the shop's lib reads config.php again: "already defined" warnings are expected
  require_once SHOP_DIR . '/lib.php'; require_once SHOP_DIR . '/notify.php';
  error_reporting($lvl);
  return function_exists('ob_sms_send');
}

/**
 * Change an order's status as the shop's Orders page does: history line, stock out from "Confirmed", stock back when cancelled.
 * Every stock change is written in Stock history. Returns [before-doc, after-doc, problems].
 */
function inv_order_status(string $doc, string $id, string $status): array {
  if (!in_array($status, INV_ORDER_STATUSES, true)) throw new RuntimeException('Unknown status.');
  $d = inv_doc('orders', $doc); if ($d === null) throw new RuntimeException('Order not found.');
  $before = $d; $o = null;
  foreach ($d['list'] as $i => $x) if (($x['id'] ?? '') === $id) { $o = &$d['list'][$i]; break; }
  if ($o === null) throw new RuntimeException('Order not found.');
  $was = (string)($o['status'] ?? 'Pending'); $warn = [];
  if ($was === $status) return [$before, $d, $warn];
  $o['status'] = $status;
  $o['history'] = array_merge((array)($o['history'] ?? []), [['s' => $status, 'at' => gmdate('Y-m-d\TH:i:s') . '.000Z', 'by' => inv_user_label()]]);
  $items = (array)($o['items'] ?? []); unset($o);
  inv_doc_put('orders', $doc, $d);
  $cIn = in_array($status, INV_COUNTED, true); $cWas = in_array($was, INV_COUNTED, true);
  if ($cIn !== $cWas) foreach ($items as $it) {
    $pid = (string)($it['id'] ?? ''); $q = max(1, (int)($it['q'] ?? 1));
    if ($pid === '' || inv_doc('products', $pid) === null) { $warn[] = ($it['n'] ?? $pid) . ': product no longer in the shop, stock not changed'; continue; }
    try { inv_stock($pid, 'add', $cIn ? -$q : $q, $cIn ? 'order' : 'unorder', "Order $id ($was → $status)", null, null, null, $cIn ? $q : -$q, true); }
    catch (RuntimeException $e) { $warn[] = $e->getMessage(); }
  }
  return [$before, $d, $warn];
}

// ---------------- re-order reminders ----------------
const INV_RM_DEFAULT = [
  'before' => 5,      // show a reminder this many days before the product runs out
  'maxAge' => 180,    // only orders delivered in the last 180 days get reminders
  'coupon' => ['on' => true, 'type' => 'percent', 'value' => 10, 'min' => 0, 'days' => 15],
  'tpl' => 'Hi {name}, your {product} may be running low. Reorder with code {code} for {offer} off till {until}: {link} - Own Beauty BD',
  'tplNoCode' => 'Hi {name}, your {product} may be running low. Reorder here: {link} or call {hotline} - Own Beauty BD',
];
function inv_rm_cfg(): array { $v = json_decode((string)(inv_meta_get('inv_rm_cfg') ?? ''), true); return is_array($v) ? array_replace_recursive(INV_RM_DEFAULT, $v) : INV_RM_DEFAULT; }

/**
 * How many days one piece usually lasts, guessed from its name and size (used every day as directed).
 * Returns [days, why]. The owner can set the real number for any product.
 */
function inv_days_guess(array $p): array {
  $n = strtolower(($p['n'] ?? '') . ' ' . ($p['c'] ?? ''));
  $size = null; $unit = '';
  if (preg_match('/(\d+(?:\.\d+)?)\s*(ml|g|gm|gram|grams)\b/', $n, $m)) { $size = (float)$m[1]; $unit = $m[2] === 'ml' ? 'ml' : 'g'; }
  $pcs = preg_match('/\((\d+)\s*(pc|pcs|piece|pieces|sheet|sheets|patch|patches)\)|(\d+)\s*(pcs|pieces|sheets|patches)\b/', $n, $m) ? (int)($m[1] ?: $m[3]) : 0;
  // [keywords, amount used a day (ml or g), fixed days when there is no size]
  $rules = [
    [['sheet mask', 'mask (1', 'mask(1', ' mask (', 'face mask'], 0, 7, 'sheet masks: about 2 a week'],
    [['lip', 'kajal', 'eyeliner', 'mascara', 'brow'], 0, 90, 'lip and eye products last about 3 months'],
    [['shampoo', 'conditioner'], 8, 60, 'shampoo: about 8 ml a wash'],
    [['body wash', 'shower', 'body lotion', 'body cream', 'body butter', 'body oil', 'body scrub'], 5, 60, 'body care: about 5 ml a day'],
    [['hair oil', 'hair serum', 'hair mask'], 3, 60, 'hair care: about 3 ml a use'],
    [['sunscreen', 'sun cream', 'sun stick', 'spf', 'sunblock', 'sun gel', 'sun serum', 'sun milk'], 1.2, 45, 'sunscreen: about 1.2 ml a day (two finger lengths)'],
    [['cleanser', 'face wash', 'cleansing', 'foam', 'micellar', 'cleansing oil', 'cleansing balm'], 1.5, 60, 'cleanser: about 1.5 ml a day'],
    [['toner', 'mist', 'pad'], 3, 60, 'toner: about 3 ml a day'],
    [['essence', 'first treatment'], 1.2, 60, 'essence: about 1.2 ml a day'],
    [['serum', 'ampoule', 'treatment', 'retinol', 'acid', 'niacinamide', 'vitamin c'], 0.6, 60, 'serum: about 0.6 ml a day'],
    [['eye cream', 'eye serum', 'eye gel'], 0.2, 90, 'eye cream: very little a day'],
    [['cream', 'moisturi', 'lotion', 'gel', 'emulsion', 'balm'], 1, 60, 'moisturiser: about 1 g a day'],
    [['scrub', 'exfoliat', 'peel'], 0.7, 60, 'scrub: about 2 times a week'],
  ];
  foreach ($rules as [$keys, $perDay, $fixed, $why]) foreach ($keys as $k) if (str_contains($n, $k)) {
    if ($pcs && $perDay == 0) return [max(7, $pcs * 3), $pcs === 1 ? "1 piece: about 2 a week" : "$pcs pieces, about 2 a week"];
    if ($size && $perDay > 0) return [max(14, min(180, (int)round($size / $perDay))), "$size $unit ÷ $why"];
    return [$fixed, $why];
  }
  if ($pcs) return [max(7, $pcs * 3), $pcs === 1 ? "1 piece" : "$pcs pieces"];
  if ($size) return [max(20, min(120, (int)round($size / 1))), "$size $unit, about 1 a day"];
  return [45, 'no size in the name: 45 days'];
}
/** Days one piece of this product lasts: the number set by hand, else the guess. */
function inv_days(string $pid, ?array $p = null, ?array $iv = null): int {
  $iv = $iv ?? (inv_doc('inv', $pid) ?? []);
  if (!empty($iv['days'])) return (int)$iv['days'];
  $p = $p ?? (inv_doc('products', $pid) ?? []);
  return inv_days_guess($p)[0];
}

/**
 * Bring the reminders up to date with the orders:
 *  - every product of an order delivered in the last maxAge days gets a reminder (due = delivered + days × quantity);
 *  - a reminder whose customer ordered the same product again (or used the reminder's coupon) is marked "reordered".
 */
function inv_rm_sync(): array {
  $pdo = inv_pdo(); $cfg = inv_rm_cfg(); $now = inv_now();
  $have = []; foreach ($pdo->query('SELECT oid, pid FROM inv_reminders') as $r) $have[$r['oid'] . '|' . $r['pid']] = 1;
  $products = inv_docs('products'); $inv = inv_docs('inv'); $orders = inv_orders(); $byPhone = []; $new = 0;
  $ins = $pdo->prepare('INSERT INTO inv_reminders (odoc,oid,pid,pname,qty,cname,phone,delivered,days,due,status,user,created) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)');
  $from = $now - (int)$cfg['maxAge'] * 86400000;
  foreach ($orders as $o) {
    $ph = inv_phone((string)($o['phone'] ?? ''));
    if ($ph && $o['status'] !== 'Cancelled') $byPhone[$ph][] = $o;
    if ($o['status'] !== 'Delivered' || !$ph) continue;
    $at = inv_delivered_at($o); if ($at < $from) continue;
    foreach ((array)($o['items'] ?? []) as $it) {
      $pid = (string)($it['id'] ?? ''); if ($pid === '' || isset($have[$o['id'] . '|' . $pid])) continue;
      $q = max(1, (int)($it['q'] ?? 1)); $days = inv_days($pid, $products[$pid] ?? ['n' => $it['n'] ?? ''], $inv[$pid] ?? []) * $q;
      $ins->execute([$o['_doc'], $o['id'], $pid, mb_substr((string)($it['n'] ?? ''), 0, 250), $q, mb_substr(trim((string)($o['name'] ?? '')), 0, 120), $ph, $at, $days,
        gmdate('Y-m-d', (int)($at / 1000) + 6 * 3600 + $days * 86400), 'wait', 'system', $now]);
      $have[$o['id'] . '|' . $pid] = 1; $new++;
    }
  }
  // ordered again?
  $won = 0; $upd = $pdo->prepare("UPDATE inv_reminders SET status='reordered', re_oid=?, re_total=?, re_at=? WHERE id=?");
  foreach ($pdo->query("SELECT id, oid, pid, phone, delivered, coupon FROM inv_reminders WHERE status IN ('wait','sent')")->fetchAll() as $r) {
    foreach (array_reverse($byPhone[$r['phone']] ?? []) as $o) {   // oldest first
      if ($o['id'] === $r['oid'] || inv_ms((string)($o['date'] ?? '')) <= (int)$r['delivered']) continue;
      $same = $r['coupon'] !== '' && strcasecmp((string)($o['coupon'] ?? ''), $r['coupon']) === 0;
      foreach ((array)($o['items'] ?? []) as $it) if ((string)($it['id'] ?? '') === $r['pid']) $same = true;
      if ($same) { $upd->execute([$o['id'], (float)($o['total'] ?? 0), inv_ms((string)$o['date']), $r['id']]); $won++; if ($r['coupon'] !== '') inv_coupon_off($r['coupon']); break; }
    }
  }
  // personal coupons are for one order: turn off any that has been used
  $used = []; foreach ($orders as $o) if (!empty($o['coupon']) && $o['status'] !== 'Cancelled') $used[strtoupper((string)$o['coupon'])] = 1;
  foreach ($pdo->query("SELECT DISTINCT coupon FROM inv_reminders WHERE coupon <> ''")->fetchAll() as $r) if (isset($used[strtoupper($r['coupon'])])) inv_coupon_off($r['coupon']);
  return ['new' => $new, 'reordered' => $won];
}
function inv_coupon_off(string $code): void { $c = inv_doc('coupons', $code); if ($c && !empty($c['active']) && !empty($c['hidden'])) { $c['active'] = false; inv_doc_put('coupons', $code, $c); } }

/** A personal coupon for one customer (hidden from the shop's offer pages, ends on its date, turned off once used). */
function inv_coupon_make(array $r, array $cfg): array {
  $c = $cfg['coupon']; $abc = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  do { $code = 'OB'; for ($i = 0; $i < 6; $i++) $code .= $abc[random_int(0, strlen($abc) - 1)]; } while (inv_doc('coupons', $code) !== null);
  $exp = gmdate('Y-m-d', time() + 6 * 3600 + max(1, (int)$c['days']) * 86400);
  $type = in_array($c['type'], ['percent', 'flat', 'ship'], true) ? $c['type'] : 'percent';
  inv_doc_put('coupons', $code, ['type' => $type, 'value' => (float)$c['value'], 'min' => (float)$c['min'], 'active' => true, 'hidden' => true, 'exp' => $exp,
    'phone' => $r['phone'], 'note' => 'Re-order: ' . mb_substr($r['cname'], 0, 40), 'by' => 'inventory', 'at' => time()]);
  return ['code' => $code, 'exp' => $exp, 'type' => $type, 'value' => (float)$c['value']];
}
function inv_offer_text(string $type, float $v): string { return $type === 'percent' ? rtrim(rtrim(number_format($v, 1), '0'), '.') . '%' : ($type === 'ship' ? 'free delivery' : 'Tk ' . number_format($v)); }

/** The reminder message for one reminder, with its coupon (made now when asked and not made yet). */
function inv_rm_message(array $r, bool $withCoupon): array {
  $cfg = inv_rm_cfg(); $code = $r['coupon']; $cp = $code !== '' ? inv_doc('coupons', $code) : null;
  if ($withCoupon && (!$cp || empty($cp['active']) || (($cp['exp'] ?? '') !== '' && $cp['exp'] < gmdate('Y-m-d')))) {
    $cp = inv_coupon_make($r, $cfg); $code = $cp['code'];
    inv_pdo()->prepare('UPDATE inv_reminders SET coupon=? WHERE id=?')->execute([$code, $r['id']]);
  }
  $store = inv_doc('config', 'store') ?? [];
  $first = trim(explode(' ', trim($r['cname']))[0] ?? '') ?: 'there';
  $short = mb_strlen($r['pname']) > 40 ? rtrim(mb_substr($r['pname'], 0, 38)) . '..' : $r['pname'];
  $v = ['{name}' => $first, '{product}' => $short, '{link}' => rtrim(SHOP_URL, '/') . '/#product-' . rawurlencode($r['pid']), '{hotline}' => (string)($store['hotline'] ?? ''),
    '{code}' => $withCoupon ? $code : '', '{offer}' => $withCoupon && $cp ? inv_offer_text((string)$cp['type'], (float)$cp['value']) : '',
    '{until}' => $withCoupon && $cp ? date('j M', strtotime((string)$cp['exp'])) : ''];
  $tpl = $withCoupon ? $cfg['tpl'] : $cfg['tplNoCode'];
  return ['msg' => trim(preg_replace('/\s{2,}/', ' ', strtr($tpl, $v))), 'code' => $withCoupon ? $code : '', 'exp' => $withCoupon && $cp ? (string)$cp['exp'] : ''];
}
