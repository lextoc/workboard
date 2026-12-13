# Workboard

A learning project for a ticket board with TODO, DOING, and DONE columns. The owner builds the backend with agents as coaches and reviewers, and delegates frontend implementation to AI under the agreement in [AGENTS.md](AGENTS.md).

## Current features

- Sign-in, account creation, and session retry share a blue workspace background with a solid form card.
- Workspace pages and dialogs fade in briefly, and Board tickets lift slightly on hover with a mouse or trackpad. These effects follow the system’s reduced-motion preference.
- The workspace fits the viewport. Board tickets, Timesheets entries, and Projects settings use compact spacing. Board columns fill the workspace edge to edge, and each ticket list scrolls independently. Timesheets, Calendar, and Projects scroll inside their content panes. The workspace background has a faint dot pattern over cool gradients, and shadows separate the spaced cards from it. A deep navy header with translucent blue shapes contains the Workboard logo, centered search, and account menu. Soft blue gradients highlight the search button and the header behind it. A compact white context bar with a soft shadow stays pinned directly below the header while the page scrolls and spans the workspace from the sidebar to the right edge. It shows the workspace title and actions, with board filters or grouped date controls where applicable. Its controls use blue-grey outlines and the shared orange accent highlights the create buttons. The navy sidebar echoes the header’s blue shapes and contains workspace navigation and collapsible project shortcuts. The sidebar uses workspace links that can be opened in a new tab. On phones, the navigation button in the header opens the sidebar as a drawer. Project shortcuts filter Board, Timesheets, or Calendar, and wide screens can show multiple timesheet days side by side.
- Orange highlights the main actions for creating tickets, time entries, and projects.
- On narrow screens the Board shows one lane at a time. Use the sticky status switcher to see matching ticket counts, jump between lanes, or add a ticket to the current lane. Search reveals a matching lane when the current lane is empty, and moving a ticket follows it to its destination. The selected lane is saved per account on this device. Reset filters is in the Board toolbar, inside Filters on phones.
- Use Search Workboard, Command+K on Apple keyboards, or Ctrl+K on other keyboards to open the command palette. Jump to pages or projects, run actions such as Log time or Export timesheets, and search time entries across dates by activity, description, project, or date. Find tickets by title or external number across projects, including older Done tickets. Current unassigned Board tickets also appear. Open ticket history or log time from a ticket result, or open a time entry directly to edit it. Use the arrow keys to navigate, Enter to open a result, and Escape to close the palette. The search control and palette input show a brief orange border sweep on hover. With reduced motion enabled, the hover border stays steady.
- Statistics shows logged time trends, time by project, average time by weekday, ticket coverage, and a current Board snapshot. Choose the last 7, 30, or 90 days and optionally filter by project. Logged time is clipped to the selected dates and split at local midnight. The total compares with the preceding period of equal length. Board status counts reflect the current Board, including its 24-hour Done window.
- Timesheets opens on the current week. Use the toolbar arrows to move between periods. Open the displayed dates to jump to Today or This week, apply custom dates, or open a day from the daily totals. Use Timesheets options to filter by project, search entries, refresh, or export. On an empty filtered list, clear the project filter or search independently. The period totals are in the context bar on wider screens and in the date panel on smaller screens. Use the clock-plus icon to log time. In a multi-day list, the icon in a day heading preselects that date. In a one-day list, New entry uses the selected date.
- Open Calendar from the workspace navigation for day, week, or month views. Calendar fills the workspace below the context bar and scrolls inside the grid or phone schedule. Calendar remembers your last date and period, and Timesheets opens the list. Switching to Timesheets after changing the calendar date carries the selected period across. Both pages share project and search filters. The calendar uses local time, shows daily totals, and colors entries by linked ticket or by project and activity when unticketed. Use the calendar toolbar to move between periods or log time. Open Calendar options to change the view, jump to a date, filter entries, see period totals, or refresh. Search the selected period by activity, description, project, ticket number, or ticket title. Month totals include the adjacent days shown in the grid.
- Date labels include the year when showing dates outside the current year, or where a range or time entry crosses New Year.
- On phones, the Calendar Day view opens to a schedule with a week strip. Tap a date, tap an entry to edit, or use the plus button in the toolbar to add an entry on the selected day. Open Calendar options and choose Timeline for the hour grid and press-and-hold gestures. Month fits all seven columns on a phone and shows entry counts. Tap a date to open its schedule.
- Select a time range in the day or week grid to prefill a new entry. Click an entry to edit it, drag it to another time or day, or drag an edge to resize it. Timed adjustments snap to 15-minute slots, and the editor supports exact minutes. On touch, press and hold before dragging. Moving an entry in the month grid keeps its local start time and elapsed duration. Calendar changes use the entry version and revert to the prior position if saving fails.
- Open the Export page from the sidebar or command palette to preview, copy, or download a CSV. The Calendar toolbar and Timesheets options also open a quick export dialog with the same controls and saved preferences. It starts with the current project filter and visible date range. In Calendar Month view, that includes the adjacent dates shown in the grid. Export has its own inclusive dates and multi-project selection. Set the date format and choose or reorder columns. Date format and column choices are saved per account on this device. Dates use the browser’s local time zone and times are clipped to the selected range. Copy table produces tab-separated rows without headers. The CSV has headers, and exports include all matching rows even when the preview shows only the first 50. The browser reads ticket numbers from the time-entry response, so export uses only the time-entry and project list requests.
- Dropdowns use the same keyboard and touch picker throughout Workboard. Use the arrow keys to navigate, type to jump to a match, and press Enter to select or Escape to close. Date fields accept YYYY-MM-DD or open a calendar. In the date picker, the arrow keys move by day or week, Page Up and Page Down move by month, and Shift moves by year. The entry editor accepts 24-hour times such as 09:30 or 0930.
- Create, edit, and delete entries in the Timesheets editor. Choose a day to see time already logged across projects. Click or tap the timeline for a 30-minute slot, drag to choose a range, or drag and resize the selected slot. On touch, press and hold before dragging. **Exact dates and times** opens the keyboard-accessible fields and duration shortcuts. The timeline and exact fields stay in sync, and time changes save with the rest of the form. New entries reuse the most recently saved project when there is no project filter or linked ticket. Save stays visible when scrolling the editor. Log time without a ticket, select an existing ticket directly from its project’s search results, or type an external ticket number to find or create its board card. The editor keeps an unsaved draft visible when the API reports a stale version, with an explicit option to reload the saved entry.
- In Projects, select a project and save an optional Ticket URL prefix such as `https://your-team.atlassian.net/browse/`. Workboard appends the encoded ticket number and opens the destination in a new tab. Links appear on Board cards, in the command palette and time history, and on linked Timesheets and Calendar entries. Short or narrow Calendar events and the mobile schedule use an external-link icon to keep the activity readable. The entry editor also links the selected or entered ticket number. The prefix is saved per account and project in this browser. Clear the field and save to remove the links.
- Board cards show external ticket numbers and any logged duration. Open Ticket history from a board card, linked Timesheets entry, or command palette result. Use Edit ticket to update the ticket title, status, or blocking reason, including for older Done tickets. From the Calendar or Timesheets entry editor, Edit ticket opens the same controls and returns to the entry with its unsaved changes intact. Ticket edits preserve the entry's activity title and project. Edit entries or log more time from history, then return to the same history with the latest totals.
- Right-click a Calendar event, Timesheets entry, or Board card for its actions. Shift+F10 and the Context Menu key also open the menu from a focused item. Time entry menus offer Edit, Duplicate, Ticket history when linked, and Delete with confirmation. On the Board, the menu also offers Rename ticket alongside the existing card actions.
- Use Duplicate in the time editor to make a new draft with the same activity, project, ticket, and notes. Move copy to today preserves the start time and elapsed duration. Closing a changed draft asks whether to keep editing or discard it.
- After opening a day from the Timesheets list overview, open the date panel and use the return button to restore the previous range while keeping the current filters. An empty date range offers Log time directly from the results.

