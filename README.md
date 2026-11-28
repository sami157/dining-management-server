# Dining Management Server

The backend API for the Dining Management application. It provides the Express API used by the [frontend](https://github.com/sami157/dining-management), verifies Firebase users, stores application data in MongoDB, and handles meal and financial calculations.

## Features

- Firebase ID-token authentication and role-based authorization
- User profiles, roles, activation status, and meal preferences
- Meal schedule generation and management
- Meal registration, cancellation, quantity updates, bulk registration, and comments
- Canonical meal registration and deregistration activity logs with manager/user visibility
- Deposits, expenses, member balances, and meal-rate calculations
- Monthly financial finalization and balance restoration when a finalization is undone
- Temporary administrator-created password recovery codes
- Opt-in next-day meal summary emails sent to each user's configured delivery address
- MongoDB indexes and database maintenance scripts

## Technology

- Node.js
- Express 5
- MongoDB Node.js driver
- Firebase Admin SDK
- Luxon and date-fns
- Nodemailer and React Email
- CommonJS modules

## Project structure

```text
.
├── config/       MongoDB and Firebase Admin configuration
├── middleware/   Firebase token and role middleware
├── modules/      Auth, users, managers, finance, and stats modules
├── scripts/      Index, backup, and data migration scripts
├── index.js      Express application entry point
└── reference.md  Detailed API integration reference
```

## API route groups

| Prefix | Purpose |
| --- | --- |
| `/users` | Profiles, roles, user management, and meal registrations |
| `/managers` | Meal schedule generation, updates, and registration reports |
| `/finance` | Deposits, expenses, balances, and monthly finalization |
| `/auth` | Administrator recovery-code creation and password recovery |
| `/stats` | Running meal-rate calculations |
| `/notifications` | Public next-day meal summary email trigger |

The health endpoint is `GET /` and returns a welcome message.

For the complete endpoint list, request formats, response shapes, roles, date formats, and meal deadlines, see [reference.md](./reference.md).

## Authentication

Authenticated requests must include a Firebase ID token:

```http
Authorization: Bearer <firebase_id_token>
Content-Type: application/json
```

The authentication middleware verifies the token, finds the corresponding active MongoDB user by email, attaches that user to `req.user`, and checks the required role when applicable.

Available roles are:

```text
admin, manager, member, moderator, staff, super_admin
```

Meal deadlines use the `Asia/Dhaka` timezone by default. A schedule can override the default deadline for an individual meal.

## Database

The server connects to MongoDB database `diningManagementDB` and uses these collections:

```text
users
mealSchedules
mealRegistrations
payments
deposits
expenses
memberBalances
monthlyFinalization
systemLogs
passwordRecoveryCodes
mealSummaryDeliveryAttempts
```

Monthly finalization calculates meal costs and the meal rate, applies mosque fees, updates member balances, and stores an audit record. Finalization requires an open month and uses a MongoDB transaction. The undo endpoint restores the recorded previous balances and removes the finalization record, provided no later month has already been finalized.

## Prerequisites

- Node.js 20.19.0 or newer
- npm
- A MongoDB deployment
- A Firebase project with a service account

## Environment variables

Create a `.env` file in this directory:

```env
PORT=5000
MONGODB_URI=your-mongodb-connection-string
FB_SERVICE_KEY=base64-encoded-firebase-service-account-json
SMTP_HOST=gmail
SMTP_USER=your-gmail-address
SMTP_PASS=your-gmail-app-password
SMTP_FROM_NAME="Township Dining App"
```

`FB_SERVICE_KEY` must contain the Base64-encoded JSON service-account credentials expected by `config/firebaseAdmin.js`. Email delivery currently supports Gmail: set `SMTP_HOST=gmail`, which Nodemailer maps to its Gmail service preset. `SMTP_USER` is the authenticated Gmail address and sender address, `SMTP_PASS` is its App Password, and `SMTP_FROM_NAME` is the display name. These four values are sufficient; no port, security mode, or separate From address is needed. Gmail App Passwords require 2-Step Verification, and Gmail may block sign-ins from unusual server locations. Keep `.env` and `key.json` private; both are excluded by `.gitignore`.

## Getting started

Install dependencies and start the API:

```bash
npm install
node index.js
```

For development with automatic restarts:

```bash
npx nodemon index.js
```

By default, the server listens on `http://localhost:5000`.

## Available scripts

Run the built-in Node.js test suite:

```bash
npm test
```

Use `node index.js` or `npx nodemon index.js` to run the server locally.

## Maintenance scripts

The `scripts/` directory contains utilities for:

- Creating MongoDB indexes
- Backing up the current database
- Backfilling user activation fields
- Backfilling finalized-month registration data

Review each script before running it against a production database.

## Deployment

The included `vercel.json` configures the server as a Vercel Node function using `index.js`. Deploy on Node.js 20.19.0 or newer and configure `PORT`, `MONGODB_URI`, `FB_SERVICE_KEY`, and all SMTP variables as deployment environment variables. SMTP credentials must be supplied before the email endpoint can send.

## Related frontend

The frontend is a React/Vite application that consumes this API. Its local development project is located alongside this server, and its README contains the frontend setup and route overview.
