# MealBridge user guide

## What MealBridge does

MealBridge connects food donors with verified nonprofit and community organizations. A donor publishes available food. An NGO requests an amount it can collect. The donor decides, the pickup is coordinated, and the NGO confirms collection. Status and alerts are stored in the shared database.

## Start and create an account

1. Start MongoDB and the MealBridge API, then start the frontend as described in the [installation guide](MealBridge_Installation_Guide.md). Open the frontend URL shown in the terminal (default `http://localhost:5173`).
2. The landing page explains the workflow. Choose **Log in** or **Join the bridge** in the navigation, or select a role-specific call to action. These open separate `/login` and `/register` pages.
3. On `/register`, choose donor or NGO and enter the required contact and organization details. Donors select an organization type. NGOs also enter registration number, service area and collection capacity, may add a verification document URL and preferred category, and can set coordinates using the Leaflet map or **Use my location**. Coordinates enable distance based matches.
4. Choose **Create your account**. A donor can sign in right away. An NGO starts as **Pending verification** and needs an administrator to verify it before making requests.
5. Open `/login` and enter the same email/password. A successful login opens the appropriate donor, NGO or administrator workspace. Use the left-side menu toggle to slide the fixed sidebar open or closed; the sidebar stays in place while the main page scrolls. Choose **Sign out** in the sidebar to end the session and return to the public landing page. This works for donor, NGO and administrator accounts.

## Donor workflow

1. On **Overview**, view totals calculated by the API from your saved donations and requests. Choose **Share food** or **Create donation**.
2. In **Share good food**, enter a title, category, description, quantity and unit. Enter preparation time and a future collection deadline, food type and pickup address. Add optional coordinates and instructions.
3. Select an optional image. The preview appears before submission. JPEG, PNG and WebP files up to 5 MB are accepted; Cloudinary environment values are required for upload.
4. Select **Share this food**. On success the donation is saved in MongoDB and appears in **My donations** and eligible NGO discovery results. Errors from the API appear on the page.
5. In **My donations**, search by title and filter by status. The table shows category, quantity, deadline and current status. Completed and collected records cannot be cancelled.
6. Open **Incoming requests** to review the NGO, verification state, amount, beneficiaries, requested collection time and message. Choose **Approve** or **Decline**. Approvals reserve the requested quantity atomically; if remaining quantity is insufficient, the API rejects the approval.
7. Review **Pickup tracking** for each approved collection. A donor can update the pickup date and time in the form and save it. The NGO sees the same pickup record in **Pickup schedule**.
8. Review **Impact reports** for database-derived counts. Totals exclude fabricated live impact data.
9. Open **Feedback & Complaints** to submit feedback or report a problem. Your submissions and any administrator response appear there after saving.

## NGO workflow

1. Register using the NGO option and supply registration number and operating/service area. Wait for an administrator to approve verification; use **Notifications** to see the verification update.
2. Once verified, open **Discover donations**. Search by food name, category, donor organization or location text. Filter by category and food type; sort by newest, nearest or deadline, and optionally limit results by distance. Distance sorting/filtering needs saved coordinates. Clear filters to reset. Results are server-side queries against active MongoDB listings.
3. Switch from **Cards** to **Map** to inspect donation coordinates on OpenStreetMap. A listing without stored coordinates cannot show a pin. Select a card or map marker for details.
4. The **Recommended** page ranks actual listings with a documented weighted rule: distance (30 points), category preferences (20), capacity fit (20), deadline urgency (20) and service-area text match (10). Missing coordinates receive a small fallback distance score. The recommendation API supports search, category, food type, quantity, deadline, nearest/latest/expiring sort and distance filters. Each recommendation includes distance, score and reasons where data supports them.
5. In a listing detail, review quantity, deadline, donor, pickup address and handling notes. Select **Request a collection**. Enter quantity within available stock, beneficiary count, a valid pickup date/time and a message. The donor receives a database notification.
6. In **My requests**, filter by status. A pending request can be cancelled. The donor’s decision updates the same request record.
7. In **Pickup schedule**, see approved collection details and donor contact information. Coordinate the handoff; choose **Confirm collection** after receiving the food. The API records collection and updates both parties’ history and notifications.
8. **Collection history** and **Impact reports** show recorded collection data. For meal estimates, quantities measured in meals count as meals; for other units, reported beneficiaries are used.
9. Open **Feedback & Complaints** to submit feedback or a complaint and follow its status or administrator response.

## Administrator workflow

1. Sign in with an administrator account. Use the development seed credentials only for a local demonstration.
2. **NGO verification** lists pending registrations. Review the organization and registration details, then choose **Verify** or **Decline**. The decision is saved and the NGO is notified. **Donor management** filters the account list to donors; **Pickup monitoring** shows collection status, participants and schedule; **Reports & analytics** shows live platform totals. A first registration can be used to test this; the seeded demo NGO accounts are already verified.
3. **User management** lists all platform accounts; use its role filter to show donors, NGOs or administrators instead of switching to a separate donor list. **Donations**, **Requests**, **Pickup monitoring** and **Reports / Complaints** each show their respective database records. In **Reports / Complaints**, review each sender's message, change its status, and save an optional response visible to that donor or NGO. Platform totals and monthly activity are on **Overview**.

## Notifications, common errors and troubleshooting

- The **Notifications** page lists saved events such as new requests, approvals, collection confirmations and verification decisions. Open an unread item to mark it read, or mark all as read.
- **Verification required** means an administrator must verify the NGO account before it can request food.
- **Insufficient available quantity** means another approved request reserved stock first. Refresh the listing and request a smaller amount if the donor has remaining quantity.
- **Image upload unavailable** means Cloudinary values are missing. Add Cloudinary credentials to `backend/.env` and restart the API.
- **Unable to load data** commonly means the API is stopped, MongoDB is unreachable, or the browser is using a stale session token. Check `/api/health`, then sign out and back in.
- A map with no pins means listings lack coordinates. Add real latitude and longitude to donor/profile data; no locations are invented.

## Current application limits

The workspace currently provides account/password login rather than email-based password recovery. The NGO registration form accepts a verification document URL; file uploads are not implemented. The map displays coordinates saved in database records; it does not geocode address text. Donation edits remain available through the API; feedback and complaint review is available in the administrator workspace.

### NGO workspace navigation

- **Discover Donations** combines nearby listings, smart match scores, saved preferences, distance, category/deadline filters and map view in one page.
- **Pickup Schedule** contains both scheduled pickups and past collections, so collection history stays with the pickup record.
- The sidebar has the single **Sign out** action. The small static “Small actions add up” card has been removed.


### Bengaluru location and pickup distance
The development demo organizations and sample meal donations are located in Bengaluru, Karnataka. NGO discovery opens around the NGO profile location (Bengaluru is the fallback) and shows approximate straight-line distance estimates. Use the distance filter and the Easy pickup / Nearby pickup / Longer trip cues to judge collection feasibility; road distance and travel time are not calculated. Add latitude and longitude to donor listings for accurate map pins.


### India-focused visual and demo data
The landing image is served locally from `frontend/public/images/indian-food-donation.png`; the Eat Right India website/footer marks and the overlay caption have been cropped/removed. Demo organizations, test fixtures, phone examples and sample meal cards use Bengaluru/Karnataka locations and Indian-style names. NGO discovery sorts nearest first and shows four cards per page in a two-column layout; distances are approximate straight-line estimates from the saved NGO location. The warm ivory, saffron, leaf-green and teal palette is shared across the public site and workspaces.
