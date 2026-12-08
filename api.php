<?php
// Own Beauty Inventory: the data the inventory page reads and saves. Every call needs a signed-in owner or admin.
define('INV', 1);
require __DIR__ . '/lib.php';

$a = (string)($_GET['a'] ?? '');
try {
  inv_schema();
  $u = inv_user();
  if (!$u) inv_json(['error' => 'Please log in again.', 'login' => true], 401);
  $post = $_SERVER['REQUEST_METHOD'] === 'POST';
  $in = [];
  if ($post) {
    // only the inventory page itself can save (a form on another website cannot send this header or the token)
    if (($_SERVER['HTTP_X_INV'] ?? '') !== inv_csrf()) inv_json(['error' => 'The page is out of date. Reload it and try again.'], 403);
    $in = json_decode((string)file_get_contents('php://input', false, null, 0, 2 * 1024 * 1024), true);
    if (!is_array($in)) inv_json(['error' => 'bad request'], 400);
  }
  $num = fn($v) => is_numeric($v) ? (float)$v : null;
  $str = fn($v, $n = 250) => mb_substr(trim((string)$v), 0, $n);

  switch ($a) {

  case 'products': {   // every product with its quantity, prices and purchase price
    $inv = inv_docs('inv'); $out = [];
    foreach (inv_docs('products') as $id => $p) {
      $iv = $inv[$id] ?? [];
      $o = (float)($p['o'] ?? 0); $pp = (float)($p['p'] ?? 0);
      $out[] = ['id' => (string)$id, 'n' => inv_name($p), 'b' => (string)($p['b'] ?? ''), 'c' => (string)($p['c'] ?? ''), 'sku' => (string)($p['sku'] ?? ''),
        'img' => (string)($p['img'] ?? ''), 'reg' => max($o, $pp), 'disc' => $o > $pp ? $pp : null, 'qty' => (int)($p['stock'] ?? 0), 'sold' => (int)($p['sold'] ?? 0),
        'cost' => isset($iv['cost']) && $iv['cost'] !== '' ? (float)$iv['cost'] : null, 'bc' => (string)($iv['bc'] ?? ''), 'wsOut' => !empty($p['wsOut']),
        'wk' => (string)($iv['wk'] ?? ''), 'wauto' => !empty($iv['auto']), 'rej' => array_values((array)($iv['rej'] ?? [])),
        'ws' => !empty($iv['wk']) && !empty($iv['ws']) ? $iv['ws'] : null];
    }
    usort($out, fn($x, $y) => strcasecmp($x['n'], $y['n']));
    inv_json(['products' => $out, 'low' => INV_LOW, 'shop' => SHOP_URL]);
  }

  case 'save': {   // edits from the stock list: purchase price, regular price, discount price, quantity
    if (!$post) break;
    $done = 0; $errors = [];
    foreach ((array)($in['items'] ?? []) as $it) {
      $id = $str($it['id'] ?? '', 191);
      try {
        $p = inv_doc('products', $id); if ($p === null) throw new RuntimeException("$id: product not found");
        $name = inv_name($p); $set = []; $edited = [];
        if (array_key_exists('reg', $it) || array_key_exists('disc', $it)) {
          $o = (float)($p['o'] ?? 0); $pp = (float)($p['p'] ?? 0);
          $reg = array_key_exists('reg', $it) ? $num($it['reg']) : max($o, $pp);
          $disc = array_key_exists('disc', $it) ? $num($it['disc']) : ($o > $pp ? $pp : null);
          if (!$reg || $reg <= 0) throw new RuntimeException("$name: the regular price is missing");
          if ($disc !== null && $disc > 0 && $disc >= $reg) throw new RuntimeException("$name: the discount price must be less than the regular price");
          $reg = round($reg, 2); $sale = $disc !== null && $disc > 0 ? round($disc, 2) : $reg;
          if ($reg !== (float)$o) { $set['o'] = $reg; $edited[] = 'o'; }
          if ($sale !== (float)$pp) { $set['p'] = $sale; $edited[] = 'p'; }
        }
        if (array_key_exists('bc', $it) && (string)$it['bc'] !== (string)((inv_doc('inv', $id) ?? [])['bc'] ?? '')) inv_set_barcode($id, (string)$it['bc']);
        if (array_key_exists('cost', $it)) { $c = $num($it['cost']); if ($c !== null && $c < 0) throw new RuntimeException("$name: the purchase price cannot be below 0"); inv_set_cost($id, $c); }
        $hasQty = array_key_exists('qty', $it) && $it['qty'] !== '' && $it['qty'] !== null;
        if ($hasQty && (!is_numeric($it['qty']) || (int)$it['qty'] < 0)) throw new RuntimeException("$name: the quantity must be 0 or more");
        if ($hasQty || $set) inv_stock($id, $hasQty ? 'set' : 'add', $hasQty ? (int)$it['qty'] : 0, 'adjust', $hasQty ? 'Changed in the stock list' : '', null, null, $set ?: null);
        inv_mark_edited($id, $edited);
        $done++;
      } catch (Throwable $e) { $errors[] = $e instanceof RuntimeException ? $e->getMessage() : "$id: could not be saved"; if (!$e instanceof RuntimeException) error_log('Inventory save: ' . $e->getMessage()); }
    }
    inv_json(['ok' => !$errors, 'saved' => $done, 'errors' => $errors]);
  }

  // ---- wholesale shop link (settings, passwords and keys stay on the server) ----
  case 'wscfg': {
    require_once __DIR__ . '/wholesale.php';
    $c = ws_cfg();
    if ($post && !empty($in['save'])) {
      $n = (array)($in['cfg'] ?? []);
      foreach (['on', 'cost', 'out', 'qty', 'autoSku', 'autoName'] as $k) $c[$k] = !empty($n[$k]);
      $c['mode'] = ($n['mode'] ?? '') === 'feed' ? 'feed' : 'site';
      $c['site'] = rtrim(mb_substr(trim((string)($n['site'] ?? 'https://wholesalemart.bd')), 0, 200), '/');
      if (!preg_match('#^https://[a-z0-9.-]+$#i', $c['site'])) inv_json(['error' => 'The wholesale shop address must look like https://wholesalemart.bd'], 422);
      $c['user'] = mb_substr(trim((string)($n['user'] ?? '')), 0, 160);
      if ((string)($n['pass'] ?? '') !== '') $c['pass'] = (string)$n['pass'];
      if (!empty($n['clearPass'])) $c['pass'] = '';
      $c['url'] = mb_substr(trim((string)($n['url'] ?? '')), 0, 600);
      if ($c['url'] !== '' && !preg_match('#^https://#i', $c['url'])) inv_json(['error' => 'The feed address must start with https://'], 422);
      $c['every'] = max(5, min(1440, (int)($n['every'] ?? 30)));
      if (trim((string)($n['key'] ?? '')) !== '') $c['key'] = trim((string)$n['key']);
      if (!empty($n['clearKey'])) $c['key'] = '';
      if (!empty($n['newHook'])) $c['hook'] = bin2hex(random_bytes(16));
      inv_meta_set('ws_cfg', json_encode($c));
    }
    $pub = $c; $pub['hasKey'] = $c['key'] !== ''; $pub['keyHint'] = $c['key'] ? str_repeat('•', 6) . substr($c['key'], -4) : ''; $pub['key'] = '';
    $pub['hasPass'] = $c['pass'] !== ''; $pub['pass'] = '';
    $https = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');
    $pub['hookUrl'] = ($https ? 'https' : 'http') . '://' . ($_SERVER['HTTP_HOST'] ?? 'inventory.ownbeauty.com.bd') . '/wholesale.php?key=' . $c['hook']; unset($pub['hook']);
    inv_json(['cfg' => $pub, 'running' => (int)(inv_meta_get('ws_lock') ?? 0) > time() - 300, 'last' => json_decode((string)(inv_meta_get('ws_last') ?? ''), true), 'log' => json_decode((string)(inv_meta_get('ws_log') ?? ''), true) ?: []]);
  }

  case 'wssync': {   // reading the whole wholesale shop takes about a minute: answer now, sync after
    if (!$post) break;
    require_once __DIR__ . '/wholesale.php';
    if ((int)(inv_meta_get('ws_lock') ?? 0) > time() - 300) inv_json(['started' => false, 'running' => true]);
    if (!ws_ready(ws_cfg())) inv_json(['started' => false, 'error' => 'Add the wholesale shop address first.']);
    session_write_close();
    inv_json_then(['started' => true], function () { @set_time_limit(300); ws_sync('manual'); });
  }

  case 'wsitems': inv_json(['items' => json_decode((string)(inv_meta_get('ws_items') ?? ''), true) ?: []]);
  case 'wssugg': inv_json(['sugg' => json_decode((string)(inv_meta_get('ws_sugg') ?? ''), true) ?: []]);

  case 'wslink': case 'wsreject': case 'wsunlink': {   // link one of our products to a wholesale product, say "not the same", or unlink
    if (!$post) break;
    $id = $str($in['id'] ?? '', 191); $p = inv_doc('products', $id);
    if ($p === null) inv_json(['error' => 'Pick one of our products from the list.'], 404);
    $iv = inv_doc('inv', $id) ?? [];
    if ($a === 'wslink') {
      $k = $str($in['k'] ?? '', 200); if ($k === '') inv_json(['error' => 'Pick the wholesale product.'], 400);
      $iv['wk'] = $k; unset($iv['noLink'], $iv['auto'], $iv['ws']);
    } elseif ($a === 'wsreject') {
      $iv['rej'] = array_slice(array_values(array_unique(array_merge((array)($iv['rej'] ?? []), [$str($in['k'] ?? '', 200)]))), -20);
    } else {
      $bak = $iv['bak'] ?? null;
      if (!empty($iv['wk'])) $iv['rej'] = array_slice(array_values(array_unique(array_merge((array)($iv['rej'] ?? []), [strtolower((string)$iv['wk'])]))), -20);
      unset($iv['wk'], $iv['ws'], $iv['auto'], $iv['bak']); $iv['noLink'] = 1;
      if (!empty($p['wsOut'])) inv_stock($id, 'set', (int)$bak, 'adjust', 'Unlinked from wholesale: quantity back');
    }
    inv_doc_put('inv', $id, $iv);
    inv_json(['ok' => true]);
  }

  case 'barcode': {   // give a product its barcode (or remove it)
    if (!$post) break;
    $id = $str($in['id'] ?? '', 191);
    if (inv_doc('products', $id) === null) inv_json(['error' => 'Product not found.'], 404);
    try { inv_set_barcode($id, (string)($in['code'] ?? '')); } catch (RuntimeException $e) { inv_json(['error' => $e->getMessage()], 409); }
    inv_json(['ok' => true]);
  }

  case 'report': {   // sales and profit from the shop's orders, plus purchases and stock losses, for a period
    $tz = new DateTimeZone('Asia/Dhaka');
    $day = fn($v) => preg_match('/^\d{4}-\d\d-\d\d$/', (string)$v) ? (string)$v : null;
    $from = $day($_GET['from'] ?? '') ?? (new DateTime('first day of this month', $tz))->format('Y-m-d');
    $to = $day($_GET['to'] ?? '') ?? (new DateTime('now', $tz))->format('Y-m-d');
    if ($to < $from) [$from, $to] = [$to, $from];
    $counted = ['Confirmed', 'Shipped', 'Delivered'];   // the shop takes these out of stock: they are sales
    $products = inv_docs('products'); $inv = inv_docs('inv');
    $cost = fn($id) => isset($inv[$id]['cost']) && $inv[$id]['cost'] !== '' ? (float)$inv[$id]['cost'] : null;
    $st = []; $days = []; $items = []; $k = ['orders' => 0, 'revenue' => 0, 'goods' => 0, 'disc' => 0, 'ship' => 0, 'units' => 0, 'cogs' => 0, 'nocost' => 0];
    for ($d = new DateTime($from, $tz), $end = new DateTime($to, $tz); $d <= $end; $d->modify('+1 day')) $days[$d->format('Y-m-d')] = ['sales' => 0, 'orders' => 0, 'profit' => 0];
    foreach (inv_docs('orders') as $doc) foreach ((array)($doc['list'] ?? []) as $o) {
      if (!is_array($o) || !empty($o['deleted']) || empty($o['date'])) continue;
      try { $dt = (new DateTime((string)$o['date']))->setTimezone($tz)->format('Y-m-d'); } catch (Throwable $e) { continue; }
      if ($dt < $from || $dt > $to) continue;
      $s = (string)($o['status'] ?? '') ?: 'Pending';
      $st[$s] = $st[$s] ?? ['n' => 0, 'total' => 0]; $st[$s]['n']++; $st[$s]['total'] += (float)($o['total'] ?? 0);
      if (!in_array($s, $counted, true)) continue;
      $goods = 0; $oc = 0;
      foreach ((array)($o['items'] ?? []) as $i) {
        $id = (string)($i['id'] ?? ''); $q = (int)($i['q'] ?? 1); $p = (float)($i['p'] ?? 0); $c = $cost($id);
        $goods += $q * $p; $k['units'] += $q;
        $it = &$items[$id]; $it = $it ?? ['id' => $id, 'n' => isset($products[$id]) ? inv_name($products[$id]) : (string)($i['n'] ?? $id), 'qty' => 0, 'sales' => 0, 'cost' => 0, 'nocost' => false];
        $it['qty'] += $q; $it['sales'] += $q * $p;
        if ($c === null) { $it['nocost'] = true; $k['nocost'] += $q * $p; } else { $it['cost'] += $q * $c; $oc += $q * $c; }
        unset($it);
      }
      $disc = (float)($o['disc'] ?? 0);
      $k['orders']++; $k['revenue'] += (float)($o['total'] ?? 0); $k['goods'] += $goods; $k['disc'] += $disc; $k['ship'] += (float)($o['ship'] ?? 0); $k['cogs'] += $oc;
      $days[$dt]['sales'] += $goods - $disc; $days[$dt]['orders']++; $days[$dt]['profit'] += $goods - $disc - $oc;
    }
    foreach ($items as &$it) { $it['profit'] = $it['nocost'] ? null : round($it['sales'] - $it['cost'], 2); $it['sales'] = round($it['sales'], 2); $it['cost'] = round($it['cost'], 2); } unset($it);
    usort($items, fn($a, $b) => $b['sales'] <=> $a['sales']);
    // profit counts only products that have a purchase price; sales of the others are shown apart
    $k['profit'] = round($k['goods'] - $k['nocost'] - $k['disc'] * ($k['goods'] > 0 ? ($k['goods'] - $k['nocost']) / $k['goods'] : 0) - $k['cogs'], 2);
    $ms = (new DateTime($from, $tz))->getTimestamp() * 1000; $me = ((new DateTime($to, $tz))->getTimestamp() + 86400) * 1000;
    $s = inv_pdo()->prepare('SELECT COALESCE(SUM(total),0) t, COALESCE(SUM(paid),0) p, COUNT(*) n FROM inv_purchases WHERE day>=? AND day<=?'); $s->execute([$from, $to]); $buy = $s->fetch();
    $s = inv_pdo()->prepare('SELECT pid, type, qty, cost FROM inv_moves WHERE created>=? AND created<? AND type IN (\'damage\',\'sale\',\'return\')'); $s->execute([$ms, $me]);
    $loss = ['damage' => ['qty' => 0, 'value' => 0], 'sale' => ['qty' => 0, 'value' => 0], 'return' => ['qty' => 0, 'value' => 0]];
    foreach ($s as $m) { $q = abs((int)$m['qty']); $c = $m['cost'] !== null ? (float)$m['cost'] : ($cost($m['pid']) ?? 0); $loss[$m['type']]['qty'] += $q; $loss[$m['type']]['value'] += $q * $c; }
    $daysOut = []; foreach ($days as $d => $v) $daysOut[] = ['day' => $d] + array_map(fn($x) => round($x, 2), $v);
    inv_json(['from' => $from, 'to' => $to, 'kpi' => array_map(fn($x) => round($x, 2), $k), 'status' => $st, 'days' => $daysOut, 'items' => array_slice($items, 0, 200),
      'purchases' => ['total' => (float)$buy['t'], 'paid' => (float)$buy['p'], 'n' => (int)$buy['n']], 'moves' => $loss]);
  }

  case 'move': {   // stock in, stock out, damaged, return, count correction for one product
    if (!$post) break;
    $id = $str($in['id'] ?? '', 191); $type = (string)($in['type'] ?? ''); $q = (int)($in['qty'] ?? 0); $note = $str($in['note'] ?? '');
    if (!isset(INV_TYPES[$type]) || $type === 'purchase') inv_json(['error' => 'Choose what happened.'], 400);
    if ($type === 'adjust' ? $q < 0 : $q <= 0) inv_json(['error' => 'Enter how many.'], 400);
    if ($type === 'damage' && $note === '') inv_json(['error' => 'Write why (for example: expired, broken bottle).'], 400);
    $cost = $num($in['cost'] ?? null);
    try {
      [$b, $af] = inv_stock($id, $type === 'adjust' ? 'set' : 'add', in_array($type, ['in', 'return', 'adjust'], true) ? $q : -$q, $type, $note, null, $type === 'in' ? $cost : null);
      if ($type === 'in' && $cost !== null && $cost > 0 && !empty($in['setCost'])) inv_set_cost($id, $cost);
    } catch (RuntimeException $e) { inv_json(['error' => $e->getMessage()], 409); }
    inv_json(['ok' => true, 'before' => $b, 'after' => $af]);
  }

  case 'moves': {   // stock history, newest first
    $w = []; $args = [];
    if (($pid = (string)($_GET['pid'] ?? '')) !== '') { $w[] = 'pid=?'; $args[] = $pid; }
    if (isset(INV_TYPES[$t = (string)($_GET['type'] ?? '')])) { $w[] = 'type=?'; $args[] = $t; }
    if (preg_match('/^\d{4}-\d\d-\d\d$/', $f = (string)($_GET['from'] ?? ''))) { $w[] = 'created>=?'; $args[] = strtotime("$f 00:00:00") * 1000; }
    if (preg_match('/^\d{4}-\d\d-\d\d$/', $f = (string)($_GET['to'] ?? ''))) { $w[] = 'created<?'; $args[] = (strtotime("$f 00:00:00") + 86400) * 1000; }
    $per = 100; $page = max(1, (int)($_GET['page'] ?? 1));
    $where = $w ? ' WHERE ' . implode(' AND ', $w) : '';
    $s = inv_pdo()->prepare("SELECT COUNT(*) FROM inv_moves$where"); $s->execute($args); $total = (int)$s->fetchColumn();
    $s = inv_pdo()->prepare("SELECT * FROM inv_moves$where ORDER BY created DESC, id DESC LIMIT $per OFFSET " . (($page - 1) * $per)); $s->execute($args);
    $rows = $s->fetchAll(); $names = [];
    if ($rows) { $ids = array_values(array_unique(array_column($rows, 'pid')));
      $s = inv_pdo()->prepare('SELECT id, data FROM ob_docs WHERE col=\'products\' AND id IN (' . implode(',', array_fill(0, count($ids), '?')) . ')'); $s->execute($ids);
      foreach ($s as $r) $names[$r['id']] = inv_name(json_decode($r['data'], true) ?: []); }
    foreach ($rows as &$r) { $r['name'] = $names[$r['pid']] ?? '(deleted product)'; foreach (['qty', 'qty_before', 'qty_after', 'created'] as $k) $r[$k] = (int)$r[$k]; $r['cost'] = $r['cost'] === null ? null : (float)$r['cost']; }
    inv_json(['moves' => $rows, 'total' => $total, 'pages' => max(1, (int)ceil($total / $per)), 'types' => INV_TYPES]);
  }

  case 'suppliers': {
    $rows = inv_pdo()->query('SELECT s.*, (SELECT COUNT(*) FROM inv_purchases p WHERE p.supplier_id=s.id) AS n, (SELECT COALESCE(SUM(total),0) FROM inv_purchases p WHERE p.supplier_id=s.id) AS total, (SELECT COALESCE(SUM(total-paid),0) FROM inv_purchases p WHERE p.supplier_id=s.id) AS due FROM inv_suppliers s ORDER BY s.name')->fetchAll();
    foreach ($rows as &$r) { $r['id'] = (int)$r['id']; $r['n'] = (int)$r['n']; $r['total'] = (float)$r['total']; $r['due'] = (float)$r['due']; }
    inv_json(['suppliers' => $rows]);
  }

  case 'supplier': {   // add or change a supplier
    if (!$post) break;
    $name = $str($in['name'] ?? '', 120); if ($name === '') inv_json(['error' => 'Write the supplier\'s name.'], 400);
    $v = [$name, $str($in['phone'] ?? '', 40), $str($in['address'] ?? ''), $str($in['note'] ?? '')];
    if ($id = (int)($in['id'] ?? 0)) { inv_pdo()->prepare('UPDATE inv_suppliers SET name=?, phone=?, address=?, note=? WHERE id=?')->execute([...$v, $id]); inv_pdo()->prepare('UPDATE inv_purchases SET supplier=? WHERE supplier_id=?')->execute([$name, $id]); }
    else { inv_pdo()->prepare('INSERT INTO inv_suppliers (name,phone,address,note,created) VALUES (?,?,?,?,?)')->execute([...$v, inv_now()]); $id = (int)inv_pdo()->lastInsertId(); }
    inv_json(['ok' => true, 'id' => $id]);
  }

  case 'supplier_del': {
    if (!$post) break;
    $id = (int)($in['id'] ?? 0);
    $s = inv_pdo()->prepare('SELECT COUNT(*) FROM inv_purchases WHERE supplier_id=?'); $s->execute([$id]);
    if ($s->fetchColumn()) inv_json(['error' => 'This supplier has purchases, so it is kept. You can change its name or details.'], 409);
    inv_pdo()->prepare('DELETE FROM inv_suppliers WHERE id=?')->execute([$id]);
    inv_json(['ok' => true]);
  }

  case 'purchases': {
    $w = ''; $args = [];
    if ($sid = (int)($_GET['supplier'] ?? 0)) { $w = ' WHERE supplier_id=?'; $args[] = $sid; }
    $s = inv_pdo()->prepare("SELECT id, supplier_id, supplier, ref, day, total, paid, note, user, created, items FROM inv_purchases$w ORDER BY day DESC, id DESC LIMIT 500"); $s->execute($args);
    $rows = $s->fetchAll();
    foreach ($rows as &$r) { $it = json_decode($r['items'], true) ?: []; $r['lines'] = count($it); $r['units'] = array_sum(array_column($it, 'qty')); unset($r['items']);
      foreach (['id', 'supplier_id', 'created'] as $k) $r[$k] = (int)$r[$k]; $r['total'] = (float)$r['total']; $r['paid'] = (float)$r['paid']; }
    inv_json(['purchases' => $rows]);
  }

  case 'purchase': {   // one purchase with its lines
    $s = inv_pdo()->prepare('SELECT * FROM inv_purchases WHERE id=?'); $s->execute([(int)($_GET['id'] ?? 0)]); $r = $s->fetch();
    if (!$r) inv_json(['error' => 'not found'], 404);
    $r['items'] = json_decode($r['items'], true) ?: []; $r['total'] = (float)$r['total']; $r['paid'] = (float)$r['paid']; $r['id'] = (int)$r['id'];
    inv_json(['purchase' => $r]);
  }

  case 'purchase_new': {   // goods bought from a supplier: every line goes into stock
    if (!$post) break;
    $items = []; $total = 0;
    foreach ((array)($in['items'] ?? []) as $it) {
      $id = $str($it['id'] ?? '', 191); $q = (int)($it['qty'] ?? 0); $c = $num($it['cost'] ?? null);
      if ($id === '' && $q === 0) continue;
      $p = inv_doc('products', $id); if ($p === null) inv_json(['error' => 'One of the products was not found. Choose it again from the list.'], 400);
      if ($q <= 0) inv_json(['error' => inv_name($p) . ': enter how many.'], 400);
      if ($c === null || $c < 0) inv_json(['error' => inv_name($p) . ': enter the purchase price (per piece).'], 400);
      $items[] = ['id' => $id, 'n' => inv_name($p), 'qty' => $q, 'cost' => round($c, 2)]; $total += $q * round($c, 2);
    }
    if (!$items) inv_json(['error' => 'Add at least one product.'], 400);
    $day = preg_match('/^\d{4}-\d\d-\d\d$/', (string)($in['day'] ?? '')) ? $in['day'] : date('Y-m-d');
    $sid = (int)($in['supplier_id'] ?? 0); $sname = '';
    if ($sid) { $s = inv_pdo()->prepare('SELECT name FROM inv_suppliers WHERE id=?'); $s->execute([$sid]); $sname = (string)$s->fetchColumn(); if ($sname === '') $sid = 0; }
    $paid = min(max(0, (float)$num($in['paid'] ?? 0)), $total);
    inv_pdo()->prepare('INSERT INTO inv_purchases (supplier_id,supplier,ref,day,items,total,paid,note,user,created) VALUES (?,?,?,?,?,?,?,?,?,?)')
      ->execute([$sid ?: null, $sname, $str($in['ref'] ?? '', 80), $day, json_encode($items, JSON_UNESCAPED_UNICODE), round($total, 2), round($paid, 2), $str($in['note'] ?? ''), inv_user_label(), inv_now()]);
    $pid = (int)inv_pdo()->lastInsertId(); $errors = [];
    foreach ($items as $it) {
      try { inv_stock($it['id'], 'add', $it['qty'], 'purchase', ($sname !== '' ? "From $sname" : 'Purchase') . (($ref = $str($in['ref'] ?? '', 80)) !== '' ? " · $ref" : ''), $pid, $it['cost']);
        if (!empty($in['setCost'])) inv_set_cost($it['id'], $it['cost']); }
      catch (Throwable $e) { $errors[] = $it['n'] . ': ' . ($e instanceof RuntimeException ? $e->getMessage() : 'stock not added'); }
    }
    inv_json(['ok' => !$errors, 'id' => $pid, 'errors' => $errors]);
  }

  case 'purchase_paid': {   // record a payment to the supplier
    if (!$post) break;
    $id = (int)($in['id'] ?? 0); $s = inv_pdo()->prepare('SELECT total FROM inv_purchases WHERE id=?'); $s->execute([$id]); $t = $s->fetchColumn();
    if ($t === false) inv_json(['error' => 'not found'], 404);
    $paid = min(max(0, (float)$num($in['paid'] ?? 0)), (float)$t);
    inv_pdo()->prepare('UPDATE inv_purchases SET paid=? WHERE id=?')->execute([round($paid, 2), $id]);
    inv_json(['ok' => true, 'paid' => $paid]);
  }

  case 'dashboard': {
    $since = (strtotime(date('Y-m-01')) * 1000);
    $q = fn($sql, $args = []) => (function () use ($sql, $args) { $s = inv_pdo()->prepare($sql); $s->execute($args); return $s; })();
    $moves = $q('SELECT type, SUM(qty) AS q, COUNT(*) AS n FROM inv_moves WHERE created>=? GROUP BY type', [$since])->fetchAll();
    $buy = $q('SELECT COALESCE(SUM(total),0) AS t, COUNT(*) AS n FROM inv_purchases WHERE day>=?', [date('Y-m-01')])->fetch();
    $due = (float)$q('SELECT COALESCE(SUM(total-paid),0) FROM inv_purchases')->fetchColumn();
    $recent = $q('SELECT * FROM inv_moves ORDER BY created DESC, id DESC LIMIT 12')->fetchAll();
    $names = []; foreach ($recent as $r) $names[$r['pid']] = 1;
    if ($names) { $ids = array_keys($names); $s = $q('SELECT id, data FROM ob_docs WHERE col=\'products\' AND id IN (' . implode(',', array_fill(0, count($ids), '?')) . ')', $ids); foreach ($s as $r) $names[$r['id']] = inv_name(json_decode($r['data'], true) ?: []); }
    foreach ($recent as &$r) { $r['name'] = is_string($names[$r['pid']] ?? null) ? $names[$r['pid']] : '(deleted product)'; foreach (['qty', 'qty_before', 'qty_after', 'created'] as $k) $r[$k] = (int)$r[$k]; }
    inv_json(['month' => ['moves' => $moves, 'bought' => (float)$buy['t'], 'purchases' => (int)$buy['n']], 'due' => $due, 'recent' => $recent, 'types' => INV_TYPES]);
  }

  case 'me':
    inv_json_then(['user' => ['name' => inv_user_label(), 'role' => $u['role']], 'types' => INV_TYPES, 'low' => INV_LOW, 'shop' => SHOP_URL, 'version' => (string)(inv_meta_get('inv_version') ?? '')], function () { session_write_close(); require_once __DIR__ . '/wholesale.php'; ws_maybe_sync(); });
  }
  inv_json(['error' => 'unknown action'], 400);
} catch (Throwable $e) {
  error_log('Own Beauty Inventory API: ' . $e->getMessage() . ' (' . basename($e->getFile()) . ':' . $e->getLine() . ')');
  inv_json(['error' => 'Something went wrong on the server. Try again.'], 500);
}
