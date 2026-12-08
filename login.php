<?php
// Own Beauty Inventory: log in with the shop's owner or admin account.
define('INV', 1);
require __DIR__ . '/lib.php';
inv_session();
header('X-Robots-Tag: noindex, nofollow');
header('Cache-Control: no-store');

if (isset($_POST['logout'])) {
  if (hash_equals(inv_csrf(), (string)($_POST['t'] ?? ''))) { $_SESSION = []; session_destroy(); }
  header('Location: ./login.php'); exit;
}
if (inv_user()) { header('Location: ./'); exit; }

$err = '';
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
  if (!hash_equals(inv_csrf(), (string)($_POST['t'] ?? ''))) $err = 'The page was open too long. Please try again.';
  else { $err = inv_login((string)($_POST['u'] ?? ''), (string)($_POST['p'] ?? '')); if ($err === '') { header('Location: ./'); exit; } }
}
?><!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow">
<title>Log in · Own Beauty Inventory</title><link rel="icon" href="logo.png">
<style>
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;padding:16px;font:16px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif;background:#FFF5F8;color:#2B1824}
.b{background:#fff;width:100%;max-width:400px;padding:32px 28px;border-radius:20px;box-shadow:0 24px 48px -28px #A8235A88}
.lg{display:flex;align-items:center;gap:12px;margin-bottom:22px}.lg img{width:48px;height:48px;border-radius:12px}.lg b{display:block;font-size:18px}.lg small{color:#8A6F7E}
label{display:block;font-size:14px;font-weight:600;margin:14px 0 6px}input{width:100%;padding:12px 14px;border:1px solid #EAD7DF;border-radius:12px;font:inherit;background:#fff;color:inherit}
input:focus{outline:2px solid #E5436A;border-color:transparent}
button{width:100%;margin-top:20px;padding:13px;border:0;border-radius:12px;background:#E5436A;color:#fff;font:inherit;font-weight:700;cursor:pointer}button:hover{background:#C8325A}
.err{background:#FEF3F2;color:#B42318;padding:10px 12px;border-radius:10px;font-size:14px}.muted{color:#8A6F7E;font-size:13px;margin-top:18px}
</style></head><body>
<form class="b" method="post" autocomplete="on">
  <div class="lg"><img src="logo.png" alt=""><span><b>Own Beauty BD</b><small>Inventory</small></span></div>
  <?php if ($err): ?><p class="err" role="alert"><?= inv_h($err) ?></p><?php endif; ?>
  <input type="hidden" name="t" value="<?= inv_h(inv_csrf()) ?>">
  <label for="u">Username, email or phone</label><input id="u" name="u" required autofocus autocomplete="username" value="<?= inv_h((string)($_POST['u'] ?? '')) ?>">
  <label for="p">Password</label><input id="p" name="p" type="password" required autocomplete="current-password">
  <button>Log in</button>
  <p class="muted" style="display:flex;justify-content:space-between;gap:8px"><a href="reset.php" style="color:#A8235A">Forgot password?</a><span>Same account as the shop admin.</span></p>
</form>
</body></html>
