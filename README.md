# Morrow Salon booking

A single-salon appointment booking app with a customer booking flow and a password-protected bookings view. Bookings are stored in a local SQLite database.

## Requirements

- Node.js 22.13 or newer
- npm

## Configure

Copy `.env.example` to `.env` and set a strong `ADMIN_PASSWORD`. Set `SALON_TIME_ZONE` to the salon's IANA time zone (for example, `America/Chicago`) before accepting bookings. `DATABASE_PATH` defaults to `.data/bookings.sqlite`.

The initial menu, pricing, and hours are samples. Edit `server/config.js` to set the actual salon name, services, and opening hours. Appointment times are salon-local. Confirmation is shown on screen; email and SMS are not configured.

## Develop

```sh
npm ci
npm run dev
```

Open the Vite URL shown in the terminal. The API runs on port 3001.

## Check and build

```sh
npm test
npm run build
```

## Start the production build

```sh
npm run build
npm start
```

The server uses `PORT` when provided and defaults to port 3000. Keep the SQLite file on durable storage and back it up when deploying; this app is designed for a single server instance.