- A blue SVG favicon depicts the three-column board. Workboard uses an original, locally served SVG icon set for navigation, actions, and pickers.

- Log in or create an account with email and password, without email verification. The password visibility button resets when switching between login and registration. The frontend checks `/api/auth/me` before loading tickets or projects and logs in after successful registration.

- Board columns use a solid slate-blue surface, white headers with status dots, and white ticket cards. Use New ticket to choose a status and project, or open the same dialog from a column’s Add a ticket button with its status preselected. Click a card outside its actions to edit its title inline. While editing, Enter adds a line, Ctrl/⌘ + Enter saves, and Escape cancels. Saved titles preserve line breaks on the card.
- Cards show the title, project name, a three-dot actions button, a monochrome blocked icon and the full blocking reason directly on blocked cards (click the reason to edit it), and visible arrow buttons for moving to adjacent columns. To do and Done have one movement arrow; In progress has two. Arrow buttons work with pointer, touch, Enter, or Space and are disabled while the ticket is editing or saving. On desktop, drag the six-dot handle on a card to move it to another column. Workboard highlights the destination and leaves the ticket in its original column if the save is rejected. Hover over the actions button for 250 ms or click/tap it to open assignment, blocking, and deletion controls. Keyboard users can open the menu with Enter/Space or Arrow Down, Tab through actions, and close it with Escape.
- Submit new tickets with Create ticket or Ctrl/⌘ + Enter. The actions panel contains a shortened UUID reference; the full identifier is retained in API requests and available in the reference tooltip.
- Submit blocking requests, record or edit a blocking reason, and unblock tickets.
- Use Refresh board beside the Board heading to load the current server state.
- The app always uses its light appearance, including when the operating system prefers dark mode. There is no theme toggle or dark stylesheet.
- Persist tickets through a JSON REST API, with UUID identifiers.
- Show project names on ticket cards and filter the board by all projects, a specific project, or unassigned tickets. Column counts reflect the current filter.
- Search titles, external ticket numbers, project names, blocking reasons, and ticket IDs with case-insensitive, multiword matching. Every word must appear somewhere on the ticket. Literal punctuation is supported. Matches are highlighted safely as text. Press `/` outside text fields to focus Board search, Enter to focus the first result, and Escape to clear the query.
- The board groups search and filters in one toolbar and shows the matching count in each column. On phones, the Filters button opens project and blocked-ticket filters. On desktop, expand Add a ticket in a lane to use its inline form. Empty columns distinguish no tickets from no matches. Routine refresh completion is announced to screen readers, and errors remain visible. Distinct lane markers, clearer card metadata, and responsive layouts help scan the board. The time editor and history open as side panels on desktop and as bottom panels on smaller screens.
- Board project controls use custom `project-picker` elements with styled listboxes instead of native dropdown menus. They support arrow keys, Home/End, Enter/Space, typeahead, Escape, outside-click dismissal, selected-state announcements, and disabled states. Listboxes appear above dialogs and ticket menus and fit the viewport. Ticket deletion uses a styled confirmation dialog with initial focus on Cancel instead of a browser confirmation prompt.
- Project preferences are saved in local storage under `workboard.dropdowns.v1.<user-id>`: the Board filter, a separate new-ticket project for each column, and the selected project on the Projects page. They restore after the session, projects, and tickets load. Account IDs scope preferences independently. Deleted or unknown projects fall back to All projects, Unassigned, or New project as appropriate. Temporary catalog failures preserve saved choices for retry. Invalid or unavailable storage does not block the board. Ticket assignment dropdowns always reflect persisted server data.
- Projects has a searchable directory with board ticket counts. Select a project to open its board, timesheets, or calendar, or to change its name and ticket links. On phones, Back to projects returns to the directory. Use New project to create a project. Deletion still requires confirmation. Use the avatar menu to see the signed-in email or log out. Refresh is in the Board toolbar, Timesheets options, Projects, and Calendar options.
- Open **Tickets** from the sidebar or choose **View tickets** in a project. Search by title or ticket number, filter by status, and page through the results, including older Done tickets. Select tickets individually or select the current page. Selection carries across pages for the same filters. **Delete selected** asks for confirmation, sends one request per ticket with up to four requests in flight, and shows progress and individual failures. Tickets with logged time remain protected.
- Ticket assignment controls submit the selected project; the resource now resolves and saves assignments, based on code inspection. The frontend verifies the saved assignment through GET and reports any mismatch. When the project list cannot be loaded, management and assignment controls are disabled while existing assignments remain visible and filterable.

