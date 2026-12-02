# Airlux frontend

Airlux is a team-created application in [Trivon](https://github.com/trivon-21). Git history preserves contributors' authorship.

## Development
Use Node 24 (`nvm install && nvm use`) and npm 11 (`npm install -g npm@11.21.2`), then `npm ci`. Work on feature branches from `dev`; send reviewed changes to `dev`, with verified releases to `main`.

Run `npm start` for the Angular server on port 4200; the development proxy sends `/api` to localhost:5000. Run `npm run build` and `npm test -- --watch=false --browsers=ChromeHeadless` for verification.

For local Google sign-in, set `AIRLUX_FIREBASE_WEB_CONFIG` in `.env` using the format in `.env.example` and point the backend at the same Firebase project. Add `localhost` to the Firebase project's authorized domains.

## Hosting
GitHub Actions deploys `dev` to the `airlux-demo` Cloudflare Worker after the build, unit tests, and browser tests pass. Cloudflare serves `dist/frontend/browser` with Angular route fallback. Set `AIRLUX_API_URL` to the HTTPS backend base ending in `/api` and `CLOUDFLARE_ACCOUNT_ID` to the target account ID as repository variables. Store `CLOUDFLARE_API_TOKEN` as a repository secret.

### Firebase Authentication

1. Create a project in the Google account that will manage Airlux, then register a Web app under Project settings → Your apps. [Firebase project setup](https://firebase.google.com/docs/web/setup)
2. Enable Google in Authentication → Sign-in method and select a project support email. Add `airlux-demo.airlux-trivon.workers.dev` under Authentication → Settings → Authorized domains. Add any future frontend hostname there as well. [Google sign-in setup](https://firebase.google.com/docs/auth/web/google-signin)
3. In the frontend GitHub repository, open Settings → Secrets and variables → Actions → Variables. Set `AIRLUX_FIREBASE_WEB_CONFIG` to the Web app configuration as JSON. Copy `apiKey`, `authDomain`, `projectId`, and `appId` from Firebase with double-quoted keys and values. The deploy build requires these fields.
4. Configure the backend with an Admin service account from the same project, then deploy the frontend. Test Google on both signup and login with a customer account. For phone signup, also enable Phone, allow Sri Lanka in the SMS region policy, and configure billing before testing SMS delivery. [Firebase phone setup](https://firebase.google.com/docs/auth/web/phone-auth)

## Spartan pilot and checks
The dispatch/logistics screen uses generated Spartan 1.9.0 button, input, badge, and dialog components on Angular 22 / Tailwind 4. Other working portals remain available with their existing UI. The Vega stylesheet is limited to installed components; shared legacy variables remain during migration. The inventory shell has responsive mobile navigation.

Run `npm run test:browser` after `npx playwright install chromium`. For an existing Chrome installation, use `CHROME_BIN=/usr/bin/google-chrome npm run test:browser`. Browser tests use synthetic HTTP fixtures; real backend dispatch transitions were checked separately against disposable MongoDB.

[Desktop preview](docs/assets/dispatch-desktop.png) · [Dialog preview](docs/assets/dispatch-dialog.png) · [Mobile preview](docs/assets/dispatch-mobile.png)

The API build setting routes maintenance, finance, and inspection services as well as the shared API service. `npm run build:deploy` requires an HTTPS API URL ending in `/api`. Normal local builds default to the development proxy path. Rebuild and redeploy the frontend when the API URL changes.
