# FaceTrack Frontend — Project Documentation

**Document version:** 1.1  
**Project:** FaceTrack — Attendance Intelligence System (`facial-recognition`)  
**Coverage period:** 15 September 2026 → 17 December 2026  
**Last updated:** 17 December 2026  
**Maintained by:** Muhammad Mukarram Asad  
**Status:** Active development

---

## Document control

| Version | Date       | Author        | Summary                                                                                    |
| ------- | ---------- | ------------- | ------------------------------------------------------------------------------------------ |
| 1.0     | 2026-11-29 | Mukarram Asad | First project documentation: all work from the first commit to the RBAC and `/me` release |
| 1.1     | 2026-12-17 | Mukarram Asad | Employee activity page, VIP alerts with sound, CSV export, inactive status display, faster employee directory |

---

## Table of contents

1. [Overview](#1-overview)
2. [Technology stack](#2-technology-stack)
3. [Getting started](#3-getting-started)
4. [Architecture](#4-architecture)
5. [Routes](#5-routes)
6. [Modules](#6-modules)
7. [API summary](#7-api-summary)
8. [Roles & permissions (RBAC)](#8-roles--permissions-rbac)
9. [Development timeline (Sep 15 – Dec 17, 2026)](#9-development-timeline-sep-15--dec-17-2026)
10. [Testing checklist](#10-testing-checklist)
11. [Known limitations](#11-known-limitations)
12. [Key files](#12-key-files)
13. [How to maintain this doc](#13-how-to-maintain-this-doc)

---

## 1. Overview

FaceTrack is the web console for a face-recognition attendance system. Cameras at the gate recognise
employees; this console shows who came in, keeps the employee roster, and exports attendance for payroll.

**What you can do in the console**

- **Dashboard** — see one day's numbers (present, absent, late, strangers, blacklisted, total, enrolled),
  the live gate feed, and a chart of check-ins per hour.
- **Attendance records** — see one day's register, filter it, and export it as a DAT file for TIS / payroll
  or as a CSV file.
- **Employee activity** — see every entry and exit one employee made on a day.
- **VIP alerts** — a popup and a chime on any page when a VIP enters or leaves.
- **Employees** — add employees with a face photo, edit them, blacklist them, or remove them.
- **Users** — super admins create and manage login accounts and their roles.
- **My profile** — every user can see their profile, change their name or email, and change their password.

**Who uses it**

| Role        | What they can do                                                         |
| ----------- | ------------------------------------------------------------------------ |
| Super admin | Everything: employees, departments, designations, users                  |
| Viewer      | Read-only: dashboard, attendance, and employee records (no changes)      |

The exact abilities come from the permissions on the user's role (see [section 8](#8-roles--permissions-rbac)).

---

## 2. Technology stack

| Tool                         | Used for                                     |
| ---------------------------- | -------------------------------------------- |
| **Next.js 16** (App Router)  | Routing and pages                            |
| **React 19** + TypeScript    | UI                                           |
| **Tailwind CSS 4**           | Design tokens and styling                    |
| **TanStack Query**           | Loading, caching, and saving server data     |
| **Redux Toolkit**            | Signed-in user and catalog state             |
| **Axios**                    | HTTP client                                  |
| **Zod**                      | Checking every API response and form         |
| **event-source-polyfill**    | Live gate stream with an Authorization header |
| **Sonner**                   | Toasts                                       |
| **Papa Parse**               | CSV export                                   |
| **Lucide**                   | Icons                                        |

---

## 3. Getting started

```bash
pnpm install        # or npm install
pnpm dev            # http://localhost:3001
```

| Script       | What it does                     |
| ------------ | -------------------------------- |
| `dev`        | Dev server on port 3001          |
| `build`      | Production build                 |
| `start`      | Production server on port 3001   |
| `lint`       | ESLint                           |

**Environment variables**

| Variable                    | Purpose                                                                    |
| --------------------------- | -------------------------------------------------------------------------- |
| `NEXT_PUBLIC_API_BASE_URL`  | Backend API base (`…/api/v1`). Falls back to the deployed backend URL.     |
| `NEXT_PUBLIC_SERVER_ASSETS` | Base URL put in front of stored photo paths (gate captures, enrollments).  |

Sign in with an account issued by the FaceTrack backend.

---

## 4. Architecture

The project is **feature-first**: each feature keeps its own components, hooks, API calls, and types in
`src/features/<feature>/`. Pages in `src/app/` only import a feature's `*View` component.

```
src/
├── app/                         Routes only
│   ├── (auth)/sign-in/          Sign-in screen
│   └── (console)/               Signed-in screens (sidebar + topbar)
│       ├── dashboard/
│       ├── attendance-records/  Register + /[employeeId] activity
│       ├── employees/           Add employee
│       ├── employee-profile/    Directory + /[employeeId] record
│       └── users/
│
├── features/
│   ├── auth/          Sign-in, session, permission checks
│   ├── account/       My profile (/me)
│   ├── dashboard/     Stats, live gate, check-in chart, VIP alerts
│   ├── attendance/    Daily register, employee activity, DAT / CSV export
│   ├── employees/     Employee form, record, blacklist
│   ├── profile/       Employee directory
│   ├── users/         Login accounts
│   ├── departments/   designations/   shifts/
│   └── shell/         Sidebar, topbar, mobile drawer
│
└── shared/
    ├── api/           Axios client, query keys
    ├── config/        Routes, nav items, permissions, app name
    ├── store/         Redux store
    └── ui/            Buttons, fields, cards, badges, logo …
```

**How data flows**

1. A component calls a hook (e.g. `useEmployeeDetail`).
2. The hook uses TanStack Query and calls the feature's API file.
3. The API file calls the backend through `shared/api/client.ts` and checks the reply with a Zod schema.
4. After a save, the hook clears the related cache so every screen shows fresh data.

**Errors and session**

- Error toasts show the API's `message`, or its `detail` text, or the `msg` of each validation error.
- A `401` or an "invalid / expired token" reply signs the user out and returns to sign-in (only once, even
  if many requests fail together). A wrong current password on change-password does **not** sign out.

---

## 5. Routes

| Route                          | Screen                    | Who can open it               |
| ------------------------------ | ------------------------- | ----------------------------- |
| `/sign-in`                     | Sign in                   | Everyone                      |
| `/`                            | Redirects to `/dashboard` | Signed in                     |
| `/dashboard`                   | Dashboard                 | Signed in                     |
| `/attendance-records`          | Daily attendance register | Signed in                     |
| `/attendance-records/[id]`     | Employee activity         | Signed in                     |
| `/employees`                   | Add employee              | `employee.create`             |
| `/employee-profile`            | Employee directory        | Signed in                     |
| `/employee-profile/[id]`       | Employee record           | Signed in (edit needs `employee.update`) |
| `/users`                       | Users                     | `user.list`                   |

Sidebar items for Add Employee and Users are hidden when the role lacks the permission. Opening those pages
directly shows "You don't have access to this page".

---

## 6. Modules

### 6.1 Sign-in & session

- Sign in with email and password (`POST /auth/signin`).
- The token and user are saved for **two hours** from sign-in. Reloading does not extend this.
- When the time runs out (also checked when a background tab comes back), the user is signed out.

### 6.2 Dashboard

- **Stats** for the chosen day from `GET /attendance/analytics-today`: present, absent, late, strangers,
  blacklisted, total employees, enrolled faces.
- **Live gate feed**: loads the last 24 hours (`GET /attendance/events`), then adds new events from
  `GET /attendance/stream`. A pill shows **Live** or **Reconnecting**.
  - Unknown people (strangers) have employee id `0`. VIP arrivals get a red-tinted tile.
  - Shows 12 events on desktop (4 columns), 9 on smaller screens.
  - Clicking a photo opens it large with name, entry/exit, gate, and time.
- **(15 Dec 2026)** **VIP alerts**: when a VIP enters or leaves, a popup shows their photo, name, IN / OUT,
  gate, and time. It works on every console page, not only the dashboard.
  - The popup stays for 15 seconds or until closed. Each gate event is announced once.
  - A short chime plays too: rising for an entry, falling for an exit, at most one every 2 seconds.
  - The speaker button in the top bar mutes the chime. The choice is remembered in that browser.
- **Check-in times**: employee arrivals in the last 24 hours, counted per hour, with the busiest hour named.

### 6.3 Attendance records

- One day's register from `GET /attendance/attendance-full`.
- **Status tabs**: All, Present, Absent, Inactive, VIP, Blacklisted.
- **Filters**: department and designation (full lists from the catalogs, plus any names found only in that
  day's rows). **Clear** resets them.
- **Sort**: name A–Z (default), name Z–A, ID low–high, ID high–low.
- **Search** over the loaded rows. Late and early departure are columns, not filters.
- Each row shows the photo sent with the record (`image_path`), else initials. Clicking a photo opens it.
- **Export DAT** (`GET /attendance/generate-dat`) downloads `attendance-YYYY-MM-DD.dat`: one fixed-width line
  per check-in (`0001`) and check-out (`0002`) for present employees. If nobody was present, an error shows.
- **(15 Dec 2026)** **Export CSV** downloads `attendance-YYYY-MM-DD.csv` with the register's columns plus the
  employee and attendance codes. It is built in the browser.
  - Tick rows to export only those. With nothing ticked, every row matching the search and filters is exported.
  - The header checkbox ticks every matching row on all pages. Changing the day or status tab clears the ticks.
- **(15 Dec 2026)** Employee code and attendance code are shown on each row and can be searched.
- **(15 Dec 2026)** Clicking a name or the history icon opens the
  [employee activity](#69-employee-activity) page for that day.
- **(16 Dec 2026)** Added the Inactive and VIP tabs and an **Emp status** column (active, inactive, VIP,
  blacklisted) next to the daily status. These tabs match either status.
- **(16 Dec 2026)** The codes come from each record's `attendance_id` (`<attendance code>-<employee code>`), so
  this page no longer loads the employee roster.
- **(16 Dec 2026)** A spinner shows on the clicked row until the activity page opens.

### 6.4 Add employee

- **Required**: full name, attendance code, employee code, face photo.
- **Optional**: CNIC, department, designation, division (RIJA FASHIONS 1 / 3), status, joining date, shift
  start and end.
- **CNIC** is formatted while typing as `12345-1234567-1` and must have all 13 digits.
- Choosing **Other** on department or designation creates a new one (`POST /departments`,
  `POST /designations`). Needs `department.create` / `designation.create`.
- Shift times are typed as `HH:MM`, both or neither; the backend picks the shift.
- **Blacklisted** is not offered when creating a new employee.
- Saved with `POST /employees` (multipart: `employee_data` + photo).

### 6.5 Employee directory & record

**Directory** (`/employee-profile`)

- Loads the whole roster (`GET /employees/full`) and filters it in the browser.
- **Status tabs**: All, Active, Inactive, Blacklisted, VIP.
- **Filters**: department, designation. **Sort**: name or employee code, either direction.
- **Search**: name, code, CNIC, phone, designation, department.
- 100 rows per page. Each row shows the enrollment photo or initials.
- **(15 Dec 2026)** Inactive or blacklisted rows are greyed out. An employee who is both gets a red row, the
  status "Blacklisted + Inactive", and appears under both tabs.
- **(16 Dec 2026)** Department and designation filters match by name, because `GET /employees/full` now sends
  names instead of ids. The lists also include names found only on the roster.
- **(16 Dec 2026)** **Faster loading**: the roster is saved for the browser session, so a reload shows
  it at once and refreshes it in the background.
  - Hovering, focusing, or touching **Employees** in the sidebar starts loading it early.
  - A copy less than 30 seconds old is used as it is. If a refresh fails, the saved list stays on screen.
  - **(17 Dec 2026)** The saved copy is kept in `sessionStorage` instead of `localStorage`. It is removed on
    sign-out, when the two-hour session ends, and when the tab closes.

**Record** (`/employee-profile/[id]`)

- **Locked after create**: name, attendance code, employee code, joining date.
- **CNIC** can be added if the record has none; after that it is locked.
- **Blacklisting**: picking Blacklisted opens a popup asking for a reason (required, up to 500 characters).
  Cancel puts the old status back.
  - Only the status changed → `PUT /employees/{id}/status/{slug}` with `blacklist_reason`.
  - Other fields changed too → `PUT /employees/{id}` with `blacklist_reason` in the body.
  - Moving off Blacklisted clears the reason.
- A blacklisted employee's record shows a red notice with the reason.
- **(15 Dec 2026)** An employee who is only inactive gets a grey "This employee is inactive" notice.
- **(17 Dec 2026)** If a blacklisted employee is also inactive, the notice stays red and keeps the reason, but
  its heading reads "This employee is inactive".
- **Delete** is a soft delete (`DELETE /employees/{id}`); deleted employees leave the directory.
- Without `employee.update` the record and face photo are view-only. Delete needs `employee.delete`.

### 6.6 Users

- Lists login accounts (`GET /users/`), 10 per page, with search.
- **Add user**: name, email, role, password (8+ characters, with an uppercase letter, a lowercase letter,
  and a number).
- **Edit user**: name, email, role. The password is not changed here.
- **Delete** asks first. It is hidden for your own account and for **Protected** accounts.
- Each button follows its permission: `user.create`, `user.update`, `user.delete`.

### 6.7 My profile

- Click your name at the bottom of the sidebar to open the profile popup (`GET /me`).
- **Overview**: email, role, status, member since.
- **Edit** (needs `user.update.own`): change name and email (`PUT /me`). The sidebar updates right away.
- **Password**: current password, new password (8+ characters, different from the current one), and
  confirm (`POST /me/change-password`).

### 6.8 Shell, themes & responsive layout

- The sidebar shows the app name, nav items allowed for the role, and the user's name, role, and email.
- **Light / dark theme** switches instantly, with no flash on load.
- Below **900px**:
  - The sidebar becomes a slide-in drawer with a close (✕) button.
  - Attendance rows become cards.
  - The sign-in brand panel is replaced by a small header. The logo uses dark lettering in the light
    theme and white lettering in the dark theme.
- **(29 Nov 2026)** In the mobile drawer, the "Attendance System" name is smaller, can wrap, and leaves
  space for the close button so they no longer overlap.
- **(15 Dec 2026)** The top bar has a speaker button that mutes the VIP chime, and a back button on the
  employee activity page that returns to the register.

### 6.9 Employee activity

Added 15 Dec 2026. Opens from a row on [attendance records](#63-attendance-records)
(`/attendance-records/[id]?day=YYYY-MM-DD`).

- Every entry and exit one employee made on a day, oldest first, from `GET /attendance/activity/{employee_id}`.
- **Header**: enrollment photo or initials, name, ID, attendance ID, and employee status.
- **Day picker**: the day is kept in the URL, so a refresh or a shared link opens the same log. A missing,
  invalid, or future day opens today.
- **Summary**: first in, last out, number of ins / outs, and time inside.
  - Time inside adds up each entry to the next exit. A repeated entry or an exit without an entry is ignored.
  - If the last event is an entry, the tile says "Last event was an entry".
- **Filters**: All / In / Out, and gate. They run in the browser and do not change the summary.
- Each event shows the time with seconds, gate, camera, match %, and the gate photo. Clicking the photo opens it.
- An unknown or deleted employee shows "That employee could not be found".

---

## 7. API summary

All paths are under the API base (`…/api/v1`).

### Auth & account

| Method | Endpoint               | Use                                      |
| ------ | ---------------------- | ---------------------------------------- |
| POST   | `/auth/signin`         | Sign in                                  |
| GET    | `/me`                  | Current user (reload, profile popup)     |
| PUT    | `/me`                  | Update own name / email                  |
| POST   | `/me/change-password`  | Change own password                      |

### Attendance & dashboard

| Method | Endpoint                        | Use                                   |
| ------ | ------------------------------- | ------------------------------------- |
| GET    | `/attendance/analytics-today`   | Dashboard stats for a day             |
| GET    | `/attendance/events`            | Last 24 hours of gate events          |
| GET    | `/attendance/stream`            | Live gate events (SSE)                |
| GET    | `/attendance/attendance-full`   | One day's register                    |
| GET    | `/attendance/activity/{employee_id}` | One employee's entries and exits (`timestamp_from`, `timestamp_to`) |
| GET    | `/attendance/generate-dat`      | DAT export for TIS / payroll          |

### Employees & catalogs

| Method | Endpoint                              | Use                                  |
| ------ | ------------------------------------- | ------------------------------------ |
| GET    | `/employees/full`                     | Whole roster (directory)             |
| GET    | `/employees/{id}`                     | One employee                         |
| POST   | `/employees`                          | Create (with face photo)             |
| PUT    | `/employees/{id}`                     | Update (id in the path only, not in the body) |
| PUT    | `/employees/{id}/status/{slug}`       | Change status (+ `blacklist_reason`) |
| DELETE | `/employees/{id}`                     | Soft delete                          |
| GET    | `/departments/full`, `/designations/full` | Picker and filter lists          |
| POST   | `/departments`, `/designations`       | Add a new one from "Other"           |

### Users

| Method | Endpoint       | Use                                                  |
| ------ | -------------- | ---------------------------------------------------- |
| GET    | `/users/`      | List (`page`, `limit`, `search`, `include_deleted`)  |
| POST   | `/users/`      | Create                                               |
| PUT    | `/users/{id}`  | Update                                               |
| DELETE | `/users/{id}`  | Delete                                               |

---

## 8. Roles & permissions (RBAC)

The signed-in user's role carries a list of permission strings. The console hides or disables things the
role can't do. **The backend still checks every request.**

| Permission           | What it unlocks in the console                          |
| -------------------- | ------------------------------------------------------- |
| `employee.create`    | Add Employee page and sidebar item                      |
| `employee.update`    | Edit employee record and face photo                     |
| `employee.delete`    | Delete employee                                         |
| `department.create`  | "Other" on the department picker                        |
| `designation.create` | "Other" on the designation picker                       |
| `user.list`          | Users page and sidebar item                             |
| `user.create`        | Add user                                                |
| `user.update`        | Edit user                                               |
| `user.delete`        | Delete user                                             |
| `user.update.own`    | Edit tab in My profile                                  |

**How it's built**

- `shared/config/permissions.ts` — the permission names and `hasPermission()`.
- `features/auth/hooks/usePermission.ts` — `useCan(permission)` for components.
- `features/auth/components/RequirePermission.tsx` — wraps a page and shows "no access" when not allowed.
- `shared/config/routes.ts` — a nav item with `permission` is hidden without it.

---

## 9. Development timeline (Sep 15 – Dec 17, 2026)

### Week 1 — Sep 15–18 | Project setup and static UI

| Date   | Deliverable                                                              |
| ------ | ------------------------------------------------------------------------ |
| Sep 15 | Project created (Next.js)                                                |
| Sep 16 | Static frontend screens; README; switched to pnpm; feature-first rule added |
| Sep 18 | Cleaned up components; added analytics stat cards                        |

### Week 2 — Sep 24–30 | Auth and first API integration

| Date   | Deliverable                                                              |
| ------ | ------------------------------------------------------------------------ |
| Sep 24 | Sign-in APIs, token and cookies; departments, designations, employees, and stream APIs |
| Sep 25 | All APIs needed for the demo                                             |
| Sep 29 | Pointed the app at the deployed backend                                  |
| Sep 30 | Fixed image paths on production                                          |

### Week 3 — Oct 15–20 | Real data everywhere

| Date   | Deliverable                                                              |
| ------ | ------------------------------------------------------------------------ |
| Oct 15 | Removed dummy data; real attendance, stream, and dashboard stats APIs     |
| Oct 16 | Last-24-hours gate events                                                |
| Oct 19 | Employee detail photo fixes                                              |
| Oct 20 | Session sign-out on expiry; add / edit employee and photo fixes          |

### Week 4 — Oct 23–30 | Attendance filters and photos

| Date   | Deliverable                                                              |
| ------ | ------------------------------------------------------------------------ |
| Oct 23 | Status filters on attendance records; edit-employee changes              |
| Oct 26 | Designation API; attendance record fixes                                 |
| Oct 27 | Dev port changed to 3001; README update                                  |
| Oct 29 | Bigger photos and photo popup in live feed, recent attendance, directory, and records |

### Week 5 — Nov 2–6 | Blacklist and export

| Date   | Deliverable                                                              |
| ------ | ------------------------------------------------------------------------ |
| Nov 2  | Blacklisted status and its screens                                       |
| Nov 5  | Next.js upgrade (Google font issue)                                      |
| Nov 6  | Export attendance records                                                |

### Week 6 — Nov 13–19 | Employee form and DAT export

| Date   | Deliverable                                                              |
| ------ | ------------------------------------------------------------------------ |
| Nov 13 | Removed unneeded employee fields; check-in times chart; removed duplicate dashboard cards |
| Nov 16 | Employee form changes                                                    |
| Nov 18 | Employee CRUD updates; live feed status badges; DAT export; `full_name` fix |
| Nov 19 | README update                                                            |

### Week 7 — Nov 23–29 | RBAC, users, and My profile

| Date   | Deliverable                                                              |
| ------ | ------------------------------------------------------------------------ |
| Nov 23 | RBAC: permission checks, hidden nav items, read-only employee record, Users page |
| Nov 26 | My profile (`/me`, change password); blacklist reason; CNIC field; directory and attendance filters and sort; logo for light surfaces |
| Nov 29 | Mobile drawer: app name no longer overlaps the close button              |

### Week 8 — Dec 15–17 | VIP alerts, employee activity, and faster loading

| Date   | Deliverable                                                              |
| ------ | ------------------------------------------------------------------------ |
| Dec 15 | VIP entry / exit popup and chime, with a mute button in the top bar      |
| Dec 15 | Employee activity page; row selection, CSV export, and employee / attendance codes on the register |
| Dec 15 | Inactive and "Blacklisted + Inactive" display in the directory and employee record |
| Dec 16 | Shorter `/employees/full` response; roster saved in the browser and loaded early from the sidebar; 100 rows per page |
| Dec 16 | Register: Inactive and VIP tabs, employee status column, codes from `attendance_id`; employee update no longer sends `id` in the body |
| Dec 16 | Enrollment photo on the activity page; spinner on the clicked register row |
| Dec 17 | Saved roster moved to `sessionStorage`; status pills on the register fit their text |
| Dec 17 | Notice heading for employees who are both blacklisted and inactive       |

---

## 10. Testing checklist

**Sign-in & session**

- [ ] Sign in works; wrong password shows an error.
- [ ] After two hours the console signs out and goes to sign-in.

**Dashboard**

- [ ] Stats change when another day is picked.
- [ ] Live pill shows Live; new gate events appear without reload.
- [ ] Clicking a gate photo opens it large.
- [ ] A VIP entry or exit shows the popup once, on any page, and plays the chime.
- [ ] The speaker button mutes the chime, and the choice stays after a reload.

**Attendance records**

- [ ] Status tabs, department / designation filters, sort, and search all narrow the list.
- [ ] Clear resets department and designation.
- [ ] Export DAT downloads `attendance-YYYY-MM-DD.dat`; a day with nobody present shows an error.
- [ ] Export CSV downloads only the ticked rows, or every matching row when none are ticked.
- [ ] Changing the day or status tab clears the ticked rows.
- [ ] The Inactive, VIP, and Blacklisted tabs show the right rows.

**Employee activity**

- [ ] Clicking a name on the register opens that employee's log for the same day.
- [ ] Changing the day updates the URL; a refresh keeps the day.
- [ ] In / Out and gate filters narrow the list; the summary stays the same.
- [ ] An unknown employee id shows "That employee could not be found".

**Employees**

- [ ] Create fails without name, both codes, or photo.
- [ ] CNIC formats as you type and rejects fewer than 13 digits.
- [ ] Blacklisted is not offered on create.
- [ ] On edit, picking Blacklisted asks for a reason; Cancel restores the old status.
- [ ] A blacklisted record shows the reason notice.
- [ ] Name, codes, joining date, and an existing CNIC can't be edited.
- [ ] Directory status tabs, filters, sort, and search work.
- [ ] Inactive and blacklisted rows are greyed out in the directory.
- [ ] An inactive employee's record shows the inactive notice.
- [ ] Reloading the directory shows the list at once; signing out or closing the tab removes the saved copy.

**RBAC**

- [ ] A viewer doesn't see Add Employee or Users in the sidebar.
- [ ] A viewer opening `/employees` or `/users` sees "You don't have access to this page".
- [ ] A viewer sees the employee record read-only, with no delete.

**Users**

- [ ] Add user rejects a weak password.
- [ ] Delete is hidden on your own account and on Protected accounts.

**My profile**

- [ ] Editing name or email updates the sidebar right away.
- [ ] A wrong current password shows an error and does not sign out.

**Mobile**

- [ ] Below 900px the sidebar is a drawer; the app name doesn't overlap the close button.
- [ ] The sign-in logo is readable in both themes.

---

## 11. Known limitations

| Area                 | Limitation                                                                                       |
| -------------------- | ------------------------------------------------------------------------------------------------ |
| Permissions          | Checked in the browser for showing / hiding UI. The backend is the real gate.                    |
| Attendance           | The Inactive, VIP, and Blacklisted tabs, department / designation filters, sort, and search run on the loaded day in the browser. |
| Directory            | Loads the whole roster and filters it in the browser; may get slow with a very large roster.     |
| Directory — saved copy | The roster, including CNIC, is kept in the tab's `sessionStorage` until sign-out, session expiry, or the tab closes. Each tab has its own copy, so signing out in one tab clears another tab's copy only on its next request, reload, or expiry. |
| Directory — missing fields | `GET /employees/full` does not list `is_active` or phone in its short response, so "Blacklisted + Inactive" rows and phone search only work if the backend sends them. |
| Employee activity    | The summary and filters are worked out in the browser from the loaded day, so a stay that crosses midnight is not counted in full. |
| VIP chime            | Browsers block sound until the first click, tap, or key press. Until then only the popup shows.  |
| Users — role picker  | Roles come from the users on the loaded page; if none, it falls back to superadmin (1) and viewer (2). |
| Users — password     | An admin can't reset another user's password from the Users page.                                |
| Session              | Fixed two hours from sign-in; there is no refresh token.                                         |
| Shifts               | The shifts list is not loaded; shift times are typed by hand.                                    |
| Employee photo       | The face photo is sent only on create.                                                           |

---

## 12. Key files

| File                                                     | What it is                                   |
| -------------------------------------------------------- | -------------------------------------------- |
| `src/shared/api/client.ts`                               | Axios client, response checks, sign-out on 401 |
| `src/shared/api/query-keys.ts`                           | All TanStack Query keys                      |
| `src/shared/config/routes.ts`                            | Routes, sidebar items, page titles           |
| `src/shared/config/permissions.ts`                       | Permission names and `hasPermission()`       |
| `src/features/auth/components/RequirePermission.tsx`     | Page-level permission guard                  |
| `src/features/auth/hooks/useSession.ts`                  | Session and sign-out                         |
| `src/features/dashboard/components/DashboardView.tsx`    | Dashboard screen                             |
| `src/features/dashboard/api/attendance-stream.api.ts`    | Gate events and live stream                  |
| `src/features/dashboard/components/VipEventToast.tsx`    | VIP entry / exit popup                       |
| `src/features/dashboard/lib/vipSound.ts`                 | VIP chime and mute setting                   |
| `src/features/attendance/components/AttendanceView.tsx`  | Attendance register                          |
| `src/features/attendance/lib/registerView.ts`            | Register filters and sort                    |
| `src/features/attendance/lib/exportCsv.ts`               | CSV export                                   |
| `src/features/attendance/components/EmployeeActivityView.tsx` | Employee activity page                  |
| `src/features/attendance/lib/activityView.ts`            | Activity filters and time-inside summary     |
| `src/features/employees/components/EmployeeForm.tsx`     | Add / edit employee form                     |
| `src/features/employees/components/BlacklistReasonModal.tsx` | Blacklist reason popup                   |
| `src/features/employees/api/employees.api.ts`            | Employee API calls                           |
| `src/features/employees/lib/rosterCache.ts`              | Saved roster copy in the browser             |
| `src/features/employees/lib/employmentStatus.ts`         | Status labels and directory row colours      |
| `src/features/profile/components/ProfileDirectory.tsx`   | Employee directory                           |
| `src/features/profile/lib/directoryView.ts`              | Directory filters and sort                   |
| `src/features/users/components/UsersView.tsx`            | Users screen                                 |
| `src/features/account/components/AccountProfileModal.tsx`| My profile popup                             |
| `src/features/shell/components/Sidebar.tsx`              | Sidebar and mobile drawer content            |
| `src/features/shell/components/ConsoleShell.tsx`         | Console layout and drawer                    |

---

## 13. How to maintain this doc

- After each piece of work, add a row to **Document control**, bump the version (1.0 → 1.1), and update
  **Last updated** and the **Coverage period**.
- Add the change to its module in [section 6](#6-modules), with a date like **(29 Nov 2026)** for changes
  to existing behaviour.
- New endpoint → [section 7](#7-api-summary). New permission → [section 8](#8-roles--permissions-rbac).
- Add a row to the [timeline](#9-development-timeline-sep-15--dec-17-2026), and test items to
  [section 10](#10-testing-checklist).
- Keep it short and plain.
