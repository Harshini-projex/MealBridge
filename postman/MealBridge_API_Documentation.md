# MealBridge REST API

Base URL for the supplied local project configuration: `http://localhost:5001` (change to `http://localhost:5000` if using the unchanged `.env.example`). API responses are JSON. Protected routes use `Authorization: Bearer <JWT>`. Registration/login are public. Public registration roles are `donor` and `ngo`; only a seeded/admin-created administrator may use admin routes. Paginated results include `items`, `total`, `page` and `limit` where applicable.

## Authentication

| Method | Path | Access | Purpose / body |
|---|---|---|---|
| GET | `/api/health` | Public | API reachability and database startup status |
| POST | `/api/auth/register` | Public | `{name,organizationName,email,password,role,phone,address,...}`; NGO accepts `registrationNumber,serviceArea,collectionCapacity,preferredCategories` (string array), optional `verificationDocumentUrl`, and `latitude,longitude` for nearby matching |
| POST | `/api/auth/login` | Public | `{email,password}`; returns `{token,user}` |
| POST | `/api/auth/logout` | Any signed-in user | Stateless logout; client discards token |
| GET | `/api/auth/me` | Any signed-in user | Current account |

## Users

| Method | Path | Access | Purpose / body |
|---|---|---|---|
| GET | `/api/users/profile` | Any signed-in user | Own profile |
| PUT | `/api/users/profile` | Any signed-in user | Update name, organization, phone, address, service area, capacity, category preferences or coordinates |
| GET | `/api/admin/users?role=&search=` | Admin | Search platform accounts |
| PATCH | `/api/admin/users/:id/status` | Admin | `{active:boolean}` |

## Donations

| Method | Path | Access | Purpose / useful parameters |
|---|---|---|---|
| POST | `/api/donations` | Donor | Create donation. JSON or multipart; fields title, category, quantity, unit, preparationDate, deadline, pickupAddress; optional `image`, coordinates, foodType, instructions |
| GET | `/api/donations` | Signed in | Available unexpired listings; `search,category,foodType,minQuantity,maxQuantity,deadlineBefore,sort,page,limit,maxDistance`; distance sorting/filtering requires saved user coordinates |
| GET | `/api/donations/my-donations` | Donor | Own records; `search,status,category,page,limit` |
| GET | `/api/donations/recommended` | Verified NGO | Weighted matches with score/reasons; supports the same category, food type, quantity, deadline, search, sort, distance, page and limit filters |
| GET | `/api/donations/:id` | Signed in | One donation and donor contact details |
| PUT | `/api/donations/:id` | Owning donor | Update permitted donation fields |
| DELETE | `/api/donations/:id` | Owning donor | Cancel a non-completed listing |

The request body for creation uses category values such as `Cooked Meals`, `Bakery`, `Fruits`, `Vegetables`, `Packaged Food`, `Dairy`, `Other`; units are `meals`, `kilograms`, `boxes`, `packets`. Image limit is 5 MB and MIME types are JPEG, PNG and WebP.

## Donation requests and pickups

| Method | Path | Access | Purpose / body |
|---|---|---|---|
| POST | `/api/requests` | Verified NGO | `{donationId,requestedQuantity,beneficiaries,pickupDate,pickupTime,message}` |
| GET | `/api/requests/my-requests` | NGO | Own requests; optional `status,page,limit` |
| GET | `/api/requests/incoming` | Donor | Requests for own donation records |
| PATCH | `/api/requests/:id/approve` | Owning donor | Approve and reserve available quantity; creates pickup |
| PATCH | `/api/requests/:id/reject` | Owning donor | Reject pending request |
| PATCH | `/api/requests/:id/cancel` | Requesting NGO | Cancel pending request |
| GET | `/api/pickups/my-pickups` | Signed in donor/NGO | Own pickup records and counterpart details |
| PATCH | `/api/pickups/:id/schedule` | Owning donor | `{scheduledDate,scheduledTime}` |
| PATCH | `/api/pickups/:id/confirm-collection` | Owning NGO | `{collectedQuantity}`; completes request and records collection |