Blocking is a separate flag, not a column. The API rejects blocked tickets in DONE. Unblocking clears the stored reason.

The frontend checks required fields and length limits for ticket and project names, and it associates time-entry validation messages with the affected controls. The first invalid field receives focus, and the draft stays available for correction. The backend remains responsible for accepting or rejecting submissions, including ticket state rules. Create and edit forms show ticket status as three visible radio choices.

The frontend formats API constraint violations with field labels and displays JSON or plain-text error messages alongside the HTTP status. Empty or HTML error responses produce a fallback message, and connection failures advise refreshing to confirm the saved state. Value-record constructor messages can only be displayed when the API includes them in its response; a Java exception message alone is not an API error contract.

The list endpoint includes DONE tickets updated within the last 24 hours, based on `updatedAt` (verified by code inspection). Editing an older DONE ticket makes it eligible to appear again. The board reloads the list on page load or manual refresh. `completedAt` records when a ticket entered DONE, stays the same while it remains DONE, and clears when the ticket leaves DONE.

Backend domain guarantees and limitations, verified by code inspection: the ticket title setter requires a non-null checked `TicketTitle` before storing its text. The public ticket constructor initializes title and lifecycle state, while the no-argument constructor is protected for persistence. `Ticket.changeState` checks the proposed status/blocking combination before mutation, accepts a checked blocking note, clears notes when unblocking, and records, preserves, or clears completion time according to the transition. The resource supplies the current time. These operations protect ordinary domain callers as well as HTTP requests; they do not repair existing inconsistent database rows. The production migrations enforce nullability, text lengths, allowed status values, and project references, but do not enforce the relationships between blocking, status, and completion time.

## Stack

