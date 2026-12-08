# Own Beauty Inventory

Stock and purchase management for Own Beauty BD, served at **https://inventory.ownbeauty.com.bd**.
A separate project from the shop ([own_beauty](https://github.com/rajibkumarbormon/own_beauty)), but it uses the **same MySQL database**,
so quantities and prices changed here show on the shop at once, and the shop's owner/admin accounts log in here.

## What it does
- **Dashboard**: stock value (at purchase and selling price), low stock, out of stock, products sold at a loss, money due to suppliers, latest stock changes.
- **Stock & prices**: edit purchase price, regular price, discount price and quantity for many products, then save once. Filters, search, CSV download.
- **Stock in / out** for one product: stock in, stock out, sold offline, damaged/expired, customer return, count correction. Each one is kept in the history with who did it.
- **Purchases**: what you bought, from which supplier, at what price. Saving a purchase adds the quantities to stock and (optionally) sets the purchase prices. Payments and dues per purchase.
- **Suppliers**: contact details, total bought, total due.
- **Stock history**: every change, filter by kind, date or product.

## Files
- `index.php` the app page, `app.js` / `app.css` its code and look
- `api.php` all reads and saves, `lib.php` database and login helpers
- `login.php` log in (shop owner or admin accounts), `update.php` installs the newest version from GitHub
- `config.sample.php` only needed when the shop's settings are not found by themselves (see INSTALL-BANGLA.txt)
- `test/seed.php` local testing with SQLite (never copied to the server by the updater)

## Database
Reads and updates the shop's `ob_docs` (collections `products` and `inv`), `ob_meta` and `ob_users`, without changing their shape.
Adds its own tables: `inv_moves`, `inv_suppliers`, `inv_purchases` (made by themselves on first open).

## Local test
```
php test/seed.php /path/to/own_beauty
# config.php: define('DB_DSN','sqlite:'.__DIR__.'/test/data/test.sqlite'); define('DB_USER',null); define('DB_PASS',null);
php -S 127.0.0.1:8099
```
Log in with `admin` / `test-password-123`.
