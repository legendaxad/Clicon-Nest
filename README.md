# clicon

Backend of **Clicon**, a multi-seller electronics marketplace built from the Clicon Figma design.
NestJS monorepo with a GraphQL API and a batch server. The frontend lives in the separate `clicon-web` project.

## Stack

- NestJS 11, Apollo GraphQL (code first), graphql-ws subscriptions
- MongoDB with Mongoose 9, class-validator DTOs
- JWT auth with `AuthGuard`, `RolesGuard` and `WithoutGuard`
- `@nestjs/schedule` jobs in `clicon-batch`, nodemailer for codes

## Apps

| App                 | Port | What it does                                                                                           |
| ------------------- | ---- | ------------------------------------------------------------------------------------------------------ |
| `apps/clicon-api`   | 3007 | GraphQL API on `/graphql` (HTTP and WebSocket), chat WebSocket on `/chat`, image uploads on `/uploads` |
| `apps/clicon-batch` | 3008 | Clears ended deals every 10 min, ranks products at 01:00, cancels stale orders hourly                  |

## Run locally

```bash
cp .env.example .env        # set SECRET_TOKEN, MongoDB runs on 127.0.0.1:27017
npm install
npm run seed                # wipes the database of MONGO_DEV and fills it with demo data
npm run start:dev           # API on http://localhost:3007/graphql
npm run start:dev:batch     # batch server (optional)
```

Leave `MAIL_HOST` empty in development. Verification and password reset codes are then printed in the API console as `[DEV MAIL]`.

`npm run seed` deletes everything in `MONGO_DEV` first, so that must be a database of its own. The seed stops without
deleting anything when `MONGO_DEV` and `MONGO_PROD` are the same database, or when an online database has a name without
"test", "dev", "demo" or "local" in it.

## Checks and workflow

```bash
npm run lint:check && npm run format:check && npm run typecheck && npm test
```

Work on a branch and open a pull request: GitHub Actions runs the same checks and the build, and `master` only takes
changes that pass. Every merge builds an image named after its commit, so the server can go back to any version.

## Deploy

Live at [clicon.legendaxad.org](https://clicon.legendaxad.org). See [deploy/README.md](deploy/README.md).

## Demo accounts (local, after `npm run seed`)

| Role                        | Email                                                                                   | Password   |
| --------------------------- | --------------------------------------------------------------------------------------- | ---------- |
| Super admin                 | admin@gmail.com                                                                         | admin1234  |
| Seller                      | northgate, solberg, loudroom, secondplayer, fieldnote or hearth, each @example.com      | seller1234 |
| Seller waiting for approval | brightwire@example.com                                                                  | seller1234 |
| Buyer                       | emma.larsson@example.com (orders in every state), daniel.okafor@example.com and 22 more | buyer1234  |

The people, stores, orders and reviews are made up. The product photos come from
[Amazon Berkeley Objects](https://amazon-berkeley-objects.s3.amazonaws.com/index.html) (CC BY 4.0), see
[images/CREDITS.md](apps/clicon-api/seed/images/CREDITS.md). Products with a 360° view on the website keep their SKU.

## Payments

- Cash on delivery always works. Card payment uses **Stripe Checkout** and shows up as soon as `STRIPE_SECRET_KEY` is set. Without the key the checkout says that card payment is not set up, nothing is simulated.
- The API works out every price, discount, point and total itself. An order becomes `PAID` only after the API has asked Stripe, or after a webhook with a valid signature.
- Local test: put the test key in `.env`, run `stripe listen --forward-to localhost:3007/payment/webhook`, and put the `whsec_...` it prints in `STRIPE_WEBHOOK_SECRET`. The test card is `4242 4242 4242 4242`.
- Webhook events: `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `checkout.session.expired`. Every 10 minutes the API also asks Stripe about open payments, so a lost webhook is not a lost order.
- `WEB_URL` is the address of the website. Stripe sends the customer back there and links in emails use it.
- Shipping: standard is free from $100 and $10 below that (5 days), express is $25 (2 days). Points: 1 per delivered $1, 100 points are worth $1, up to half of an order.

## Shopping assistant

- Set `ANTHROPIC_API_KEY` (from [platform.claude.com](https://platform.claude.com)) to switch it on. Without the key the website says that the assistant is off.
- It searches the real catalog through tools and can only show products that exist. Limits: 10 questions per minute for one visitor and `ASSISTANT_DAILY_LIMIT` answers a day for the store.
- `AI_ASSISTANT_MODEL` is `claude-opus-5-5` and `AI_ASSISTANT_EFFORT` is `low` by default. With `claude-opus-5-6` Anthropic keeps the requests for 30 days, so a real shop would have to say that in its privacy text.

## Live chat

- One public room on its own WebSocket, `ws://localhost:3007/chat` (`src/socket/socket.gateway.ts`). GraphQL subscriptions keep their own socket on `/graphql`.
- Every frame is JSON, `{ "event": "...", "data": {} }`. The website sends `join` (with the login token, or without one as a guest), `message` (`text`) and `remove` (`messageId`, admin only). The server sends `joined` (the last 50 messages), `message`, `remove`, `online` and `error`.
- Guests read, signed-in members write. The token is checked again for every message, so a blocked member stops right away. Limits: 500 characters, 5 messages in 10 seconds for one member.
- Messages are in the `chatMessages` collection. The people online are counted in memory, which is fine for one API process.

## Modules (`apps/clicon-api/src/components`)

| Module                   | Main operations                                                                                     |
| ------------------------ | --------------------------------------------------------------------------------------------------- |
| member, auth, code, mail | signup, login, seller approval, profile, addresses, saved cards, email codes                        |
| category, product        | categories, products with variants and specs, search suggestions, currency rates                    |
| like, view               | likes and recently viewed products                                                                  |
| coupon, order            | coupons, checkout split into one order per seller (shared `orderGroupCode`), tracking               |
| review                   | reviews from delivered orders only, seller replies, admin moderation                                |
| board-article, comment   | blog posts and comments                                                                             |
| inquiry, newsletter      | help center messages and newsletter sign ups                                                        |
| statistic, live          | admin and seller dashboards, live activity subscriptions                                            |
| follow                   | buyers follow approved stores (subscribe, unsubscribe), following list, seller followers and growth |
| payment, point           | payment options, Stripe Checkout, webhook, refunds, loyalty points                                  |
| alert, notification      | price drop and back in stock alerts, messages under the bell                                        |
| brand                    | brand logos and texts for the store, managed by admins                                              |
| assistant                | shopping assistant with Claude                                                                      |
| chat                     | saved chat messages, used by `src/socket`                                                           |

Errors use the `Message` enum in `apps/clicon-api/src/libs/enums/common.enum.ts`. Lists return `{ list, metaCounter }` and `limit` is capped (50 or 100).

## Roles

- `USER` buys, reviews delivered items and comments on the blog.
- `SELLER` signs up as `PENDING` and can sell only after a super admin approves the store.
- `ADMIN` manages everything through the `...ByAdmin` operations.

## Postman

Import `docs/clicon.postman_collection.json` (made before version 2, so the newest operations are not in it). Run **member / login** first: its test script saves the token for every other request. Change the email in its body to sign in as a seller or buyer. Subscriptions (`liveActivity`, `productStockChanged`, `orderStatusChanged`, `sellerOrderArrived`, `storeFollowersChanged`) use graphql-ws on `ws://localhost:3007/graphql`.
