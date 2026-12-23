# clicon

Backend of **Clicon**, a multi-seller electronics marketplace built from the Clicon Figma design.
NestJS monorepo with a GraphQL API and a batch server. The frontend lives in the separate `clicon-web` project.

## Stack

- NestJS 11, Apollo GraphQL (code first), graphql-ws subscriptions
- MongoDB with Mongoose 9, class-validator DTOs
- JWT auth with `AuthGuard`, `RolesGuard` and `WithoutGuard`
- `@nestjs/schedule` jobs in `clicon-batch`, nodemailer for codes

## Apps

| App                 | Port | What it does                                                                          |
| ------------------- | ---- | ------------------------------------------------------------------------------------- |
| `apps/clicon-api`   | 3007 | GraphQL API on `/graphql` (HTTP and WebSocket), image uploads on `/uploads`           |
| `apps/clicon-batch` | 3008 | Clears ended deals every 10 min, ranks products at 01:00, cancels stale orders hourly |

## Run locally

```bash
cp .env.example .env        # set SECRET_TOKEN, MongoDB runs on 127.0.0.1:27017
npm install
npm run seed                # wipes the clicon database and fills it with demo data
npm run start:dev           # API on http://localhost:3007/graphql
npm run start:dev:batch     # batch server (optional)
```

Leave `MAIL_HOST` empty in development. Verification and password reset codes are then printed in the API console as `[DEV MAIL]`.

## Checks and workflow

```bash
npm run lint:check && npm run format:check && npm run typecheck && npm test
```

Work on a branch and open a pull request: GitHub Actions runs the same checks and the build, and `master` only takes
changes that pass. Every merge builds an image named after its commit, so the server can go back to any version.

## Deploy

Live at [clicon.legendaxad.org](https://clicon.legendaxad.org). See [deploy/README.md](deploy/README.md).

## Demo accounts (local, after `npm run seed`)

| Role                        | Email                                                            | Password   |
| --------------------------- | ---------------------------------------------------------------- | ---------- |
| Super admin                 | admin@clicon.com                                                 | admin1234  |
| Seller                      | techstore@clicon.com, gadgethub@clicon.com, smarthome@clicon.com | seller1234 |
| Seller waiting for approval | newshop@clicon.com                                               | seller1234 |
| Buyer                       | kevin@clicon.com, jenny@clicon.com, sam@clicon.com               | buyer1234  |

Test cards for the simulated payment: `4242 4242 4242 4242` is approved, `4000 0000 0000 0002` is declined.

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

Errors use the `Message` enum in `apps/clicon-api/src/libs/enums/common.enum.ts`. Lists return `{ list, metaCounter }` and `limit` is capped (50 or 100).

## Roles

- `USER` buys, reviews delivered items and comments on the blog.
- `SELLER` signs up as `PENDING` and can sell only after a super admin approves the store.
- `ADMIN` manages everything through the `...ByAdmin` operations.

## Postman

Import `docs/clicon.postman_collection.json`. Run **member / login** first: its test script saves the token for every other request. Change the email in its body to sign in as a seller or buyer. Subscriptions (`liveActivity`, `productStockChanged`, `orderStatusChanged`, `sellerOrderArrived`, `storeFollowersChanged`) use graphql-ws on `ws://localhost:3007/graphql`.
