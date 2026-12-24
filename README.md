# Proof of Impact

A certificate for a real milestone, with a human story behind it.

An organisation records a milestone, such as a finished workshop, as a certificate in a public record. The founder of the workshop adds a voice message, a clip or photo, and one sentence. Anyone with the link or QR code can read the story and check the record. Every person in the story is marked public or private.

The record is kept on **Sepolia, a test network of Ethereum**. Test money has no value, and nobody guarantees how long the network runs.

| | |
| --- | --- |
| ![Start page with an invented example](docs/screenshots/home.png) | ![Public page of a certificate with a hidden video](docs/screenshots/story.png) |
| ![The admin checks everything before issuing](docs/screenshots/admin-check.png) | ![Hand-over with an invented password](docs/screenshots/admin-handoff.png) |
| ![The founder records a voice message](docs/screenshots/founder-voice.png) | ![The founder chooses who is public](docs/screenshots/founder-consent.png) |

All names, certificates, passwords and codes in these pictures are invented.

## What the certificate proves, and what it does not

| It proves | It does not prove |
| --- | --- |
| Which wallet wrote the record, and when | That the milestone really happened |
| That region, date, goal and coverage were not changed afterwards | That the video or the sentence is true |
| That the fingerprint of the workshop photo in our notes is the recorded one | Who is standing behind the wallet, or that nobody swapped the picture itself |
| Whether the issuer has revoked it | |

The voice, the clip, the sentence and the names are **not** in the public record, and neither is a fingerprint of them. The certificate exists before the story does, so its `mediaHash` field is empty.

## How it works

1. **Issue.** The admin enters region, goal, date and, if wanted, coverage and a workshop photo. The server blurs the photo before it stores it. The original is not kept. The server writes the record and waits for two confirmations.
2. **Hand over.** The admin gets a link and a password for the founder, and a QR code for donors. The password is shown once and stays valid until the admin makes a new one.
3. **Tell the story.** The founder adds a voice message (3 to 30 seconds), a clip or a photo, one sentence, and the people who can be seen or heard. The founder asks each person and chooses public or private for them. There is no default.
4. **Check.** Visitors see the story and a check of the public record that is at most 30 seconds old.
5. **Change.** The founder can change a choice or delete the story at any time.

### States of a certificate

| State | Meaning |
| --- | --- |
| Verified | The record exists, uses our format, was signed by our wallet and is not revoked |
| Revoked | The issuer took it back |
| Not found | The public record does not know it |
| Not ours | Somebody else wrote this record, or it has another format |
| Could not check | The network did not answer. This says nothing about the certificate |

Visitors see the values from the public record. If the server's own notes differ, the page warns.

## Privacy rules

- If one person is private, the video can be watched only with the founder's login. The server checks this on every request for the video.
- A private person's name is never sent to visitors. The sentence is hidden too when it names a private person, or when everybody is private. A role that names a private person is left out.
- The search for names is a help, not a guarantee. It knows endings, accents and hidden characters, but no nicknames and no other spellings. It does not look into the names of other people, such as "Mother of Lina". The founder must read the check page.
- The original voice and clip are never public. They have no address.
- Faces in the video are **not** blurred. Only the workshop photo is, so strongly that faces are hard to recognise. If one face fills the photo, somebody who knows the person could still guess.
- Deleting a story deletes its files. If a file cannot be deleted, the server keeps trying.
- A video somebody already saved or recorded cannot be taken back.
- The API gives visitors the same answer for a hidden and a failed video. If the sentence is missing too, a visitor can guess that somebody is private.

## Design of the code

- `backend/src/services/chain.service.ts` is the only file that talks to the blockchain. The story services never import it. A test checks this.
- `consentPublic` has no default value, in the database and in the forms.
- An issue is saved before anything is sent, together with the signed transaction. After a timeout the server looks up what happened to exactly this transaction. It never signs a second one before it knows.
- The founder pages work without the blockchain.

```
backend/   Express, TypeScript, Prisma, PostgreSQL, ethers, Cloudinary, ffmpeg
frontend/  React, Vite, TanStack Query, React Router, Tailwind CSS
data/      Product specification
```

## Run it on your computer

