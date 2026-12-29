# Application API Endpoints

This document lists all active API endpoints identified in the project, organized by module. It includes the required authentication protections applied to each endpoint.

## 🏢 Hostels (`/api/hostels`)
- `GET /` : Get all hostels **(Public)**
- `GET /:id` : Get details for a specific hostel **(Public)**
- `POST /` : Create a new hostel **(Requires Auth, Role: HOSTEL_MANAGER)**
- `PATCH /:id` : Update hostel details **(Requires Auth, Hostel Owner)**
- `PUT /:id/amenities` : Bulk update amenities **(Requires Auth, Hostel Owner)**
- `POST /:id/amenities` : Add single amenity **(Requires Auth, Hostel Owner)**
- `DELETE /:id/amenities/:amenityId` : Delete amenity **(Requires Auth, Hostel Owner)**
- `POST /:id/images` : Upload hostel images to Convex file storage (up to 10) **(Requires Auth, Hostel Owner)**

## 🛏️ Rooms (`/api/rooms`)
- `GET /` : Get all rooms **(Public)**
- `GET /:id` : Get details for a specific room **(Public)**
- `POST /` : Create a new room **(Requires Auth, Role: HOSTEL_MANAGER, must own the hostel)**
- `PATCH /:id` : Update room details **(Requires Auth, Room Owner)**
- `DELETE /:id` : Delete a room **(Requires Auth, Room Owner)**
- `PUT /:id/amenities` : Bulk update room amenities **(Requires Auth, Room Owner)**
- `POST /:id/amenities` : Add single room amenity **(Requires Auth, Room Owner)**
- `DELETE /:id/amenities/:amenityId` : Delete room amenity **(Requires Auth, Room Owner)**
- `POST /:id/images` : Upload room images to Convex file storage (up to 10) **(Requires Auth, Room Owner)**
- `POST /:id/tours/generate` : Upload a raw panorama photo; orchestrates the temp-pano-api microservice server-to-server (shared internal key, never exposed to the client) and persists the resulting scene **(Requires Auth, Room Owner)**
- `POST /:id/tours` : Register a scene from an already-generated config URL, without re-running the panorama pipeline **(Requires Auth, Room Owner)**
- `DELETE /:id/tours/:sceneId` : Delete a room tour scene **(Requires Auth, Room Owner)**

## 📅 Bookings (`/api/bookings`)
- `GET /` : View bookings (Students see only their own; Managers see only bookings for rooms in hostels they manage; Admins see all. Managers/Admins may additionally filter by `student_id`) **(Requires Auth)**
- `GET /:id` : Get specific booking details — owner student, the hostel's manager, or ADMIN only **(Requires Auth)**
- `POST /` : Create a booking **(Requires Auth, complete profile required)**
- `PATCH /:id` : Update a booking status — students may only cancel their own; managers may only act on bookings for hostels they manage; confirming is rejected with 409 if the room is already at capacity **(Requires Auth)**

## 💬 Complaints (`/api/complaints`)
- `GET /` : View complaints — students only ever see their own, managers only see complaints for hostels they manage **(Requires Auth)**
- `GET /:id` : Get specific complaint details — owner student, the hostel's manager, or ADMIN only **(Requires Auth)**
- `POST /` : Submit a new complaint — student must have an existing booking at the hostel **(Requires Auth)**
- `PATCH /:id` : Update a complaint status — the hostel's manager or ADMIN only **(Requires Auth)**

## ⭐ Reviews (`/api/reviews`)
- `GET /` : Get reviews **(Public)**
- `POST /` : Submit a review — student must have a CONFIRMED or CHECKED_OUT booking at the hostel **(Requires Auth, Role: STUDENT)**

## 👤 Users (`/api/users`)
- `GET /me` : View current user profile **(Requires Auth)**
- `PATCH /me` : Update current user profile **(Requires Auth)**
- `PATCH /me/profile-complete` : Provide student details (ID & course) **(Requires Auth, Role: STUDENT)**
- `PATCH /me/manager-profile-complete` : Provide manager payment details **(Requires Auth, Role: HOSTEL_MANAGER)**
- `GET /me/hostels` : View hostels managed by user **(Requires Auth, Role: HOSTEL_MANAGER)**
- `GET /` : View all users **(Requires Auth, Role: ADMIN)**
- `POST /` : Explicitly create an admin user **(Requires Auth, Role: ADMIN)**
- `GET /:id` : View specific user details **(Requires Auth, Role: ADMIN)**
- `PATCH /:id` : Admin manual override update for a user **(Requires Auth, Role: ADMIN)**

## 🔐 Auth (`/api/auth`)
Custom routes (handled before the BetterAuth wildcard, see `src/modules/auth/auth.routes.js`):
- `POST /api/auth/register` : Explicit HOSTEL_MANAGER signup, any email, password 8+ characters **(Public, limited to 5 an hour per address)**
- `POST /api/auth/sign-up/email` : Student sign-up. The email must be on an onboarded school's domain (`403 SCHOOL_NOT_ONBOARDED` otherwise); sends the welcome and the verification email **(Public, 5 an hour per address)**
- `POST /api/auth/sign-in/email` : Sign in. Body `{ email, password, portal }` where `portal` is `student`, `manager` or `admin` (the page used). An account of another kind is refused with `403 WRONG_PORTAL` and gets no cookie **(Public, 10 per 15 minutes per address)**
- `POST /api/auth/sign-out` : Sign out **(Public)**
- `POST /api/auth/resend-verification` : Email a new verification link to the signed-in student **(Requires Auth, 5 an hour per person)**
- `GET /api/auth/verify-email?token=...&callbackURL=...` : Opens the emailed link, verifies the address, redirects to the web app's `/verify-email` **(Public, served by BetterAuth)**
- `POST /api/auth/send-verification-email` : closed (always 404); use `resend-verification`
- `POST /api/auth/request-password-reset`, `POST /api/auth/reset-password` : Forgot-password flow (limited, see the status report)

Every response carries an `X-Request-Id` header. State-changing requests (POST, PUT, PATCH, DELETE) from an `Origin` that is not in `CORS_ORIGIN` are refused with `403 ORIGIN_NOT_ALLOWED`.

`POST /api/payments/initialize` and `POST /api/bookings` need a verified email for students (`403 EMAIL_NOT_VERIFIED`).

All other `/api/auth/*` paths (session lookup, etc.) are handled by the **BetterAuth** node handler directly. There is no social sign-in (Google, Microsoft); all users authenticate with email and password.

## 🖼️ Panorama pipeline (`temp-pano-api`)
`POST /api/rooms/:id/tours/generate` is the only entry point into this pipeline from the app. This server calls the separate `temp-pano-api` microservice (a FastAPI service, deployed independently) server-to-server, authenticated with a shared `X-Internal-Key` header. Requires `PANO_API_URL` and `PANO_API_KEY` (matching that service's `INTERNAL_API_KEY`) set in this server's environment. The client never talks to `temp-pano-api` directly.
