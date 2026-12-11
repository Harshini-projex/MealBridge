# MealBridge

**Bridging surplus food to those in need.** MealBridge connects food donors with verified community organizations so surplus can move to nearby people who need it.

## Project overview

Restaurants, bakeries and other food businesses often have safe surplus food while local organizations need reliable ways to source meals. MealBridge provides a shared workflow for publishing a donation, requesting it, approving a collection and confirming pickup.

## Features

- Public landing page, separate `/login` and `/register` routes, donor and NGO registration, and role-based workspaces.
- MongoDB persistence through Mongoose, bcrypt password hashing, expiring JWT authentication, account authorization, rate limiting and security headers.
- Donation creation, editing and cancellation; server-side search and filtering; nearby listing queries when location coordinates are present.
- NGO verification, requests, donor approval/rejection, atomic quantity reservation and pickup confirmation.
- MongoDB notifications, activity records, user and report administration, and live analytics endpoints.
- Weighted NGO recommendations with distance, service area, preferences and capacity; Leaflet/OpenStreetMap selection and live donation maps.
- Cloudinary uploads when configured. Uploads fail with a clear 503 message until credentials are supplied.
- Importable Postman collection and environment, plus user, API, installation and testing guides.

## Stack and layout

React, Vite, Tailwind CSS, React Router, Axios, Lucide, Recharts, React Leaflet, Node.js, Express, Mongoose, MongoDB, JWT, bcryptjs and Cloudinary.

```text
MealBridge/
  backend/        Express API, Mongoose models, middleware and seed script
  frontend/       React application
  postman/        Importable API collection/environment and guides
  docs/           User, installation and technical guides
```

## Requirements

- Node.js 20 or later and npm.
- MongoDB local or MongoDB Atlas database.
- Cloudinary account only if food image uploads are needed.

## Start locally

1. Copy `backend/.env.example` to `backend/.env` and set `MONGODB_URI` plus a unique `JWT_SECRET`.
2. From this folder run `npm install`, `npm install --prefix backend` and `npm install --prefix frontend`.
3. Optional: set Cloudinary credentials in `backend/.env` to enable image upload.
4. Run `npm run seed --prefix backend` for development demonstration data.
5. Run `npm run dev` from the project root. The launcher checks ports first, reuses healthy MealBridge services if already running, and prevents duplicate starts. With the supplied local `.env`, the API is at `http://localhost:5001`; a fresh `.env.example` uses port 5000. Vite uses `http://localhost:5173` in strict-port mode and will not silently move to 5174. The backend watcher is scoped to app source folders and ignores `node_modules` changes.
6. Open the exact Vite URL. Check `http://localhost:<PORT>/api/health` before signing in.

Build frontend: `npm run build --prefix frontend`. Backend production start: `npm start --prefix backend`.

Run backend unit/smoke tests: `npm test` (or `npm test --prefix backend`). For database-backed lifecycle acceptance, configure a development MongoDB in `backend/.env`, start the API with `npm run dev --prefix backend`, then run `npm run acceptance --prefix backend` in a second terminal. It creates persistent test accounts and records; use a disposable database if you do not want to retain them.

## Development demo accounts

The seed script is development-only and idempotent. Defaults can be changed with `ADMIN_EMAIL` and `ADMIN_PASSWORD` before seeding.

| Role | Email | Password |
|---|---|---|
| Administrator | `admin@mealbridge.local` | `ChangeMe123!` |
| Donor | `donor@mealbridge.local` | `MealBridgeDemo123!` |
| Donor | `bakery@mealbridge.local` | `MealBridgeDemo123!` |
| Verified NGO | `ngo@mealbridge.local` | `MealBridgeDemo123!` |
| Verified NGO | `ngo2@mealbridge.local` | `MealBridgeDemo123!` |

These credentials are for local development only. Replace admin credentials and JWT secret before deployment. The seed adds demo organizations, donations, a pending request, a completed pickup and notification records. The application does not seed production automatically.

## API testing

Import `postman/MealBridge_Postman_Collection.json` and `postman/MealBridge_Postman_Environment.json`. The Postman environment must use the API port from `backend/.env` (5001 in the provided local setup, 5000 in `.env.example`). Login saves bearer tokens and workflow IDs. See [API testing guide](postman/MealBridge_API_Testing_Guide.md) for the recommended role-by-role sequence.

## Database and security

All operational records persist in MongoDB. The frontend keeps the JWT in `sessionStorage` for the current browser session; it is not used as a data store. For production, use HTTPS, a strong secret, a restricted MongoDB user/network policy, and a specific `CLIENT_URL`.

## Workspace experience

The signed-in workspace follows the Figma dashboard direction with a role-based navigation drawer, account identity header, notification count, responsive metric cards, activity and chart panels, donor request review, and NGO recommendations. The pages use authenticated API data; role access is determined by the logged-in account. NGO distance matching and donation maps use saved coordinates and Leaflet/OpenStreetMap.

## Screenshots

Screenshots can be added here after capturing the running app.

## Future enhancements

Email-based account recovery, richer address geocoding, automated expiry workers, complete moderation/audit tooling, browser-driven accessibility review and automated integration coverage.

## Current verification limits

Cloudinary credentials are optional and were not configured during acceptance, so remote image upload was not tested. Responsive breakpoints and a live Postman desktop run were not exercised. The Postman package covers all Express API routes and includes an ordered workflow in its testing guide. See the [final implementation report](docs/MealBridge_Final_Implementation_Report.md) for acceptance coverage and known limits.


### Bengaluru location and pickup distance
The development demo organizations and sample meal donations are located in Bengaluru, Karnataka. NGO discovery opens around the NGO profile location (Bengaluru is the fallback) and shows approximate straight-line distance estimates. Use the distance filter and the Easy pickup / Nearby pickup / Longer trip cues to judge collection feasibility; road distance and travel time are not calculated. Add latitude and longitude to donor listings for accurate map pins.

If the frontend shows an old organization name or map location after demo data changes, refresh the page; authenticated profiles are refreshed from `/api/auth/me` on page load. If startup reports `EADDRINUSE` on ports 5001 or 5173, stop the previous MealBridge terminal first, then start `npm run dev` once from the project root. Do not launch another backend in a second terminal while the combined dev command is already running.


### India-focused visual and demo data
The landing image is served locally from `frontend/public/images/indian-food-donation.png`; the Eat Right India website/footer marks and the overlay caption have been cropped/removed. Demo organizations, test fixtures, phone examples and sample meal cards use Bengaluru/Karnataka locations and Indian-style names. NGO discovery sorts nearest first and shows four cards per page in a two-column layout; distances are approximate straight-line estimates from the saved NGO location. The warm ivory, saffron, leaf-green and teal palette is shared across the public site and workspaces.
