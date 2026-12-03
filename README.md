# Pay Lesotho FIS — single Vercel project

The original React interface and Express/Mongoose routes are retained. The API now runs as a Vercel function, not a separately hosted server. Payments remain simulations. Existing MongoDB collections and accounts are reused if you supply the same database URI.

## Run locally (Node.js 22)
1. Copy `.env.example` to `.env` and set `MONGODB_URI` to your existing Atlas connection string, including the database name.
2. Run `npm install` and then `npm run dev`. Open the URL Vite prints. Both UI and API use the same port.
3. If the database has no IT administrator, run `npm run create-admin` in an interactive terminal. Existing accounts do not need to be recreated.

## Deploy
1. Extract the ZIP and open the folder containing `package.json`. Push its contents to a new GitHub repository. Never commit `.env` or `node_modules`.
2. In Vercel, Add New > Project and import that repository. Select Vite, root directory `.` (the directory containing package.json), Node.js 22, build `npm run build`, output `dist`.
3. Add `MONGODB_URI` under Environment Variables for Production (and Preview if needed). Use the same Atlas URI as before. Do not prefix it with VITE_.
4. In Atlas Network Access, permit the deployment's outbound IPs if available. Vercel shared egress can require 0.0.0.0/0; if used for a classroom demo, use a dedicated least-privilege database user, strong credentials and remove the broad rule when no longer needed. Atlas must support transactions (replica set).
5. Deploy. Use the resulting Vercel URL. No Render service or frontend URL environment variable is required.

## Verification after deployment
Sign in with an existing account, check dashboard/charts and balance sheet years, post a test transaction, verify it in Atlas, test customer signup and simulated payment, and check IT user management with the appropriate role. Use a test database if possible. Check Vercel function logs if the API returns 503. Rotate any database password previously committed or shared. The original in-memory rate limits are per function instance, not distributed; this is a classroom prototype, not a production payment system.

Dependency installation and live database access were not verified in the conversion environment. npm install generates a fresh lockfile; commit it after successful installation.
