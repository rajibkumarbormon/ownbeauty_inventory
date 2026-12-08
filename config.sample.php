<?php
// ============================================================================
//  Own Beauty Inventory: settings. Usually NOT needed.
// ============================================================================
// If this folder sits next to the shop's public_html (for example /home/USER/inventory.ownbeauty.com.bd),
// the inventory finds the shop's config.php by itself and uses the same database. Nothing to fill in.
//
// Only if it says "Inventory is not connected yet": rename this file to config.php and fill it in with the SAME
// database details as the shop (open public_html/config.php in cPanel File Manager and copy the 3 DB lines).
define('DB_DSN',  'mysql:host=localhost;dbname=CPANELUSER_ownbeauty;charset=utf8mb4');
define('DB_USER', 'CPANELUSER_obuser');
define('DB_PASS', 'PUT-THE-DATABASE-PASSWORD-HERE');

// The shop's folder on this server, so the shop shows new prices and quantities at once.
define('SHOP_DIR', '/home/CPANELUSER/public_html');
define('SHOP_URL', 'https://ownbeauty.com.bd');