- Java 21 and Quarkus 3.40.1
- Jakarta Persistence with Hibernate ORM and `EntityManager`
- Jakarta Validation with Hibernate Validator
- Quarkus REST with Jackson and ArC dependency injection
- H2 for development and tests; PostgreSQL with Flyway migrations for production
- Plain HTML, CSS, and JavaScript served by Quarkus, with no separate frontend build
- Quarkus JUnit and REST Assured for API tests; MicroProfile Health readiness checks

## Setup

Java 21 or newer is required. The Maven wrapper is included.

## Development

```sh
./mvnw quarkus:dev
```

Open the board at http://localhost:8080. To run alongside another app using that port:

```sh
./mvnw quarkus:dev -Dquarkus.http.port=8081
```

Development uses a file-backed H2 database at `./data/workboard`. Hibernate updates its schema on startup. Tests use a separate in-memory H2 database with a recreated schema.

Frontend spacing is defined in `src/main/resources/META-INF/resources/styles.css`. Use the shared `--space-*` scale for local gaps and the workspace, panel, toolbar, and dialog tokens for layout spacing. The workspace gutter matches the gap below the context bar on padded pages, the padding and gaps in Board columns, and the padding and gaps in Timesheets day cards. The shared type scale uses five sizes at the default browser text setting. Labels and captions use 12 px, body text and item titles use 14 px, headings and mobile input text use 16 px, dialog titles and large figures use 22 px, and display headings use 28 px. Form inputs use the responsive `--type-field` alias.

## Ticket API

All endpoints use the `/api/tickets` base path. Request and response bodies use JSON.

| Method | Path | Behavior |
| --- | --- | --- |
| GET | `/api/tickets` | List the signed-in account's tickets, with optional project, search, status, history, and pagination filters |
| GET | `/api/tickets/lookup?projectId={id}&q={text}` | Find tickets in one project for the time entry picker, including older DONE tickets |
| GET | `/api/tickets/time-totals` | Return all-time logged duration for board tickets with linked entries |
| GET | `/api/tickets/{id}` | Retrieve a ticket, including one excluded from the list |
| GET | `/api/tickets/{id}/time-entries` | Return linked time entries and their all-time duration, including for older DONE tickets |
| POST | `/api/tickets` | Create a ticket and return it with status 201 |
| PUT | `/api/tickets/{id}` | Update a ticket and return it with status 200 |
| DELETE | `/api/tickets/{id}` | Delete a ticket and return status 204 |

Individual reads, updates, and deletes explicitly return 404 when the ticket does not exist, verified by code inspection. Invalid request values are intended to return 400 through request parsing and API error handling.

`GET /api/tickets` returns the same array of ticket objects with or without filters. A request without parameters keeps the Board's 24-hour Done window and ID ordering. Optional parameters are `projectId`, `q` (case-insensitive literal title or ticket-number search), `status` (`TODO`, `DOING`, or `DONE`), and `includeOlderDone=true`. Pass `page` or `pageSize` to paginate. Pages start at 1, the page size defaults to 25 and is capped at 100, and results sort by most recently updated with ID as a tie-breaker. The response includes `X-Total-Count`, `X-Page`, and `X-Page-Size`. If the requested page is past the end, the response uses the last available page. The endpoint returns 404 for missing projects or projects outside the signed-in account.

Ticket lookup requires a valid `projectId` and returns 404 for a project outside the signed-in account or one that does not exist. The optional `q` matches a literal substring of the title or external ticket number, ignoring case. With no search text, it returns the most recently updated tickets in the project. Results are limited to 50 and contain `id`, `title`, `externalTicketNumber`, and `status`. Exact external number matches appear first, followed by most recently updated tickets, with ties ordered by ID. The API suite covers project isolation and validation. A check against the packaged app on PostgreSQL 14.24 verified older DONE results, exact number ordering, and literal percent matching.

`GET /api/tickets/time-totals` returns an array of `{ ticketId, durationMilliseconds }` for tickets that meet the board's visibility rules and have linked entries. A board ticket absent from the result has no logged time. `GET /api/tickets/{id}/time-entries` returns `{ ticketId, durationMilliseconds, entries }`, with the newest start first and ties ordered by entry ID. It returns 404 for a missing ticket or one outside the signed-in account. A ticket without entries returns zero and an empty array.

Both totals sum the elapsed time between the saved start and end instants for each linked entry. Overlapping entries each contribute their full duration, and unticketed entries are excluded. Totals reflect edits and deletions as soon as they are saved. API tests cover overlapping entries, deletion, and account isolation. A check on PostgreSQL 14.24 verified matching totals across a clock change and preserved history for an older DONE ticket.

Create requests require a nonblank `title` of at most 200 characters and a `status` of `TODO`, `DOING`, or `DONE`:

