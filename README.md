# Cinnarios

Cinnarios is a shop for physical art prints, built for buyers in Kigali. A buyer reads the size the shop recorded, then hangs that print on their own wall in a phone camera before they decide.

This repository is the **shop**: the web pages and the API. The camera is a separate Unity app, [cinna03/CP](https://github.com/cinna03/CP). The public shop is [https://cinnarios.onrender.com](https://cinnarios.onrender.com).

Capstone project, BSc Software Engineering (AR/VR), African Leadership University.

## What a buyer can do

| Page | What it does |
|---|---|
| Home | The shop entrance. Paintings are public-domain works from the Met. |
| Discover | A small set of paintings, chosen to differ from each other, refreshed on a three-hour cycle. |
| Search | Artist, title, a word for the feel (*flowers*, *warm*), or a size (*large*, *93x74*). |
| Painting | The work, its centimetres, the reproduction price, **Open in camera**, and five works filed as similar. |
| Saved, cart, checkout | A cart and a delivery address. The order is stored as `awaiting_payment`. The shop does not ask for a card. |
| Account | Saved paintings, wall tries, orders, and the delivery address. Delete account removes the account. |
| Sign in | Email and password, Google sign-in, and a 6-digit email code for confirmation and password reset. |
| Try your own piece | A shop page for a print the buyer already owns. The Unity app does not open that link, so it is not part of the camera session. |

Prices on the page are shown in Rwandan francs at a fixed rate of 1 USD = 1,477.385 RWF.

## How the camera is reached

The laptop and the phone must be signed into the **same account**.

1. **Open in camera** on a laptop sends `POST /v1/me/camera` with the painting’s numeric id.
2. The API keeps **one row per account**, and only for **90 seconds**.
3. The phone, inside the shop’s web view, reads `GET /v1/me/camera`, then `POST /v1/me/camera/claim`.
4. The phone opens `cinnarios-ar://try/{sourceId}?api={shop origin}`. The older `cinnarios://try/` form is still accepted. The link carries the painting id and the shop address. It carries no password.
5. The Unity app loads `GET /v1/integrations/ar/artworks/{sourceId}` and hangs a mesh at those centimetres. One centimetre is one hundredth of a metre, and that conversion happens in one place in the phone app.

An id that is not digits is refused. An id that is not in the catalogue is refused. A request with no sign-in is refused.

On an iPhone, Safari can open the custom link directly. A desktop browser must not navigate to it. That is why the laptop uses the account row.

## Price, privacy, and the order

The reproduction price is **150 USD plus 400 USD per square metre**, rounded to the nearest 10 USD, and stored in cents. A 60 × 80 cm print is 340 USD, which is 34,000 cents.

Passwords are hashed with **Argon2id**. Street and phone are encrypted with **AES-256-GCM** before they are stored. Sign-in uses a **JWT**. The website keeps its refresh token in an httpOnly cookie.

An order copies the painting’s id, centimetres, and unit price onto the order line. That line does not point back at the catalogue, so a later change to the catalogue does not rewrite the order. Checkout does not collect a card number. A demonstration payment endpoint can mark an outcome. It does not charge anyone.

Deleting an account removes the user, the orders, and the cart. The audit line records that an account was deleted. It does not keep the person’s name.

## Repository map

```
marketplace-repo/
├── apps/api/                 NestJS 11, prefix /v1, Prisma, PostgreSQL
│   ├── src/auth/             register, login, refresh, Google, password reset
│   ├── src/catalog/          Met catalogue, sizes, the area price
│   ├── src/users/            account, addresses, camera handoff, deletion
│   ├── src/shop/             cart, checkout, orders
│   └── prisma/               schema, migrations, seed
├── apps/web/                 the shop pages, no build step
│   ├── index.html, app.js
│   └── cinnarios/
│       ├── core/             ranking, search, discovery, delivery, own-print checks
│       └── ui/               one class per page
└── packages/contracts/       Zod schemas shared with the API
```

`app.js` is the router. It loads data and passes actions into the page classes. A page draws its own markup. It does not call the API on its own.

The API is organised as NestJS modules. A controller takes the HTTP request, a service holds the rule, and Prisma reads and writes Postgres. Account routes sit behind `JwtAuthGuard`.

## Rules worth reading

| File | Rule |
|---|---|
| `apps/web/cinnarios/core/discovery.js` | Farthest-point sampling. Each next painting is the one most different from those already chosen. A seed tied to the current three-hour block keeps the set stable, then the buyer’s tries tilt it. |
| `apps/web/cinnarios/core/similarity.js` | Weighted rank for “similar in feel”: subject, mood, colour, artist, shape, and closeness in wall area. The top five keep their reasons. |
| `apps/web/cinnarios/core/search.js` | Every word typed must match. Artist, title, feel, and size carry different weights. |
| `apps/api/src/catalog/met/area-pricing.ts` | The same 150 + 400 price as the phone. |
| `apps/api/src/users/users.service.ts` | The 90-second camera row, one per account. |
| `apps/api/src/common/crypto/` | Argon2id passwords and AES-256-GCM for street and phone. |

Subject, colour, and mood are the shop’s own filing. They are used to compare works. They are not a measurement of the paint. The colour guide used on the phone covers a small set of source ids. Size and price use the whole catalogue.

## Run it locally

You need Node.js 22 or newer, and Docker for Postgres.

```bash
npm install
cp .env.example apps/api/.env
```

Fill `JWT_ACCESS_SECRET` and `PII_ENCRYPTION_KEY` in `apps/api/.env`. Each wants 32 bytes of base64. The comment at the top of `.env.example` shows a one-line generator. Leave the Firebase and SMTP values empty until you have those accounts. The shop still runs. Wall-photo upload and outbound email wait until they are set.

```bash
docker compose up -d
cd apps/api
npx prisma migrate deploy
npx prisma db seed
npx tsx src/catalog/sync-curated.ts
cd ../..
```

`sync-curated.ts` needs the network. It loads the curated Met works.

In one terminal, start the API. In another, start the pages.

```bash
npm run dev
node apps/web/server.mjs
```

Open [http://localhost:3000](http://localhost:3000). The API listens on port 3001 at `/v1`.

`docker compose up` can also build the combined image, which serves the pages and the API together on port 8080. That image is Debian-based and installs OpenSSL so Prisma can open Postgres. Set `WEB_ROOT` only when one process serves both. Local development leaves `WEB_ROOT` empty.

On the public host, the first request after the service has been idle waits while the host wakes. Later requests return in about a second.

## Tests

```bash
npm test
```

The API suite does not use a live database. Prisma is replaced in the tests. The cases cover sign-in and tokens, Argon2id, AES-256-GCM, Met public-domain mapping, the area price, account export, and the camera handoff.

The camera cases check four rules: a non-numeric id is refused and nothing is stored, an unknown painting is refused, one row is kept for the signed-in account, and a row older than 90 seconds is hidden. A further case runs the account routes and the service together, from a bad id through send, read, and claim.

The phone’s rule tests live in the Unity project, not in this repository.

## Paintings and credits

The works are from The Metropolitan Museum of Art’s open-access collection and are shown as demonstrations. Sizes are the museum’s centimetres. When the museum’s image host answers the phone with a block page, the Unity app loads the same photograph from Wikimedia Commons.

NestJS, Prisma, hash-wasm, and the page code are used under their own licences. This repository does not add a separate licence file.
