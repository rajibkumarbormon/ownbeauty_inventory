# Own Beauty Inventory

Stock and purchase management for Own Beauty BD, served at **https://inventory.ownbeauty.com.bd**.
A separate project from the shop ([own_beauty](https://github.com/rajibkumarbormon/own_beauty)), but it uses the **same MySQL database**,
so quantities and prices changed here show on the shop at once, and the shop's owner/admin accounts log in here.

## What it does
- **Orders**: the shop's orders, by status, with search. Changing the status here works as in the shop: from Confirmed the goods leave the stock ("Online order" in Stock history), cancelling puts them back, and the customer gets the shop's status SMS.
- **Re-order reminders**: every product of a Delivered order gets the day it will probably run out (delivery day + days one piece lasts × quantity; guessed from the size in the name, or set by hand per product or per order). A few days before, remind the customer by SMS (the shop's gateway), WhatsApp or a call, with a personal one-order coupon (hidden from the shop's offer page, ends on its date). When they order the same product again or use the coupon, it is counted as won.
- **Wholesale sync**: link to wholesalemart.bd: purchase prices and stock status follow the wholesale shop.
- **Dashboard**: stock value (at purchase and selling price), low stock, out of stock, products sold at a loss, money due to suppliers, latest stock changes.
- **Stock & prices**: edit purchase price, regular price, discount price and quantity for many products, then save once. Filters, search, CSV download.
- **Stock in / out** for one product: stock in, stock out, sold offline, damaged/expired, customer return, count correction. Each one is kept in the history with who did it.
- **Purchases**: what you bought, from which supplier, at what price. Saving a purchase adds the quantities to stock and (optionally) sets the purchase prices. Payments and dues per purchase.
- **Suppliers**: contact details, total bought, total due.
- **Stock history**: every change, filter by kind, date or product.
- **Scan barcode**: phone camera (or a USB/Bluetooth scanner) finds the product; fast modes add +1 stock in or −1 sold on every scan. Unknown barcodes are linked to a product once. Purchases can be filled by scanning too.
- **Reports**: sales, profit, cost of goods, discounts, delivery, damaged stock and supplier purchases for any dates, sales per day (or month), products sold, CSV download. Sales are the shop's Confirmed, Shipped and Delivered orders; profit uses today's purchase prices.
- **CSV upload**: change many purchase prices, prices, quantities or barcodes from a CSV (Excel → Save as CSV). Columns: `id`, `sku`, `barcode` or `name` to find the product, and any of `purchase_price`, `regular_price`, `discount_price`, `quantity`, `barcode`. Changes are shown first and saved with "Save changes". The "Download CSV" file has the same columns.

## Files
- `index.php` the app page, `app.js` / `app.css` its code and look
- `api.php` all reads and saves, `lib.php` database and login helpers, `orders.php` orders and re-order reminders, `wholesale.php` wholesale sync
- `login.php` log in (shop owner or admin accounts), `update.php` installs the newest version from GitHub
- `vendor/zxing.min.js` barcode reader for browsers without one built in ([@zxing/library](https://github.com/zxing-js/library) 0.21.3, MIT)
- `config.sample.php` only needed when the shop's settings are not found by themselves (see INSTALL-BANGLA.txt)
- `test/seed.php` local testing with SQLite (never copied to the server by the updater)

## Database
Reads and updates the shop's `ob_docs` (collections `products` and `inv`; reads `orders` for reports; barcodes are kept in `inv` as `bc`), `ob_meta` and `ob_users`, without changing their shape.
Adds its own tables: `inv_moves`, `inv_suppliers`, `inv_purchases` (made by themselves on first open).

## Local test
```
php test/seed.php /path/to/own_beauty
# config.php: define('DB_DSN','sqlite:'.__DIR__.'/test/data/test.sqlite'); define('DB_USER',null); define('DB_PASS',null);
php -S 127.0.0.1:8099
```
Log in with `admin` / `test-password-123`.
