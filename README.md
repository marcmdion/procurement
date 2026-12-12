# Procurement Reference Suite

A private procurement reference app for phone and desktop.

## How it is built

- `index.html` is the source for everything: layout, styles, scripts and content.
- `npm run build` splits it in two:
  - `dist/` is a sign-in page with no reference content. It is hosted on Firebase Hosting.
  - `build/content.json` holds the content, one entry per topic. It is uploaded to Firestore.
- After a Google sign-in, the page reads the content from Firestore. The rules in
  `firestore.rules` let only the verified Google accounts in `allowed-users.json` read it.
- Signed-in devices keep a copy, so the app works offline after the first sign-in.
  Signing out removes that copy.

## Publishing

Every push to `main` runs `.github/workflows/deploy.yml`, which builds the site,
uploads the content and the allow list to Firestore, and deploys the page and rules.

It needs, in the GitHub repo settings:

- variable `FIREBASE_PROJECT_ID`: the Firebase project ID
- secret `FIREBASE_SERVICE_ACCOUNT`: a service account key with the roles
  Firebase Hosting Admin, Firebase Rules Admin and Cloud Datastore User

## Who can sign in

Edit `allowed-users.json` and push to `main`. Add real addresses only once the repo is private.
