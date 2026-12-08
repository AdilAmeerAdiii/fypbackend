# Pathivox AI – backend

Node.js (Express 5) API for the Pathivox AI app (`../my_app`). It saves the
accounts made on the sign-up page in MongoDB and checks them at login.

This is a test setup: there is **no email verification** for now. A new
account can be used straight away. Each email and each phone number can
belong to only one account.

## Run it

1. `.env` in this folder holds the settings (see `.env.example`):
   `MONGODB_URI` (your Atlas connection string, with the password),
   `MONGODB_DB` (default `pathivox`) and `JWT_SECRET`.
2. In MongoDB Atlas, **Network Access** must allow your computer's IP
   address.
3. From this folder (Node 20 or newer):

   ```
   npm install
   npm start          # or: npm run dev  (restarts when a file changes)
   ```

   It prints `Pathivox API listening on http://localhost:4000` and then
   `Connected to database "pathivox". Ready.` If the database can't be
   reached it says why and keeps trying every 15 seconds; sign-up and
   login answer "can't reach its database" until then.

4. Run the app. Chrome and the Android emulator find the server by
   themselves. For a real phone, use your computer's address on the Wi-Fi:
   `flutter run --dart-define=API_BASE_URL=http://192.168.x.x:4000`

Stop it with Ctrl+C.

## Deploy on Netlify

`netlify.toml` runs the API as a Netlify Function
(`netlify/functions/api.js`): every `/api/*` address goes to it, and
`/api/health` shows whether it is up and connected to the database.

1. In the Netlify site's **Environment variables**, set `MONGODB_URI`,
   `MONGODB_DB` (`pathivox`), `JWT_SECRET` and `NODE_ENV` (`production`).
   Netlify does not read `.env`.
2. In Atlas, **Network Access** must allow `0.0.0.0/0`: Netlify's servers
   have no fixed IP address.
3. In Netlify, **Visitor access** must be off (no password or team login),
   or the app gets a login page instead of the API.
4. Push to GitHub; Netlify deploys by itself. Then run the app with
   `flutter run --dart-define=API_BASE_URL=https://<your-site>.netlify.app`

## What is saved

Collection `users`, one document per account:

| Field | |
| --- | --- |
| `name` | as typed |
| `email` | in lower case (unique) |
| `phone` | digits only, with a leading `+` if one was typed (unique), so `+91 98765-43210` and `+919876543210` are the same number |
| `passwordHash` | bcrypt hash; the password itself is never stored |
| `acceptedPrivacyPolicyAt` | when the privacy terms were agreed to |
| `createdAt`, `updatedAt` | |

## API

All bodies are JSON. Errors are `{ "error": { "code", "message", ... } }`;
`message` can be shown to the user as it is.

| Method | Path | Body | Result |
| --- | --- | --- | --- |
| POST | `/api/auth/register` | `name, email, phone, password, acceptedPrivacyPolicy: true` | 201 `{ token, user }` |
| POST | `/api/auth/login` | `email, password` | 200 `{ token, user }` |
| GET | `/api/auth/me` | — (`Authorization: Bearer <token>`) | 200 `{ user }` |
| GET | `/api/health` | — | 200 `{ status, database }` |

`user` is `{ id, name, email, phone, createdAt }`. A token lasts 30 days.

Errors: 400 `VALIDATION_ERROR` (with `field`), 409 `EMAIL_TAKEN` /
`PHONE_TAKEN` (with `field`), 401 `INVALID_CREDENTIALS` (wrong email or
password, same answer for both), 401 `NOT_SIGNED_IN` / `INVALID_TOKEN` /
`TOKEN_EXPIRED`, 503 `DATABASE_UNAVAILABLE`.

## Tests

```
npm test
```

They test the API and the Netlify function on a throwaway in-memory
MongoDB, never the Atlas database in `.env`. (They use Node's own test
runner: under Jest the current MongoDB driver cannot connect.)

## Later

Email verification is left out on purpose for now; the email settings in
`.env` (Brevo, Gmail) and `firebase-service-account.json` are kept unused
for when it comes back. Before a public launch also add rate limiting on
login, and serve the API over https.
