# MealBridge implementation report

## Implemented

- React/Vite public site with registration/login and role-specific donor, NGO and administrator workspaces.
- Express API with MongoDB/Mongoose models for users, donations, requests, pickups, notifications, activity logs and reports.
- Password hashing, expiring JWTs, role and ownership checks, registration restrictions, request rate limiting, Helmet, CORS allowlisting, input checks and centralized errors.
- Donor donation creation and cancellation, optional Cloudinary photo upload, Leaflet pickup-location selection, server-side discovery/filtering, distance matching, weighted recommendations and list/map views.
- NGO request submission, donor approval/rejection, atomic available-quantity reservation, pickup scheduling/confirmation, notifications and analytics.
- Admin verification, user status, donation/request/report listings and platform analytics.
- Idempotent development seed script with admin, two donors, two verified NGOs, donation/request/pickup/notification examples.
- Importable Postman v2.1 collection/environment and separate API, testing, installation, technical and user guides.

## Pages and API areas

Public landing/about/how-it-works/impact and account forms; donor Overview, Create donation, My donations, Incoming requests, Pickup tracking, Impact reports, Notifications and Profile; NGO Overview, Discover donations, Recommended, My requests, Pickup schedule, Collection history, Impact reports, Notifications and Profile; admin Overview, User management, NGO verification, Donations, Requests and Reports.

API areas: authentication, profile, donations, requests, pickups, notifications, analytics, admin verification/management and reports. Endpoint details are in `postman/MealBridge_API_Documentation.md`.

## Verification performed

- Backend connected to the configured local MongoDB instance and the Vite frontend was exercised against the live API.
- Database-backed acceptance script passed 46 checks across donor, NGO and administrator accounts: registration, pending NGO authorization, admin verification, search/filter/nearby listings, recommended matches, requests, duplicate prevention, approval, pickup scheduling and confirmation, ownership restrictions, quantity conflict protection, notifications, analytics, fresh login and persistence.
- Browser acceptance covered donor donation creation and filtering, NGO discovery and filtering, detail view and request, donor approval and pickup tracking, NGO collection confirmation, notification display, donor impact totals, reload and persisted collection history.
- Frontend production build completed successfully with Vite; backend smoke/model test suite passed (6 tests, 0 failures); backend and frontend dependency audits reported no known vulnerabilities.
- Postman collection and environment parse as JSON. The collection contains 9 folders and 41 requests covering all 40 unique Express routes; donor and NGO registration have separate examples for the same endpoint. The exported environment has a valid UUID and 18 variables; public routes disable inherited bearer auth. Collection scripts save login tokens and workflow IDs, generate unique registration emails, and refresh timestamps.
- Mongoose find-and-update options were changed to the current `returnDocument: 'after'` form. The seed process no longer prints the configured admin password.

## Not verified / unresolved

- Cloudinary was not configured; image upload intentionally returns a clear 503 until credentials are provided. Image upload was excluded from the acceptance workflow.
- Responsive viewport breakpoints and a live Postman desktop run were not exercised. Collection/environment JSON were regenerated and parsed, and endpoint coverage was compared with Express routes.
- Email password reset, uploaded NGO verification documents, address geocoding, background donation-expiry processing and complaint-management UI are not implemented.
- Donors can cancel eligible listings in the dashboard. Editing is available through the API/Postman but does not yet have a donor dashboard edit form. Donor pickup scheduling is available in Pickup tracking.

## Environment required

Set `MONGODB_URI`, `JWT_SECRET`, `JWT_EXPIRES_IN`, `PORT`, `CLIENT_URL`, and (for uploads) `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` in `backend/.env`. Configure `ADMIN_EMAIL` and `ADMIN_PASSWORD` before running the seed script if changing the development admin account. `frontend/.env` may set `VITE_API_URL`. Never commit `.env` files.

## Commands

```bash
npm install
npm install --prefix backend
npm install --prefix frontend
npm run seed --prefix backend
npm run dev
```

The combined command serves the frontend at `http://localhost:5173` and API at the configured `PORT` (`5001` in the existing Desktop setup; `.env.example` defaults to `5000`). Check `http://localhost:<PORT>/api/health` and confirm `database=connected`. Build the frontend with `npm run build --prefix frontend`. Run the database-backed lifecycle checks with `npm run acceptance --prefix backend` while MongoDB and the API environment are configured.

## Figma-inspired authentication and location updates

- Added dedicated /login and /register pages with role-specific registration fields and separate auth navigation. Landing-page donor/NGO calls to action preselect the right registration role.
- NGO signup saves optional verification document URL, preferred food category and Leaflet-selected/geolocated coordinates into MongoDB. Public user records expose these fields to the authenticated application.
- Recommendation endpoint now accepts search, category, food type, quantity, deadline, radius, sort and paging filters. It returns computed distances and supports nearest-first results. Leaflet maps continue using OpenStreetMap tiles and show actual stored donation coordinates.
- Verification on the actual OneDrive project: frontend production build passed; all six backend unit/smoke tests passed; MongoDB-backed API acceptance passed, covering signup, role verification, location/preference persistence, nearby filtering, requests, pickup scheduling/confirmation, notifications, analytics and fresh-login persistence. Browser sign-in succeeded for donor, verified NGO and admin. API health reported `database=connected`; the current app runs on ports 5173 and 5001.

## NGO dashboard blank-page fix

- Added the shared `useLoad` hook used by role dashboards and data pages; its absence caused the blank screen after login. NGO recommendations render verified matching cards, loading/error/empty states, and an awaiting-verification message.
- Re-verified in the running browser: donor, verified NGO and admin dashboards render; NGO dashboard data remains after browser refresh; admin pickup monitoring and donor-filtered user management load live records. The donor overview, NGO recommendations, and admin table all displayed MongoDB-backed data.