By code inspection, ticket creation and updates check required fields in request-record constructors and title/note contents in value records. The update request constructor also rejects blocked-with-DONE and blocked-without-note combinations. Project request constructors check nonblank names of at most 200 characters, independently of the entity setter. Ticket and project write endpoints explicitly reject null request bodies and no longer use Jakarta Validation. The request exception mapper includes constructor failures for ticket and project request records in its JSON-message handling; the wrapping and JSON messages are verified by the passing API suite.

```json
{
  "title": "Review ticket validation",
  "status": "TODO"
}
```

New tickets start unblocked with no blocking reason. Update requests require `title`, `status`, and `blocked`; they are not partial updates:

```json
{
  "title": "Review ticket validation",
  "status": "DOING",
  "blocked": true,
  "blockedNote": "Waiting for access"
}
```

`blockedNote` is limited to 1000 characters and must contain nonblank text when `blocked` is true. Requests combining `blocked: true` with `status: "DONE"` are rejected. The API allows unblocking and completing a ticket in one update by setting `blocked: false` and `status: "DONE"`. When `blocked` is false, the stored note is cleared.

Ticket POST, GET, and PUT responses contain `id`, `title`, `externalTicketNumber`, `status`, `blocked`, `blockedNote`, `completedAt`, `updatedAt`, `projectId`, and `projectName`. The external number is null for tickets without one. Both project fields are null for unassigned tickets. Both request DTOs accept a nullable `projectId`, which the resource resolves and applies. An unknown project UUID returns 404 with `{ "message": "Project not found." }`. A null or omitted `projectId` requests unassignment on PUT. These assignment behaviors are covered by the API suite and packaged PostgreSQL exercise.

Deleting a ticket with logged time returns 409. Changing or clearing its project also returns 409. Edits that keep the same project are allowed. A numbered ticket whose last entry has been removed can move to another project if that project has no ticket with the same number. Clearing the project of a numbered ticket or moving it to a project where the number is already in use returns 409.

## Project API

The following endpoints are implemented, based on code inspection. Request and response bodies use JSON.

| Method | Path | Behavior |
| --- | --- | --- |
| GET | `/api/projects` | Return an array of `{ "id": "UUID", "name": "Project name" }`, including projects without tickets |
| POST | `/api/projects` | Create a project from `{ "name": "Project name" }`; return `{id, name}` with status 201 |
| PUT | `/api/projects/{id}` | Rename a project using `{ "name": "Project name" }`; return `{id, name}` with status 200 |
| DELETE | `/api/projects/{id}` | Delete a project and return status 204; missing projects return 404 |

Project names must be nonblank and at most 200 characters. Invalid names return 400; renaming or deleting a missing project returns 404 with `{ "message": "Project not found." }`. Deletion counts all assigned tickets, including older DONE tickets. Projects with assigned tickets return 409 with `Unassign this project's tickets before deleting it.` This behavior is verified by regression tests for open and older DONE assignments and by the packaged PostgreSQL smoke exercise. The database foreign key remains necessary for concurrent assignment/deletion races.

Deleting a project with logged time returns 409. The API checks for logged time before checking for assigned tickets. The API suite covers the case where a project has time entries and no tickets.

Project mutations accept successful 2xx responses, followed by a reload of the project catalog and tickets. Errors appear in the project dialog, preserving the submitted name for retry; names are sent unchanged for server-side validation. These frontend flows were verified with mocked API responses, not against a running backend.

Ticket POST and PUT requests include `projectId` as a UUID string or null. Null means unassigned. Every title, status, blocking, or assignment update sends the current project identifier unless the user explicitly changes it. The project filter supplies the default project in the create dialog. All projects and Unassigned default to no project. Changing the project after opening the dialog from a column saves that column’s choice across reloads. Reset filters saves All projects and resets the new-ticket project defaults to Unassigned; it preserves the project-management selection.

After ticket writes, the frontend reads `/api/tickets/{id}` to render the canonical GET response and verify the saved assignment. If the backend ignores the requested assignment, the UI reports the mismatch rather than showing an optimistic project label. A ticket moved outside the selected project view is hidden and announced. Project management and assignment require a successful project-catalog load; Refresh board retries a failed catalog request.

## Time entry API

The create and update request records validate submitted values in their constructors. Invalid values return HTTP 400 with a JSON `message` for the first failed check. Missing or null bodies return `Request body is required.` The resource also converts domain argument errors to HTTP 400. Version conflicts still return HTTP 409.

`GET /api/time-entries?start=2026-09-15T00:00:00Z&end=2026-09-16T00:00:00Z` lists the signed-in account's entries that overlap the requested window. Both bounds are required ISO 8601 timestamps with `Z` or an explicit UTC offset. Missing, invalid, equal, or reversed bounds return 400. The window includes its start and excludes its end. Entries that start before the window or end after it are returned with their original timestamps. Entries that only touch either boundary are excluded. Results are ordered by start time, then ID. A window with no matching entries returns an empty array. Time-entry responses, including create, update, and ticket history, include the linked ticket’s internal UUID as `ticketId` and its external number as `externalTicketNumber`. The external number is null for unticketed entries and tickets without a number.

