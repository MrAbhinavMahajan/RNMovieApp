# Movie App

<div align="center" style="display: inline_block">
  <img height="400em" src="https://github.com/user-attachments/assets/cb34c61b-9b89-493d-bc0b-a502182b33b4">
  <img height="400em" src="https://github.com/user-attachments/assets/efb4fc54-cfbd-4367-8e00-0a64c184ad10">
  <img height="400em" src="https://github.com/user-attachments/assets/8aa0d27c-59e3-4f11-a435-538d74f25297">
  <img height="400em" src="https://github.com/user-attachments/assets/ed84e189-c010-4158-bd8d-67a4191ab92c">
  <img height="400em" src="https://github.com/user-attachments/assets/a8ad67c6-32a7-4240-881c-cbdb73a932b9">
  <img height="400em" src="https://github.com/user-attachments/assets/2a65e216-0e5e-4582-99b0-03cc3f63078c">
  <img height="400em" src="https://github.com/user-attachments/assets/9111c960-d3b6-4411-a9eb-ff6ea370a3df">
  <img height="400em" src="https://github.com/user-attachments/assets/732a383a-580c-4c15-a4ca-3f757bb53047">
  <img height="400em" src="https://github.com/user-attachments/assets/6c63931f-c178-4a2a-8ca6-e3a3ef78969c">
</div>

A React Native movie app that uses the TMDB API.

## Features

