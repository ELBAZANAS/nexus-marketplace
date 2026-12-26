# Nexus Marketplace

Explore both sides of a purchase in one browser. Nexus is a local marketplace demo for learning how a storefront, inventory, order history and seller approvals fit together. Buy an item with demo credit, check the seller’s sales chart, then refund the order and see the stock return.

![Nexus storefront with the featured collection, search, filters and product grid](docs/storefront.png)

[Mobile storefront](docs/mobile.png) · [Night mode](docs/night.png) · [Seller dashboard](docs/seller.png) · [Admin dashboard](docs/admin.png)

## Run locally

Use Node.js 22.12+ or Node.js 24 and npm. From the project folder, run

```sh
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). No API key is required. The server listens on the local loopback interface. Keep using the same hostname and port to see your saved data.

For a production build, stop the development server and run

```sh
npm run build
npm start
```

On Windows, `Launch.ps1` can open the built app in your default browser. It reuses an existing Nexus server when available. Run `npm run build` again after changing the source.

## Try the demo

Select **Sign in** and choose **Buyer**, **Seller** or **Admin** for one-click access to the default accounts. To explore the second store or buyer, enter one of the other sample logins.

| Role | Username | Demo password |
| --- | --- | --- |
| Buyer | `alex_buyer` | `password123` |
| Buyer | `jane_shopper` | `password123` |
| Seller | `alpha_seller` | `password123` |
| Seller | `nordic_living` | `password123` |
| Admin | `admin` | `admin123` |

1. **Shop as a guest.** Search by product, seller or category. Sort by price, newest or best sellers. Use the heart to save an item and the plus button to add it to your cart. Both lists merge into the next buyer account you sign into.
2. **Check out as a buyer.** Choose store credit or the simulated card. Open your profile using the initial in the header to add credit or refund an order. Refunds restore inventory and go back to the original payment method.
3. **Review the sale.** Sign out and choose Seller. Filter sales by product and period, or open Inventory to edit stock. New sellers must be approved before they can sign in.
4. **Manage the marketplace.** Sign in as Admin to approve registrations, inspect orders, compare store revenue and review the activity log.

## Optional assistant

**Ask Nexus** supports local commands such as “find headphones”, “add wireless headphones to my cart” and “show my cart”. The offline matcher understands a limited set of phrases. Review the action result after each request.

For model-generated responses, copy `.env.example` to `.env.local`, set `GEMINI_API_KEY` and restart the server. `QWEN_API_KEY` is an alternative when Gemini is unset. `TAVILY_API_KEY` enables optional web searches. Keep these files and keys private.

## Privacy and limitations

- This is a single-browser teaching demo. Accounts, **plain-text demo passwords**, carts, saved items, orders and activity are kept in local storage. Anyone with access to the browser can inspect or modify them. Use fictional details only.
- There are no real payments, deliveries or bank integrations. The saved-card form retains the last four digits, name, expiry and provider. Use generated demo numbers only.
- The 27 sample photos and collection banner are AI-generated assets bundled with the app. Remote images added by sellers contact the specified host. Browser storage is limited, so use small images.
- Chat sends messages and marketplace context to the local server. If you enable external services, the configured providers can receive conversation text, catalog details and role-specific account or order data. Search queries may go to Tavily. Keep personal information, passwords and keys out of chat.
- Use one tab at a time for purchases. Browser storage does not provide multi-user locking. Clearing site data erases local changes. The sample order history is fixed, so recent periods may have no sales.

## Checks

| Command | Purpose |
| --- | --- |
| `npm run lint` | Type-check the client and server |
| `npm test` | Check carts, checkout, refunds, stale data, storage rollback and catalog upgrades |
| `npm run build` | Compile the client into `dist/client` and the server into `dist/server.cjs` |
| `npm run clean` | Remove build output |

## License

© 2026 [ELBAZANAS](https://github.com/ELBAZANAS/nexus-marketplace). Noncommercial use with attribution. See [LICENSE](LICENSE) for the current terms and [the original notice](LICENSE.original) for the initial release. Third-party dependencies retain their own licenses.
