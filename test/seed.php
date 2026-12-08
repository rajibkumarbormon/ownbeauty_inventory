<?php
// Local testing only: makes a SQLite copy of the shop's tables with the shop's seed products and an owner account (admin / test-password-123).
// php test/seed.php /path/to/own_beauty
$shop = $argv[1] ?? dirname(__DIR__, 2) . '/own_beauty';
$db = __DIR__ . '/data/test.sqlite'; @unlink($db);
$pdo = new PDO("sqlite:$db"); $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
$pdo->exec("CREATE TABLE ob_docs (col TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL, updated INTEGER NOT NULL, PRIMARY KEY (col, id))");
$pdo->exec("CREATE TABLE ob_meta (k TEXT PRIMARY KEY, v TEXT NOT NULL)");
$pdo->exec("CREATE TABLE ob_users (id INTEGER PRIMARY KEY AUTOINCREMENT, role TEXT NOT NULL, name TEXT NOT NULL DEFAULT '', email TEXT NULL UNIQUE, phone TEXT NULL UNIQUE, username TEXT NULL UNIQUE, pass TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1, created INTEGER NOT NULL, reset_hash TEXT NULL, reset_exp INTEGER NULL)");
$ins = $pdo->prepare('INSERT INTO ob_docs VALUES (?,?,?,?)'); $n = 0;
foreach (glob("$shop/seed/products/*.json") as $f) { $ins->execute(['products', basename($f, '.json'), file_get_contents($f), 0]); $n++; }
$pdo->prepare('INSERT INTO ob_users (role,name,username,pass,created) VALUES (?,?,?,?,?)')->execute(['owner', 'Owner', 'admin', password_hash('test-password-123', PASSWORD_DEFAULT), 0]);
$pdo->prepare('INSERT INTO ob_users (role,name,username,pass,created) VALUES (?,?,?,?,?)')->execute(['customer', 'Customer', 'cust', password_hash('test-password-123', PASSWORD_DEFAULT), 0]);
echo "Test database: $db ($n products)\n";
