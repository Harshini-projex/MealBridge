# MealBridge API testing guide

## Import and start

Install Postman. Import `MealBridge_Postman_Collection.json` and `MealBridge_Postman_Environment.json`, then select **MealBridge Local**. Start MongoDB and the API with `npm run dev --prefix backend`. The imported `baseUrl` is `http://localhost:5001`, matching this project's existing backend configuration. For a fresh install using `.env.example` with `PORT=5000`, change it to `http://localhost:5000`. The collection-level pre-request script refreshes the preparation, deadline and pickup timestamps before each request. Run **Health check** first; its public route uses no authentication.

## Authentication

The collection uses bearer token variable `token`. Successful login scripts save the JWT into `token` and the corresponding `donorToken`, `ngoToken` or `adminToken`. To switch role, update `loginEmail` and `loginPassword`, run Login, then run that role's requests. Enter credentials in Postman locally; exported environment values are blank by design. Public registration, login and health requests explicitly disable inherited bearer auth. Collection IDs are saved when responses contain the corresponding record.

## Recommended real workflow

1. Run **Register donor** and **Register NGO**; NGO example includes a preferred category, document URL and map coordinates for distance recommendations. The collection generates unique emails on every run. Both example registrations use `DemoPassword123`. Keep the generated donor and NGO emails from the Postman environment for their later logins.
2. Set `loginEmail` and `loginPassword` to an administrator account and run **Login**. Run **Pending NGOs**, then **Verify NGO**. The request test script captures the first pending NGO `_id` as `userId`; otherwise copy its `_id` into that variable.
3. Set the donor credentials and run **Login**. Run **Create donation (JSON)**; its response saves `donationId`. Then run **My donations** and **Donor analytics** to verify it was stored.
4. Set the verified NGO credentials and run **Login**. Run **Discover donations** with desired `search`, `category`, `foodType`, `sort`, and paging query values. Run **Recommended matches**, **Donation details**, and **Create request**. Its response saves `requestId`.
5. Log in as the donor. Run **Donor incoming requests**, then **Approve request**. The response saves `requestId`; run **My pickups** to capture `pickupId`.
6. As donor, run **Schedule pickup** (optional if the generated pickup time is already suitable). Switch to the NGO and run **Confirm collection** with `collectedQuantity` no greater than the approved quantity.
7. As a verified NGO, run **Recommended matches** to check nearest-first results within 50 km; use `category`, `foodType`, `search`, `minQuantity`, `maxQuantity`, `deadlineBefore`, `sort`, `page` and `limit` query parameters to refine matches. Re-login as donor and NGO and run **My donations**, **My requests**, **My pickups**, **List notifications**, **Donor analytics**, and **NGO analytics**. Completed status and collection quantity should remain after a fresh login. Finally switch to admin and inspect **Admin analytics**, **All donations**, **All requests**, **All pickups**, and **Admin reports list**.

## Feedback and complaint sequence

1. Sign in as the donor and run **Create feedback**, then **My reports**. The response includes the saved MongoDB report and the request test stores its `reportId`.
2. Change `loginEmail` / `loginPassword` to the verified NGO account and run **Login**, then **Create complaint** and **My reports**. Donor and NGO tokens are saved separately in `donorToken` and `ngoToken`; the active `token` is refreshed on each login.
3. Sign in as the administrator and run **Admin reports list**. In the workspace, open **Reports / Complaints** to review senders and message details, change the status and enter an optional response. To exercise the API directly, use **Update report status** with a report ID and status `open`, `reviewing` or `resolved`.
4. Sign back in as the sender and run **My reports** to confirm the administrator response and status are persisted.

## Authorization checks

Run an NGO-only route with a donor token, or an admin route with a non-admin token. The expected response is HTTP 403. Remove the token and try a protected route for HTTP 401. Invalid fields normally return HTTP 400; missing records return HTTP 404; duplicate, stale or conflicting operations return HTTP 409.

## Notes

The donation image endpoint accepts multipart form data through the app; the collection's JSON creation request omits an image to keep the workflow independent of Cloudinary. Image upload requires Cloudinary configuration. A successful logout is stateless; discard the local token. Running individual requests out of order may require setting `donationId`, `requestId`, `pickupId`, `userId`, or other IDs from a previous response. `POST /api/donations` is JSON in this collection; the same route accepts multipart form data when uploading an image.


### Bengaluru location and pickup distance
The development demo organizations and sample meal donations are located in Bengaluru, Karnataka. NGO discovery opens around the NGO profile location (Bengaluru is the fallback) and shows approximate straight-line distance estimates. Use the distance filter and the Easy pickup / Nearby pickup / Longer trip cues to judge collection feasibility; road distance and travel time are not calculated. Add latitude and longitude to donor listings for accurate map pins.


### India-focused visual and demo data
The landing image is served locally from `frontend/public/images/indian-food-donation.png`; the Eat Right India website/footer marks and the overlay caption have been cropped/removed. Demo organizations, test fixtures, phone examples and sample meal cards use Bengaluru/Karnataka locations and Indian-style names. NGO discovery sorts nearest first and shows four cards per page in a two-column layout; distances are approximate straight-line estimates from the saved NGO location. The warm ivory, saffron, leaf-green and teal palette is shared across the public site and workspaces.


## Excel impact report export

1. Sign in with a donor, verified NGO, or admin token in `{{token}}`.
2. Run **Export role-scoped Excel impact report** in the Reports folder. Expect HTTP 200 and `{role,generatedAt,items}`.
3. The endpoint only returns records the signed-in role may see. Donor rows include their donation and recipient NGO details; NGO rows include requested donations and donor contact/location; admin rows include platform donation/request/pickup records.
4. In the website, open **Reports & Analytics** / **Impact Reports** and select **Export Excel** to download the same report as an Excel-compatible `.xls` workbook.
