<?php
// Own Beauty Inventory: downloads the newest files from GitHub (rajibkumarbormon/ownbeauty_inventory, branch main) and installs them.
// Open it from the app ("Update" at the top) or run it from a cPanel Cron Job: php /home/USER/inventory.ownbeauty.com.bd/update.php
// Never touches config.php or the database.
define('INV', 1);
require __DIR__ . '/lib.php';

const INV_KEEP = ['config.php', 'error_log'];
const INV_SKIP_DIRS = ['test', '.github', '.git'];
const INV_SKIP_FILES = ['README.md', '.gitignore', 'INSTALL-BANGLA.txt'];

$cli = PHP_SAPI === 'cli';
function page(string $body): void {
  header('Cache-Control: no-store'); header('X-Robots-Tag: noindex');
  echo '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Update inventory</title><style>body{font:16px/1.5 system-ui,sans-serif;background:#FFF7FA;color:#2B1824;display:grid;place-items:center;min-height:100vh;margin:0;padding:16px}.b{background:#fff;padding:28px;border-radius:20px;box-shadow:0 20px 40px -24px #A8235A88;max-width:520px;width:100%}h1{margin:0 0 8px;font-size:24px;color:#A8235A}button,a.btn{display:inline-block;margin-top:12px;padding:12px 20px;border:0;border-radius:10px;background:#E5436A;color:#fff;font:inherit;font-weight:700;text-decoration:none;cursor:pointer}.ok{color:#1E7A4A;background:#E6F6EC;padding:10px;border-radius:10px}.err{color:#B42318;background:#FEF3F2;padding:10px;border-radius:10px}</style></head><body><div class="b"><h1>Update inventory</h1>' . $body . '<p><a href="./">← Back to inventory</a></p></div></body></html>';
  exit;
}
function fail(string $m): void { global $cli; if ($cli) { fwrite(STDERR, "Update failed: $m\n"); exit(1); } page('<p class="err">' . inv_h($m) . '</p>'); }

if (!$cli) {
  if (!inv_user()) { header('Location: login.php'); exit; }
  if ($_SERVER['REQUEST_METHOD'] !== 'POST') page('<p>Get the newest version of the inventory from GitHub.</p><p style="color:#8A6F7E;font-size:14px">Installed: ' . inv_h((string)(inv_meta_get('inv_version') ?: 'not known')) . '</p><form method="post"><input type="hidden" name="t" value="' . inv_h(inv_csrf()) . '"><button>Update now</button></form>');
  if (!hash_equals(inv_csrf(), (string)($_POST['t'] ?? ''))) fail('The page was open too long. Open Update again.');
}
if (!class_exists('ZipArchive')) fail('This hosting is missing the PHP "zip" extension. Turn it on in cPanel → Select PHP Version → Extensions.');
@set_time_limit(300); @ignore_user_abort(true);

$tmp = sys_get_temp_dir() . '/obinv_' . bin2hex(random_bytes(6)); @mkdir($tmp, 0700, true); $zipFile = "$tmp/inv.zip";
$localZip = $cli ? (string)getenv('INV_ZIP') : '';   // for testing: install from a local zip
if ($localZip !== '' && is_file($localZip)) copy($localZip, $zipFile);
else {
  $ch = curl_init('https://codeload.github.com/' . INV_REPO . '/zip/refs/heads/' . INV_BRANCH); $fh = fopen($zipFile, 'wb');
  curl_setopt_array($ch, [CURLOPT_FILE => $fh, CURLOPT_FOLLOWLOCATION => true, CURLOPT_TIMEOUT => 120, CURLOPT_USERAGENT => 'ownbeauty-inventory-updater', CURLOPT_FAILONERROR => true]);
  $ok = curl_exec($ch); $code = curl_getinfo($ch, CURLINFO_HTTP_CODE); $cerr = curl_error($ch); curl_close($ch); fclose($fh);
  if (!$ok) fail($code == 404 ? 'GitHub said "not found". The repository must be Public for this updater.' : "Could not download from GitHub ($code $cerr).");
}
$z = new ZipArchive();
if ($z->open($zipFile) !== true) fail('The downloaded file is not a valid zip.');
$n = 0;
for ($i = 0; $i < $z->numFiles; $i++) {
  $rel = preg_replace('#^[^/]+/#', '', $z->getNameIndex($i));   // drop "ownbeauty_inventory-main/"
  if ($rel === '' || substr($rel, -1) === '/' || strpos($rel, '..') !== false || $rel[0] === '/') continue;
  if (in_array(explode('/', $rel)[0], INV_SKIP_DIRS, true) || in_array($rel, INV_SKIP_FILES, true) || in_array(basename($rel), INV_KEEP, true)) continue;
  $data = $z->getFromIndex($i); if ($data === false) continue;
  $dest = __DIR__ . "/$rel";
  if (!is_dir(dirname($dest))) mkdir(dirname($dest), 0755, true);
  if (!is_file($dest) || file_get_contents($dest) !== $data) { file_put_contents("$dest.new", $data); rename("$dest.new", $dest); @chmod($dest, 0644); $n++; }
}
$ver = (string)($z->getArchiveComment() ?: '');   // GitHub puts the commit id in the zip comment
$z->close(); @unlink($zipFile); @rmdir($tmp);
inv_meta_set('inv_version', ($ver !== '' ? substr($ver, 0, 7) . ' · ' : '') . date('Y-m-d H:i'));
if ($cli) { echo "Updated $n files.\n"; exit(0); }
page('<p class="ok">Done. ' . $n . ' file(s) were updated.</p><a class="btn" href="./">Open the inventory</a>');