- Browse: trending carousel, movie lists, search, and a full-screen explore feed.
- Movie details: YouTube trailer with captions, overview, similar movies, reviews, and share links that open the app (`rn-movie-app://`).
- Library: favorites, watchlist, and rated movies, with an edit mode. A movie page has the two switches and a 5-star rating.
- Booking: city, showtimes, a waiting room for showtimes with high demand, a seat map, snacks, offers, payment, and a ticket with an entry code that changes every 30 seconds. See [Booking](#booking).
- Sign-in with a TMDB account. The access token is in the Keychain or Keystore.
- Three themes: light editorial, dark cinema, and high contrast. The default follows the light or dark setting of the device.
- An offline banner, a retry on each failed list, and a time limit of 20 seconds on each request.
- Search by description, behind the flag `vibe_search`: a query such as "rain-soaked mystery under 100 mins, streaming in India" gives filters that the user can remove, a filter by visual mood, and ranked results. It needs the server in `server/`. Without the server or the flag, the search tab is the title search.
- Four more features need the server and a flag each. Without them the app shows no entry point:
  - `group_consensus`: "Decide together" in the Profile tab starts a room. Up to 8 people join with the link `rn-movie-app://room/<id>`, with or without an account, select vibes, answer yes or no to each card, and get the movies that fit the group.
  - `ai_companion`: "Companion" on a movie page has the recap of the earlier movies, the credits scene, and questions about the movie. The answers have no spoilers until the user says that the movie is seen.
  - `cinema_dna`: "Cinema DNA" on a movie page and "Your taste DNA" in the Profile tab show the links between movies, people and production houses, the path between two of them, and the people behind the rated and favorite movies of the user.
  - `atmosphere`: a movie page has the soundtrack, books, albums and games with the feel of the movie, and alerts for a movie that arrives in theatres or on streaming. The Profile tab lists the movies that arrived. The app sends no notification and plays no audio.
- Accessibility: labels, roles, and states on all controls, 44-point targets, and text that follows the font-size setting. The carousel stops for reduced motion and for a screen reader.

## Architecture

```
src/
  app/        App shell, navigation, and the routes that connect the features
  features/   auth, discovery, trailers, library, profile, and the booking steps:
              showtimes, queue-room, seat-map, concessions, offers, checkout, tickets, dispute-recovery
  entities/   movie: the model, API mappers, and poster components that features share
              booking: the model and rules, the client, the order store, and the lock banner
  shared/     theme, ui primitives, lib (http, storage, i18n, telemetry, bff, flags)
packages/
  contracts/  Zod schemas that the app and the server share
server/       the backend of the new features, and the pipeline that enriches the catalogue: see server/README.md
```

Each feature has `api/` (response mappers and React Query hooks), `model/` (types and rules), `hooks/`, and `ui/`.

Import rules, which ESLint enforces:

- `shared` imports from no other layer.
- `entities` imports from `shared`.
- A feature imports from `shared` and from the index of an entity, and not from a different feature.
- `app` connects the features and imports each slice from its index. Each route has its own error boundary.
- The app does not import from `server/`. The code that the two share is in `packages/contracts`, with the alias `@contracts`.

Feature flags: `src/shared/lib/flags.ts` reads `GET /v1/flags` of the server at the sign-in and when the app comes back to the foreground, and saves the answer. Each flag is off until the server turns it on, and `bff_enabled` is the main switch. A feature that is off has no screen and makes no request.

State: TanStack Query for server data, Zustand for the session and the theme, and encrypted MMKV for storage.

## Booking

TMDB has no booking API. `src/entities/booking/client.ts` defines the `BookingClient` interface, and the default client is a mock in memory (`mockClient.ts`). To use a real server, write one implementation of the interface and give it to `setBookingClient`.

- The order in progress is in the booking store. It is not saved, because a seat lock does not survive a restart. Tickets, the city, and a pending payment are saved on the device, so a ticket opens with no network.
- Rules are pure functions in `src/entities/booking/model`: the orphan-seat rule, best available seats, the price with fee, tax and offers (whole paise), the lock milestones, the idempotency key, and the entry code (RFC 6238).
- The seat lock has a countdown. A screen reader hears it at 5 minutes, 2 minutes, 1 minute, and 30 seconds. After the end, the order stays, and the user can hold the same seats again.
- The app sends a payment method and an amount. It has no field for a card number or a UPI id: the payment provider must collect those on its own page. For bank offers, the app takes the first 6 digits of the card only.
- A retry of a payment that got no answer has the same idempotency key. While a payment is in progress, Back does nothing.
- When the bank took the money and the ticket is not confirmed, the app shows the pending screen. It reads the status with a longer wait each time, and it never pays again.

The mock gives these paths: the second showtime of the first cinema has a waiting room; the last showtime of the last cinema has open seating; seat E7 goes to another user at the first try; `Net banking` gives a pending payment; `Wallet` is declined; the promo codes are `FIRST50` and `SNACK100`; a card that starts with `411111` has a bank offer.

## Setup

Create `.env` in the project root:

```
TMDB_READ_ACCESS_TOKEN=<your TMDB read access token>
MMKV_STORAGE_ENCRYPTION_KEY=<a key for the local storage>
# Optional: the address of the server in server/. Without it, the new features stay off.
# For an Android emulator and a server on the same computer: http://10.0.2.2:8787
BFF_BASE_URL=<the address of the server>
```

```
yarn install
yarn ios        # or: yarn android
```

The iOS project uses Swift Package Manager with the prebuilt React Native frameworks. Three things must be in place, and `git clean`, a delete of `node_modules`, or a delete of `ios/build` removes one of them:

- `patches/` gives `react-native-mmkv` and `react-native-share` the `Package.swift` that they do not ship. `yarn install` applies the patches. The two versions are exact in `package.json` because a patch is for one version. Keep `patches/` and `yarn.lock` in git.
- The patch of `react-native-mmkv` is the output of `react-native spm scaffold` with two settings of the podspec that the scaffold drops: the definition `FORCE_POSIX`, and the libraries `z` and `c++`. Without `z`, the app does not link (`Undefined symbols: _crc32`). After a new scaffold of that library, add the two again.
- `ios/build/xcframeworks` has the prebuilt frameworks. It is not in git, and `yarn install` does not make it. `yarn ios` makes it when it is missing (`yarn ios:prepare`, which runs `react-native spm update`). Before a build from Xcode, run `yarn ios:prepare`.
- To start again from nothing: `rm -rf node_modules ios/build && yarn install --frozen-lockfile && yarn ios`.

## Checks

```
yarn typecheck && yarn lint --max-warnings 0 && yarn test && yarn bundle:check
```

The tests run in a time zone west of UTC (`jest.global-setup.js`). `.maestro/browse.yaml` is an end-to-end flow for a simulator or emulator; it is not part of CI.

## Known limits

- The TMDB read token is in the app bundle. To remove it, the app needs a server between it and TMDB.
- A release build sends no errors or analytics until the app gives a sink to `setTelemetrySink` in `src/shared/lib/telemetry.ts`.
- The key for local storage is a build setting. The access token is not in that storage; it is in the Keychain or Keystore.
- The booking steps use the mock client. No real seats are held and no money moves.
- The ticket shows its entry code as digits. A QR code and a brighter screen for the scanner each need a native package.
- The seat map is a grid that scrolls. A venue with thousands of seats needs a drawn map with zoom.
- The app has no guest checkout: each screen after the sign-in needs a TMDB account.
- `/3/movie/{id}/account_states` gives the switches and the rating in one request. This request was not run against TMDB from the development machine. If it fails, the switches read the lists page by page, and the stars do not show.
