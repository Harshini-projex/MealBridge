# MealBridge installation guide

## Software

Install Node.js 20+ with npm. Use MongoDB locally or create a MongoDB Atlas free-tier cluster. Cloudinary is optional unless image uploading is needed.

## MongoDB setup

Create a database user with read/write access to a dedicated database, allow your development IP in Atlas Network Access, then copy the driver connection URI. Replace the password placeholder and include a database name, for example `mongodb+srv://USER:PASSWORD@cluster.example.mongodb.net/mealbridge`.

## Environment

Copy `backend/.env.example` to `backend/.env` and configure:

```env
PORT=5000
MONGODB_URI=your MongoDB URI
JWT_SECRET=use a unique random string of at least 32 characters
JWT_EXPIRES_IN=1d
CLOUDINARY_CLOUD_NAME=
CLOUDINARY_API_KEY=
CLOUDINARY_API_SECRET=
CLIENT_URL=http://localhost:5173
ADMIN_EMAIL=admin@mealbridge.local
ADMIN_PASSWORD=ChangeMe123!
```

Do not commit `.env`. Add all three Cloudinary values to enable food image uploads. The frontend's optional `VITE_API_URL` defaults to `http://localhost:5000/api`. If using another API port, create `frontend/.env.local` with `VITE_API_URL=http://localhost:<PORT>/api`; also set `CLIENT_URL` in backend `.env` to the exact frontend origin.

## Install and run

In the MealBridge root:

```bash
npm install
npm install --prefix backend
npm install --prefix frontend
npm run seed --prefix backend
npm run dev
```

Open the URL printed by the root launcher (defaults: frontend `http://localhost:5173`; API `http://localhost:5000`). Check `GET http://localhost:<PORT>/api/health` before logging in. Use only the root `npm run dev` launcher for the normal workflow. It reuses a healthy MealBridge service already occupying a configured port, starts only missing services, and detects port conflicts before launch; the frontend will not silently fall back to 5174. The backend watcher observes only app source folders, not `node_modules`.

For the existing Desktop setup, the configured API is `http://localhost:5001` and the frontend is `http://localhost:5173`. The sample `.env.example` instead uses API port 5000; use the API address printed by the terminal and make sure `frontend/.env.local` points to that same port. The login screen authenticates against MongoDB accounts; after a fresh database setup, run `npm run seed --prefix backend` once and use one of the development credentials in the README. The signed-in role and its dashboard are selected from the account, so use an admin account to reach administration tools.

To build the web application, run `npm run build --prefix frontend`. Start the API with `npm start --prefix backend`.

Run the backend smoke/model checks with `npm test --prefix backend`. For database-backed acceptance, ensure `backend/.env` points to a disposable development/test MongoDB database. Start MongoDB, start the API with `npm run dev --prefix backend` in one terminal, then run `npm run acceptance --prefix backend` in a second terminal. The script creates uniquely named donor, NGO and admin-workflow records in that database; it does not delete those records afterward.

## Demo accounts

The idempotent `npm run seed --prefix backend` command creates development accounts. Defaults are listed in the root README. Change admin email/password via `.env` before the first seed in a non-demo environment. Do not use demo passwords outside local development.

## Troubleshooting

- **Missing configuration:** copy `.env.example` to `.env` and set `MONGODB_URI` and `JWT_SECRET`.
- **MongoDB connection refused:** check URI, database access credentials, Atlas IP allowlist and network connection.
- **Port already in use / login says backend unavailable:** run `npm run dev` at the project root. The launcher will reuse an existing healthy MealBridge API/frontend rather than starting duplicates. If a port belongs to another app or a stale, unhealthy process, startup stops with the port and a PowerShell inspection command; stop only the identified stale MealBridge process, then run the root command again.
- **CORS error:** set `CLIENT_URL` to the exact frontend origin and restart the API.
- **Upload unavailable:** set all Cloudinary variables; an unconfigured upload returns HTTP 503.
- **NGO cannot request:** verify the account in the admin workspace or seed a verified demo NGO.
- **Map has no pins:** donor and donation longitude/latitude must be saved; the map deliberately leaves records without coordinates unplotted.


### Bengaluru demo locations
The development seed uses illustrative donor and NGO profiles in Bengaluru, Karnataka, with sample meal donations. NGO discovery uses the saved NGO coordinates and otherwise centers the map on Bengaluru. Distance labels and filters use approximate straight-line kilometers, not driving routes or travel-time estimates. Use coordinates on donor profiles/listings for meaningful distance results. The sample organizations are local demo records, not a directory of verified real-world NGOs.


### India-focused visual and demo data
The landing image is served locally from `frontend/public/images/indian-food-donation.png`; the Eat Right India website/footer marks and the overlay caption have been cropped/removed. Demo organizations, test fixtures, phone examples and sample meal cards use Bengaluru/Karnataka locations and Indian-style names. NGO discovery sorts nearest first and shows four cards per page in a two-column layout; distances are approximate straight-line estimates from the saved NGO location. The warm ivory, saffron, leaf-green and teal palette is shared across the public site and workspaces.
