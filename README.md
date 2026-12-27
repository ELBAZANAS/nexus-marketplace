# Nexus Marketplace

Nexus is a responsive storefront for a shop that takes pickup orders. Customers can explore a collection, compare up to three products and reserve available stock. Staff see the same orders at the counter, mark them ready and confirm collection. Payment happens in person.

![Travel collection with interactive product markers and a searchable catalog](docs/travel.png)

[Product comparison](docs/compare.png) · [Mobile storefront](docs/mobile.png) · [Night mode](docs/night.png) · [Mobile pickup queue](docs/queue-mobile.png)

## Start a pickup shop

Install Node.js 24 and npm. In the repository root, run the following commands for a new local store. Replace the example usernames with names for your staff. Each staff command displays a generated password once. Save it in a password manager.

```sh
npm ci
npm run build
npm run staff -- studio manager
npm run staff -- counter operator
npm run shop
```

Open [localhost:3100](http://localhost:3100). Sign in as a manager and add products under **Inventory**. For a trial with 27 sample products, run `npm run sample` before starting the server with an empty catalog. Use a separate database for trials.

On subsequent visits, just run `npm run shop`. Rebuild after changing the source. The website listens on the loopback interface. Serving only the static files will leave out the order API.

## From browsing to collection

1. **Browse as a guest.** Follow a product marker, swipe between collections, filter by price or stock, and compare items side by side. Motion respects the device’s reduced motion preference.
2. **Request pickup.** Create a buyer account in a separate browser profile. Add items to the cart and request pickup. The server checks prices and reserves stock in one database transaction. Retrying the same request with its original key avoids duplicate orders.
3. **Prepare the order.** An operator or manager marks the order ready. Buyers can check their own status. Active pages refresh periodically. Cancelling an eligible order returns its stock once.
4. **Complete the sale.** Take payment separately and mark the order collected. Only collected orders count toward sales. CSV exports reflect the filtered records loaded in the dashboard.

![Staff dashboard with pickup requests, sales totals and order controls](docs/operations.png)

Managers also maintain listings, review low stock and inspect the latest 100 activity entries. Order views include open orders and up to 500 recent closed orders. Keep separate accounting records for complete financial reporting.

## Configuration and recovery

Set these environment variables in the shell that runs the shop and its maintenance commands. Keep the same database path for every command.

| Variable | Purpose |
| --- | --- |
| `NEXUS_STORE` | Display name, defaults to Nexus |
| `NEXUS_PICKUP` | Pickup address, opening times or contact instructions |
| `NEXUS_DB` | SQLite file, defaults to `.nexus-data/store.sqlite` |
| `PORT` | Local port, defaults to 3100 |
| `NEXUS_HTTPS` | Set to `1` behind an HTTPS reverse proxy to require secure cookies |

- Check readiness at [the health endpoint](http://localhost:3100/api/health).
- Run `node dist/shop.cjs reset USERNAME` to generate a replacement password or `node dist/shop.cjs revoke USERNAME` to invalidate credentials. Both end existing sessions for that account.
- Run `npm run backup` to write a checked SQLite snapshot without active sessions under `.nexus-data/backups`. Protect the snapshot like the live database and keep encrypted copies off the server.
- To restore, stop the shop, preserve the current database and its sidecar files, then copy the verified snapshot to a **new** writable filename. Point `NEXUS_DB` at that copy, restart and check accounts, inventory and orders before resuming service. Review credential changes made since the snapshot.

## Privacy and deployment boundaries

The shop stores accounts, salted password hashes, session records, orders, inventory and activity in SQLite. Sessions use HttpOnly cookies. Carts and saved items use tab session storage. External product image URLs can send browser requests to the image host. Restrict access to the database, logs, backups and exported CSV files. The sample catalog and collection photography are AI-generated.

This version targets one store on a single Node server with persistent local storage. It does not process cards, calculate taxes, ship goods or reconcile payments. Before accepting public traffic, configure TLS, review proxy and rate-limit settings, test expected load and recovery, and establish monitoring, privacy and retention procedures. Arrange security review and any required commercial permission before launch.

## Separate marketplace demo

Run `npm run dev` for development or `npm start` after building. Open [localhost:3000](http://localhost:3000). Use **Sign in** to try Buyer, Seller and Admin, or use the [sample accounts](DEMO-ACCOUNTS.txt). Try a simulated checkout, refund, seller approval and sales review.

[Demo storefront](docs/storefront.png) · [Seller dashboard](docs/seller.png) · [Admin dashboard](docs/admin.png)

Use fictional information only. The demo keeps accounts, **plain-text demo passwords**, simulated payment details, orders and activity in browser local storage. Use one tab for purchases. Clearing site data resets the demo. Keep the demo private and separate from shop traffic.

**Ask Nexus** supports basic offline commands such as “find headphones”. For optional external responses, copy `.env.example` to `.env.local`, set `GEMINI_API_KEY` or `QWEN_API_KEY` and restart the demo. `TAVILY_API_KEY` enables web search. Configured providers may receive conversation text, catalog information, account and order context or search queries. Keep keys and sensitive data out of chat. The pickup shop does not expose the demo assistant.

## Verification

```sh
npm run lint
npm test
npm run build
npm run test:browser
```

The browser suite needs Chrome and a free local port (4398 by default, configurable with `NEXUS_TEST_PORT`). It creates an isolated test database and checks storefront controls, concurrent reservations, staff permissions, CSV export, backup integrity and credential revocation. Set `NEXUS_SCREENSHOTS=1` to refresh the shop screenshots using sample data.

## License

© 2026 [ELBAZANAS](https://github.com/ELBAZANAS/nexus-marketplace). Noncommercial use with attribution. Revenue-generating business use requires separate prior written permission. See the [license](LICENSE) and [original notice](LICENSE.original). Third-party dependencies retain their own licenses.
