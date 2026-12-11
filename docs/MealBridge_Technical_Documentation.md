# MealBridge technical notes

## Architecture

The Vite React SPA calls the Express REST API using Axios. The API verifies bearer JWTs, checks account roles and reads/writes Mongoose documents in MongoDB. Password hashes use bcryptjs. MongoDB stores users, donations, requests, pickups, notifications, activity logs and reports.

## Donation matching

Recommendations are computed at request time from available, unexpired donations. Score weights are distance 30, category preference 20, collection-capacity fit 20, deadline urgency 20 and service-area string match 10. Distance decays linearly to zero at 100 km. Deadline urgency increases during the 72 hours before expiry. When NGO coordinates are absent, the rule assigns 8 distance points and labels no distance as available. This is a ranking heuristic, not a guarantee of transport feasibility.

## State and quantity handling

Donation states: available, requested, approved, pickup_scheduled, collected, completed, expired, cancelled. Requests transition from pending to approved, rejected, cancelled or completed. Approval first atomically claims a pending request, then uses a conditional MongoDB quantity decrement that succeeds only if sufficient quantity remains. A race or insufficient quantity returns HTTP 409. Data updates span multiple documents but are not wrapped in a MongoDB multi-document transaction; recoverable failure handling is limited to restoring the request status if quantity reservation fails.

## Security and configuration

Public role registration accepts donor or NGO only. Admin accounts are created by the seed script. JWT secrets and database credentials are environment-only. Auth routes are rate limited; Helmet, CORS allowlisting, request size limits, password hashing, ownership queries and role middleware are enabled. For internet deployment, add HTTPS, stricter rate limits, an email verification/reset flow, auditing/retention policy, deeper schema validation and security review.

## Analytics assumptions

Donor totals use quantities on the donor's saved donations. NGO collected totals use completed request quantity. Meal estimates count quantity where the unit is meals; other units count the request's beneficiary count. Reports show current saved records rather than fabricated projections.

## Data models

`User`, `Donation`, `DonationRequest`, `Pickup`, `Notification`, `ActivityLog` and `Report` are defined in `backend/models/index.js`; indexes cover email, statuses, deadlines, user references, and GeoJSON locations.