## Notifications and analytics

| Method | Path | Access | Purpose |
|---|---|---|---|
| GET | `/api/notifications` | Signed in | Recent notifications and unread count |
| PATCH | `/api/notifications/:id/read` | Notification owner | Mark one read |
| PATCH | `/api/notifications/read-all` | Signed in | Mark own notifications read |
| GET | `/api/analytics/donor` | Donor | Donor saved-record counts and status breakdown |
| GET | `/api/analytics/ngo` | NGO | Request, pickup, food-collection and meal estimate |
| GET | `/api/analytics/admin` | Admin | Platform account/donation/redistribution totals |

## Administrator and reports

| Method | Path | Access | Purpose / body |
|---|---|---|---|
| GET | `/api/admin/ngos/pending` | Admin | Pending NGO queue |
| PATCH | `/api/admin/ngos/:id/verify` | Admin | Verify NGO and notify account |
| PATCH | `/api/admin/ngos/:id/reject` | Admin | `{reason}`; reject and notify account |
| GET | `/api/admin/donations?status=` | Admin | Platform donation records |
| GET | `/api/admin/requests` | Admin | Platform request records |
| GET | `/api/admin/reports` | Admin | All reports, with sender organization and email |
| GET | `/api/admin/pickups?status=` | Admin | All pickups, optionally filtered by status |

| POST | `/api/reports` | Donor or NGO | `{type:'feedback'|'complaint',subject,description}`; subject max 120 chars, description max 3000 |
| GET | `/api/reports` | Signed in | Own reports; admin sees all. Sender cannot read another user's reports |
| GET | `/api/reports/export` | Signed in | Authenticated role-scoped Excel-compatible SpreadsheetML export with partner names/contacts, pickup locations, donation/request/collection quantities and statuses. Donor: own donations and requests; NGO: own requests; admin: all records. |
| PATCH | `/api/reports/:id/status` | Admin | `{status:'open'|'reviewing'|'resolved',adminNote?}`; admin note max 1000 chars |

Reports and complaints are stored in MongoDB with sender, type, subject, description, status, administrator response and timestamps. Donors and NGOs can submit and review their own messages from **Feedback & Complaints**. Administrators can review all messages and save a status and response in **Reports / Complaints**.

Common status codes: 200 success, 201 created, 400 validation failure, 401 missing/invalid token, 403 role or verification restriction, 404 missing record, 409 duplicate/conflicting state or quantity, 503 unconfigured Cloudinary image upload, 500 unexpected server error. Error body shape is `{error:string}`. Success payloads use resource names such as `{user}`, `{donation}`, `{request}`, `{pickup}` or `{items}`.

Matching rules and analytics assumptions are documented in `../docs/MealBridge_Technical_Documentation.md`.


### Bengaluru demo locations
The development seed uses illustrative donor and NGO profiles in Bengaluru, Karnataka, with sample meal donations. NGO discovery uses the saved NGO coordinates and otherwise centers the map on Bengaluru. Distance labels and filters use approximate straight-line kilometers, not driving routes or travel-time estimates. Use coordinates on donor profiles/listings for meaningful distance results. The sample organizations are local demo records, not a directory of verified real-world NGOs.


### India-focused visual and demo data
The landing image is served locally from `frontend/public/images/indian-food-donation.png`; the Eat Right India website/footer marks and the overlay caption have been cropped/removed. Demo organizations, test fixtures, phone examples and sample meal cards use Bengaluru/Karnataka locations and Indian-style names. NGO discovery sorts nearest first and shows four cards per page in a two-column layout; distances are approximate straight-line estimates from the saved NGO location. The warm ivory, saffron, leaf-green and teal palette is shared across the public site and workspaces.