You need Node 22, PostgreSQL and ffmpeg.

```bash
cd backend
npm ci
cp .env.example .env
npx prisma migrate deploy
npm run dev
```

```bash
cd frontend
npm ci
npm run dev
```

The website opens on http://localhost:5173. The admin page is `/admin/issue`.

To work without the real network and without Cloudinary, start the local stand-ins with `npm run dev:fakes` in `backend`. The command prints the settings to use in `.env`.

### Tests

```bash
cd backend && npm run typecheck && npm test
```

```bash
cd frontend && npm run typecheck && npm test && npm run build:local
```

The backend tests need a local PostgreSQL. They create their own databases and refuse any address that is not local or whose name does not contain "test". Set `TEST_DATABASE_URL` if yours differs from the default. The tests never use the real network or Cloudinary.

`npm run build` in `frontend` reads `.env.production`, which points to the **live** server. Use `npm run build:local` for local checks.

## Settings

`backend/.env.example` and `frontend/.env.example` explain every setting. The server checks its settings at start and names what is missing.

The address of the website for search engines and link previews is `VITE_SITE_URL` in `frontend/.env.production`. If you move the website, change it there.

`npm run eas:register-schema` registers the record format once and prints `EAS_SCHEMA_UID`. Do not change the format afterwards. Existing certificates depend on it.

## API

All paths start with `/api/v1`. Every answer has the form `{ statusCode, success, message, data }`.

| Who | Request | What |
| --- | --- | --- |
| Everyone | `GET /story/:id` | Certificate and the public part of the story |
| Everyone | `GET /story/:id/proof` | Check of the public record, at most 30 seconds old |
| Everyone | `GET /story/:id/clip` | The video, only while everybody in it is public |
| Founder | `POST /auth/founder-login` | Certificate ID and password for a login of one hour |
| Founder | `GET POST DELETE /certificates/:id/story` | Read, add, delete the story |
| Founder | `GET /certificates/:id/story/clip` | Private preview |
| Founder | `POST /certificates/:id/story/video` | Make a failed video again |
| Founder | `PATCH /certificates/:id/consent` | Change who is public |
| Admin | `GET /admin/overview` | Unfinished issues and issued certificates |
| Admin | `POST /admin/certificates` | Issue. The same `issueId` never issues twice |
| Admin | `POST /admin/issues/:issueId/check` | Ask how far an issue is |
| Admin | `POST /admin/certificates/:id/password` | New founder password. Ends old logins |

## Search engines and link previews

The build writes three pages. `index.html` is the start page with its full text. `app.html` is an empty page for `/story`, `/upload` and `/admin`. It says "noindex" and has one general preview, the same for every link, so no name, face or story reaches a search engine or a chat preview. `404.html` answers unknown addresses. `frontend/src/prerender.tsx` decides what stands in them.

The preview picture and the icons are made with `node scripts/pictures.mjs` in `frontend`. That script needs Playwright, which is not installed with the project.

## Deployment

The backend runs on Render, the frontend on Vercel. Release both together, backend first.

**Backend** (root directory `backend`): build `npm ci && npm run build`, start `npm start`. ffmpeg must be installed. `STORAGE_LOCAL_DIR` must be on a persistent disk, or stories are lost with every deploy.

Set `TRUST_PROXY_HOPS` to the number of proxies in front of the server. With 0 behind a proxy, all visitors share one login limit, and a stranger can block every founder and the admin. After the release open `/admin/issue`. Under the list stands the address the server sees. It must be your own internet address. If not, raise or lower the number.

**Frontend** (root directory `frontend`): build `npm run build`, output `dist`. `vercel.json` holds the addresses and headers.

One address for both also works: build the frontend, then start the backend. It serves `frontend/dist` with the same rules.

### Database

Back up first. A database that was created before there were migrations needs the baseline marked **once**:

```bash
npx prisma migrate resolve --applied 0_baseline
```

Then, now and for every later release:

```bash
npx prisma migrate deploy
```

A new, empty database needs only the second command. The migrations only add tables and columns, so the previous version of the server keeps working on the new database.

### Files without a story

Older versions could leave files behind. `npm run media:orphans` lists them. `npm run media:orphans -- --delete` deletes them.
