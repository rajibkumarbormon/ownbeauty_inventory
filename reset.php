<?php
// Own Beauty Inventory: "Forgot password?" for staff. A one-hour link goes to the account's email.
// The new password works on both the inventory and the shop admin (they share the same accounts).
define('INV', 1);
require __DIR__ . '/lib.php';
inv_schema();
inv_session();
header('X-Robots-Tag: noindex, nofollow');
header('Cache-Control: no-store');

$tok = (string)($_GET['t'] ?? ''); $row = null; $err = ''; $msg = ''; $done = false;
if ($tok !== '') {
  if (preg_match('/^[a-f0-9]{48}$/', $tok)) {
    $s = inv_pdo()->prepare("SELECT * FROM ob_users WHERE reset_hash=? AND reset_exp>? AND role IN ('owner','admin')"); $s->execute([hash('sha256', $tok), time()]); $row = $s->fetch() ?: null; $s->closeCursor();
  }
  if (!$row) $err = 'This link is not valid any more. Ask for a new one below.';
}
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
  if (!hash_equals(inv_csrf(), (string)($_POST['t'] ?? ''))) $err = 'The page was open too long. Please try again.';
  elseif ($row) {
    $p = (string)($_POST['p1'] ?? '');
    if (strlen($p) < 10) $err = 'The password needs at least 10 characters.';
    elseif ($p !== (string)($_POST['p2'] ?? '')) $err = 'The two passwords are not the same.';
    else { inv_pdo()->prepare('UPDATE ob_users SET pass=?, reset_hash=NULL, reset_exp=NULL WHERE id=?')->execute([password_hash($p, PASSWORD_DEFAULT), $row['id']]); $done = true; }
  } elseif (inv_rate_hit('forgot' . inv_ip(), 5, 3600)) $err = 'Too many tries. Please wait a while.';
  else {
    $email = strtolower(trim((string)($_POST['email'] ?? '')));
    $s = inv_pdo()->prepare("SELECT * FROM ob_users WHERE email=? AND role IN ('owner','admin') AND active=1"); $s->execute([$email]); $u = $s->fetch() ?: null; $s->closeCursor();
    if ($u) inv_send_reset($u);
    $msg = 'If this email belongs to a staff account, a reset link is on its way. Check the inbox and the spam folder. The link works for 1 hour.';
  }
}
?><!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow">
<title>Reset password · Own Beauty Inventory</title><link rel="icon" href="logo.png">
<style>
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;padding:16px;font:16px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif;background:#FFF5F8;color:#2B1824}
.b{background:#fff;width:100%;max-width:400px;padding:32px 28px;border-radius:20px;box-shadow:0 24px 48px -28px #A8235A88}
.lg{display:flex;align-items:center;gap:12px;margin-bottom:18px}.lg img{width:48px;height:48px;border-radius:12px}.lg b{display:block;font-size:18px}.lg small{color:#8A6F7E}
h1{font-size:20px;margin:0 0 8px}p{font-size:14px;color:#5B4651}
label{display:block;font-size:14px;font-weight:600;margin:14px 0 6px}input{width:100%;padding:12px 14px;border:1px solid #EAD7DF;border-radius:12px;font:inherit;background:#fff;color:inherit}
input:focus{outline:2px solid #E5436A;border-color:transparent}
button,.btn{display:block;text-align:center;text-decoration:none;width:100%;margin-top:20px;padding:13px;border:0;border-radius:12px;background:#E5436A;color:#fff;font:inherit;font-weight:700;cursor:pointer}button:hover,.btn:hover{background:#C8325A}
.err{background:#FEF3F2;color:#B42318;padding:10px 12px;border-radius:10px}.ok{background:#DDF4E7;color:#1E7A4A;padding:10px 12px;border-radius:10px}a{color:#A8235A}
</style></head><body>
<div class="b">
  <div class="lg"><img src="logo.png" alt=""><span><b>Own Beauty BD</b><small>Inventory</small></span></div>
<?php if ($done): ?>
  <h1>Password changed</h1><p class="ok">Log in with your new password, here and at the shop admin.</p><a class="btn" href="login.php">Log in</a>
<?php elseif ($row): ?>
  <h1>Choose a new password</h1><?php if ($err): ?><p class="err" role="alert"><?= inv_h($err) ?></p><?php endif; ?>
  <form method="post"><input type="hidden" name="t" value="<?= inv_h(inv_csrf()) ?>">
    <label for="p1">New password <small style="font-weight:400;color:#8A6F7E">10+ characters</small></label><input id="p1" name="p1" type="password" required minlength="10" autocomplete="new-password">
    <label for="p2">Type it again</label><input id="p2" name="p2" type="password" required minlength="10" autocomplete="new-password">
    <button>Save new password</button></form>
<?php else: ?>
  <h1>Forgot your password?</h1>
  <?php if ($err): ?><p class="err" role="alert"><?= inv_h($err) ?></p><?php endif; ?><?php if ($msg): ?><p class="ok"><?= inv_h($msg) ?></p><?php endif; ?>
  <form method="post"><input type="hidden" name="t" value="<?= inv_h(inv_csrf()) ?>">
    <p>Write the email address of your staff account. We'll email you a link to choose a new password.</p>
    <label for="e">Email</label><input id="e" name="email" type="email" required autocomplete="email">
    <button>Send reset link</button></form>
  <p style="margin-top:16px">No email on your account? Ask the shop owner to set a new password for you.</p>
  <p><a href="login.php">← Back to log in</a></p>
<?php endif; ?>
</div></body></html>