`POST /api/time-entries` requires a signed-in account. Send `projectId`, `activityTitle`, `startTime`, and `endTime` as JSON. `description` is optional. Send `ticketId` to link an existing ticket, or `externalTicketNumber` to find or create one. Omit both to save an unticketed entry. Sending both returns 400. The project and any linked ticket must belong to the signed-in account, and the linked ticket must be assigned to that project. A successful request returns 201 with the saved entry, its UUID, and its version.

The external number is trimmed and uppercased before lookup within the selected project and account. When there is no match, the API creates a TODO ticket in the same transaction as the entry. It uses `newTicketTitle` if supplied and the activity title otherwise. When a matching ticket exists, the save preserves its title, status, and timestamps. API regression tests cover normalization and reuse, project scope, the default title, and rejection of requests containing both identifiers.

`PUT /api/time-entries/{id}` replaces the entry's editable fields. Send its current `version` along with `projectId`, `activityTitle`, `startTime`, and `endTime`. Include `description` and an existing `ticketId` to keep or change them. Omitting either field or sending it as null clears that field. The response is 200 with the saved entry and its current version. An edit that changes the entry advances the version.

`DELETE /api/time-entries/{id}?version={version}` removes the entry and returns 204. Both write endpoints return 409 for a stale version, 400 for a missing or invalid version, and 404 for an entry outside the signed-in account or one that no longer exists. Unlinking or deleting an entry preserves its ticket, even when it was the last entry.

A local check against the packaged app and a disposable PostgreSQL 14.24 database applied V5 and V6 and exercised both orders of a concurrent entry save and ticket deletion. When the save won, it returned 201, deletion returned 409, and both rows remained. When deletion won, it returned 204, the save returned 404, and neither row remained.

A separate check on PostgreSQL 14.24 paused the first insert for a new external number and confirmed that a second save waited for the project lock. Both requests returned 201 with different entry IDs and the same ticket ID. The database held one ticket and two entries, and the ticket kept the title from the first request.

On the packaged app with PostgreSQL 14.24, two concurrent edits using the same version returned 200 and 409. The winning edit remained stored. Deleting with the stale version returned 409, and deleting with the new version returned 204.

## Build and test

```sh
./mvnw test -DargLine=
./mvnw --batch-mode verify -DargLine=
```

The Java suite has 73 tests: 11 authentication/security API tests, 18 ticket API tests, four ticket lookup and listing tests, 12 project/assignment API tests, two logged-time conflict tests, three numbered time entry tests, three time entry range tests, five time entry mutation tests, three ticket time tests, eight ticket-domain tests, and four legacy-ownership migration tests. All 73 passed with Java 21. The API tests use real registered accounts, sessions, and CSRF headers. Authentication coverage includes normalized/duplicate email, concurrent signup, validation, Argon2id storage, generic login failures, HttpOnly/SameSite cookie attributes, token hashing, exact fixed 30-day expiry with an injected clock, session-specific logout, invalid tokens, CSRF rejection, anonymous rejection, and cross-account reads, writes, lists, and assignment rejection.

Frontend browser checks are separate from Maven and use Node.js with an externally available Playwright installation and Chromium. No frontend package dependencies are added to the application. With Playwright available to Node:

```sh
node --test src/test/frontend/projects.test.cjs
```

To run the Timesheets browser flow, point it at a disposable local Workboard instance. The test creates a dedicated account and example entries.

```sh
WORKBOARD_TIMESHEETS_TEST_ORIGIN=http://localhost:8080 node --test src/test/frontend/timesheets.test.cjs src/test/frontend/calendar.test.cjs
```

If Playwright is installed elsewhere, set `NODE_PATH` to its containing `node_modules` directory. Set `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` to use an existing Chromium executable, or use Playwright's installed default browser. Optional `WORKBOARD_SCREENSHOT_DIR` captures desktop and mobile screenshots.

The 2026-10-19 frontend run passed 28 tests against an isolated static server and mocked API responses. The nine authentication checks cover session restoration before private requests, login, registration followed by login, rejected credentials and duplicate email, recovery after registration succeeds but login fails, expiry hiding and clearing the board and closing dialogs, logout failure/retry, session-service retry, account-scoped preferences, and the authentication layout at 320px. The request helper sends same-origin cookies and `X-Workboard-Request: 1` on modifying requests. No session credentials are stored in local storage. Desktop board and mobile login/signup screenshots were visually inspected. These checks do not verify backend cookies, CSRF enforcement, authorization, or the 30-day expiry.

Deployment tooling tests run with `python3 -m unittest discover -s deploy/tests -v`; all 15 passed locally on 2026-10-19. Actionlint accepted the updated Delivery workflow. The workflow builds on Java 21, runs the frontend tests with Node.js 24 and Playwright 1.62.1 outside the application, and exercises the packaged application against PostgreSQL 16. A restricted cookie file retains the first session across restart; the second exercise reuses that session and checks server-side logout revocation. Maven Failsafe integration tests remain disabled by default; the packaged smoke exercise is a separate workflow step.

Local packaged checks on PostgreSQL 14 on 2026-10-19 passed fresh V1/V2/V3 migration, Hibernate schema validation, restart with the original session, project/ticket operations, and session revocation. A live Chromium exercise against that application passed signup, automatic login, project/ticket creation, logout, restoration after login, and a separate account's empty board. PostgreSQL 16 remains covered by the workflow rather than this local run. A temporary nginx 1.28.0 HTTPS gateway passed configuration validation and live checks of Secure host cookies, public health denial, CSRF rejection, and login/signup rate limits including trailing-slash/matrix-parameter forms. The temporary certificate and listeners were local only; production certificate paths and the running server configuration were not validated. No production database reset or deployment was performed.

## Production configuration

The packaged application uses PostgreSQL and requires these environment variables:

| Variable | Purpose | Example |
| --- | --- | --- |
| `DB_JDBC_URL` | PostgreSQL JDBC connection URL | `jdbc:postgresql://localhost:5432/workboard` |
| `DB_USERNAME` | Database user | `workboard` |
| `DB_PASSWORD` | Database password | Your database password |

Provision the database and credentials, set those variables, then run the packaged application:

```sh
java -jar target/quarkus-app/quarkus-run.jar
```

Flyway runs migrations from `src/main/resources/db/migration` on production startup. Hibernate validates the resulting schema. The database user needs permission to apply migrations.

The health extension exposes `/q/health/ready` locally, including datasource readiness. The updated nginx configuration denies public access to `/q/`.

## Authentication and authorization

| Method | Path | Behavior |
| --- | --- | --- |
| POST | `/api/auth/register` | Validate email/password and create an account; 201, or 409 for an existing normalized email |
| POST | `/api/auth/login` | Verify credentials, create a session, and set its HttpOnly cookie; 200, or generic 401 |
| GET | `/api/auth/me` | Return `{id, email}` for the current session; otherwise 401 |
| POST | `/api/auth/logout` | Revoke the current session and expire its cookie; 204 |

Email is trimmed and lowercased consistently; no verification message is sent. Registration passwords must contain 15–128 Java characters and must not be blank; passwords are never trimmed. An email address is an unverified account identifier, not proof that the account owns a mailbox. Password recovery is not implemented.

Passwords use salted Argon2id (19 MiB memory, two iterations, parallelism one); verification reads the parameters from the encoded hash. Session credentials contain 32 random bytes; only their SHA-256 hashes are persisted. Server expiry is fixed at login plus 30 days, with no renewal during requests. Expired rows are rejected but are not automatically removed. Logout revokes only the current session. Changing credentials or revoking all sessions is not implemented.

Production defaults use the `__Host-workboard-session` cookie with Secure, HttpOnly, SameSite=Lax, Path=/, no Domain, and a 30-day Max-Age. The server expiry remains authoritative. Development/test use `workboard-session` without Secure for local HTTP. Configuration is in `application.properties`; production overrides use `APP_AUTH_COOKIE_NAME`, `APP_AUTH_COOKIE_SECURE`, and `APP_AUTH_ALLOWED_ORIGIN`. The default trusted production origin is `https://workboard.alexanderclaes.com`. Development derives its localhost origin from the HTTP port; using `127.0.0.1` instead requires an explicit matching origin override.

Every modifying API request must include both an exact trusted `Origin` and `X-Workboard-Request: 1`, including registration and login. This same-origin CSRF design requires keeping cross-origin credentialed access disabled. The frontend sends the custom header and same-origin cookies. Protected API responses of 401 clear/hide the board and prompt for login. Preferences are scoped by account ID, and no session credentials are stored in local storage.

Ticket/project resources require authentication and scope reads, writes, and assignment lookups to the authenticated account. Another account's resource returns 404. New REST endpoints without an explicit security annotation are denied by default. Owners are set by the server rather than request input.

`V3__create_users_and_sessions.sql` creates users/sessions and initially nullable ownership columns. The Flyway Java migration `db.migration.V4__assign_legacy_ownership` assigns existing unowned tickets/projects before enforcing NOT NULL on both columns. An empty database requires no bootstrap account. For a populated database, supply `WORKBOARD_LEGACY_OWNER_EMAIL`; creating that account additionally requires `WORKBOARD_LEGACY_OWNER_PASSWORD_HASH`, generated by the application's Argon2id hasher. The migration binds these values through JDBC prepared statements, never reads a plaintext password, preserves existing account passwords, and fails startup if required bootstrap configuration is missing. Remove the one-time bootstrap environment after successful migration. Take a backup before upgrading; no database reset is required.

V3 was corrected only after production inspection confirmed it had never applied successfully and had rolled back. Do not edit an already successful SQL migration or repair history just to bypass a checksum mismatch. A database where an older V3 has already succeeded needs an explicit reviewed migration/history reconciliation.

The tracked nginx configuration replaces the shared Basic gate with public assets/login/signup, application session authentication, per-IP login/signup throttling returning 429, and public `/q/` denial. Login permits an average five requests per minute with burst five; signup permits two per minute with burst two. Equivalent trailing-slash and matrix-parameter endpoint forms are covered. The backend remains bound to localhost. These gateway and privileged helper changes need administrative installation; editing the repository does not change the running server. See [deployment activation](deploy/README.md).

The repository also includes a JVM Dockerfile at `src/main/docker/Dockerfile.jvm`. The current droplet deployment uses the packaged application directly with Java 21 and systemd.

## Live deployment

The production board is hosted at https://workboard.alexanderclaes.com on the existing droplet, reached administratively through `ssh root@alexanderclaes.be`. Deployment configuration is tracked in `deploy/`; database credentials stay on the server. The separate deployment SSH key and HTTP smoke-test credentials are stored as encrypted GitHub production environment secrets.

| Component | Location or behavior |
| --- | --- |
| Application | `workboard.service`, running as the dedicated `workboard` system user with the `prod` profile |
| Releases | `/opt/workboard/releases/`, selected by the `/opt/workboard/current` symlink |
| Backend | `127.0.0.1:18083`, with an explicit hostname allowlist |
| Database | Dedicated PostgreSQL `workboard` database and login role |
| Database configuration | `/etc/workboard/workboard.env`, readable only by root and loaded by systemd |
| Public gateway | `/etc/nginx/sites-available/workboard.alexanderclaes.be` |
| Application login | Email/password accounts in PostgreSQL with Argon2id password hashes and session cookies |
| HTTPS | Let's Encrypt certificate with automatic renewal and an nginx reload hook; HTTP redirects to HTTPS |
| Backups | `workboard-backup.timer` runs daily around 03:20 UTC, retaining roughly 14 days of PostgreSQL dumps under `/var/backups/workboard` |

Backups are stored on the same droplet. They do not protect against losing the droplet or its disk; off-server backup storage is not configured.

The manual release procedure is to build with `./mvnw package -DargLine=`, upload the entire `target/quarkus-app/` directory into a new release directory, switch the `current` symlink, and restart `workboard.service`. Keep the previous release for rollback. Flyway runs on each startup; rolling back application files does not reverse database migrations.

The [GitHub Delivery workflow](.github/workflows/delivery.yml) automates checks on pull requests and deploys successful builds of `main`. GitHub and the droplet have been configured for this workflow. See [deployment setup and recovery](deploy/README.md) for the exact changes, credentials, branch rules, and rollback behavior. Deployment helper changes require a separate administrative installation; application deployments do not replace the privileged server tooling.

Inspect application logs with `journalctl -u workboard.service` and trigger a backup with `systemctl start workboard-backup.service`. The backup job checks that each dump has a readable archive directory; a full restore drill has not been performed.

Deployment verification on 2026-10-17: all 14 API tests passed during packaging. Live HTTPS checks confirmed anonymous requests are rejected for the frontend, assets, and API methods; authenticated assets match the workspace; ticket creation, updates, blocking, completion, and deletion work against PostgreSQL; and a temporary ticket survived a service restart before being removed. HTTP redirects to HTTPS, the backend port is not publicly reachable, and a database dump completed successfully. Development H2 data was not migrated. Browser rendering and interaction checks were not performed as part of deployment.

Local automation verification on 2026-10-18: the Java 21 build and all 14 API tests passed; eight deployment-tooling tests passed; Actionlint 1.7.12 accepted the workflow. Packaged API smoke checks passed against an isolated local PostgreSQL 14 database on first startup and restart, with one successful Flyway migration and no remaining smoke tickets. Administrative setup verified the GitHub environment and branch protection, the restricted deployment connection, and rejection of arbitrary SSH commands and corrupt uploads. PostgreSQL 16 checks and production deployment results are recorded in [GitHub Actions](https://github.com/lextoc/workboard/actions/workflows/delivery.yml).


The auth recovery migrations are now tracked in source: V3 adds nullable ownership, and V4 backfills legacy rows before enforcing NOT NULL. This reconciles normal deployment artifacts with the previously verified recovery build. No database reset is required.
