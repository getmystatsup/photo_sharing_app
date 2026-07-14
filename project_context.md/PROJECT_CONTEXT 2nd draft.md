# Project Context: Cloud Photo Sharing App

## What this is

A photo-sharing app that lets people upload and share photos with friends without
using local device storage. Photos live entirely in the cloud. Three core priorities
drive every design decision:

1. **Simplicity** — must be usable by older adults with minimal tech experience.
2. **Security** — photos are private by default and protected against unauthorized access.
3. **Zero-access / end-to-end encryption (E2EE)** — photos are encrypted on the
   user's device before upload. The company itself has no technical ability to
   view, decrypt, or hand over readable photos, even if compelled to. Same
   promise WhatsApp and Signal make: "not even we can see your content."
   This must be true architecturally, not just a marketing claim, and it should
   be stated plainly in the UI (see "UI trust messaging" below).

---

## Architecture overview

```
Client app (mobile + web)
  - encrypts photo locally BEFORE upload
  - holds the only copies of decryption keys
        |
        v
Backend API (business logic, permissions, key routing)
        |
   -----------------------------
   |            |              |
   v            v              v
Auth service  Database     Object storage --> CDN --> Viewer
(login/2FA)   (Postgres:   (encrypted blobs only —      (decrypts locally
              metadata +    server can't read them)       with its own key)
              wrapped keys,
              never plaintext
              keys)
```

- The client **never** talks directly to storage with permanent credentials.
- All permission checks happen server-side, never trusted from the client.
- Photos are encrypted **on-device** before they ever leave the client — the
  backend and storage only ever hold ciphertext. The server routes and stores
  encrypted key material but never has the key needed to decrypt a photo itself.

---

## Tech stack

| Layer | Choice | Notes |
|---|---|---|
| Frontend | React Native (+ web) | One codebase for iOS, Android, web |
| Backend | Node.js (Fastify/Express) or Python (FastAPI) | REST or GraphQL API |
| Database | PostgreSQL | Users, albums, shares, metadata |
| Object storage | AWS S3 / Google Cloud Storage / Cloudflare R2 | Actual photo files |
| Auth | Firebase Auth / AWS Cognito / Auth0 / Clerk | Don't roll our own auth |
| CDN | CloudFront / Cloudflare | Fast, cached delivery of *encrypted* blobs |
| Hosting (MVP) | Render / Railway / Fly.io | Simple managed hosting to start |
| Client-side crypto | libsodium / WebCrypto API / Signal's libsignal patterns | Runs on-device; server never sees keys |

---

## Core data model (draft)

```
users
  id (uuid, pk)
  email
  display_name
  created_at

albums
  id (uuid, pk)
  owner_id (fk -> users.id)
  title
  created_at

photos
  id (uuid, pk)
  album_id (fk -> albums.id)
  uploader_id (fk -> users.id)
  storage_key        -- path/key in object storage, not a public URL
  original_filename
  uploaded_at
  file_size
  content_type

album_shares
  id (uuid, pk)
  album_id (fk -> albums.id)
  shared_with_user_id (fk -> users.id)
  permission          -- 'view' | 'edit'
  created_at

user_keys
  user_id (fk -> users.id, pk)
  public_key           -- used by others to wrap keys for this user
  encrypted_private_key -- private key, encrypted with a key derived from
                        -- the user's password/passphrase; server stores it
                        -- but cannot decrypt it (zero-knowledge)
  created_at

photo_keys
  id (uuid, pk)
  photo_id (fk -> photos.id)
  recipient_user_id (fk -> users.id)
  wrapped_key          -- the photo's one-time symmetric key, encrypted
                        -- ("wrapped") with recipient_user_id's public key
  created_at
```

**Why `photo_keys` exists**: every photo is encrypted once with a random
one-time symmetric key. That key then gets "wrapped" (re-encrypted) separately
for each person who should have access, using their public key. Sharing a
photo with a new person means wrapping the same symmetric key with *their*
public key and adding a row — not re-encrypting the photo itself. The server
stores these wrapped keys but can never unwrap them, since unwrapping requires
a private key the server never has in plaintext.

---

## Upload / download flow (critical security pattern — now end-to-end encrypted)

**Upload:**
1. Client generates a random one-time symmetric key for this photo (e.g. AES-256-GCM).
2. Client encrypts the photo **locally, on-device**, using that key.
3. Client wraps (encrypts) the symmetric key with the public key of every person
   who should have access (initially, just the owner).
4. Client calls backend `/photos/upload-url`; backend verifies the user is
   authenticated and authorized for the target album.
5. Backend generates a short-lived, single-use presigned URL from the storage
   provider (expires in minutes).
6. Client uploads the **encrypted blob** directly to object storage using that
   URL — the backend never sees the raw file, and never could even if it wanted to.
7. Client sends the wrapped key(s) to the backend, which stores them in
   `photo_keys`. Backend stores metadata in `photos`.

**Download / viewing:**
1. Backend checks the requester has permission (row exists in `album_shares`
   or they're the owner) and issues a short-lived presigned GET URL / CDN-signed URL.
2. Client downloads the encrypted blob and its wrapped key from `photo_keys`.
3. Client unwraps the symmetric key using their own private key (held only on
   their device, decrypted locally using their password-derived key).
4. Client decrypts the photo **locally** and displays it.

**Sharing with a new person:**
1. Client fetches the new recipient's public key from the backend.
2. Client unwraps the photo's symmetric key with the owner's own private key
   (already has it locally), then re-wraps that same symmetric key with the
   new recipient's public key.
3. Client sends the new wrapped key to the backend as a new `photo_keys` row.
4. The photo itself is never re-encrypted or re-uploaded — only a new wrapped
   key is added.

**Never** issue permanent public URLs to private photos. **Never** give the client
raw cloud storage credentials. **Never** let the server hold a usable private
key or an unwrapped symmetric key — if it can decrypt, the "we can't see your
photos" claim is false.

---

## Security requirements

- HTTPS everywhere, no exceptions.
- **End-to-end encryption**: photos are encrypted on-device before upload;
  server and storage only ever hold ciphertext and wrapped keys.
- **Zero-knowledge key storage**: private keys are stored encrypted with a
  key derived from the user's password/passphrase — the server stores the
  encrypted blob but can never derive the password, so it can never unlock it.
- Authentication via a managed provider — no custom password storage for login,
  but note: the E2EE key-derivation step above is separate from login auth and
  must be implemented deliberately (see trade-offs below).
- Optional 2FA (important: older users are common scam targets).
- Every read/write endpoint re-checks authorization server-side, even if the
  client believes the user has access.
- Presigned URLs expire quickly (minutes, not hours).
- Rate limiting on auth and upload endpoints.
- Audit logging for sharing/permission changes (metadata only — logs can
  record *that* a share happened, never the photo content).
- No secrets or API keys committed to the repo — use environment variables /
  a secrets manager.

---

## UI trust messaging

Because "we can't see your photos" is an architectural fact here (not just
copy), it should be surfaced directly in the product, e.g.:

- Onboarding screen: "Your photos are encrypted on your device before they're
  ever uploaded. Not even we can view them."
- Settings / About / Security page: a short plain-language explanation of
  end-to-end encryption, similar to WhatsApp's "Messages and calls are
  end-to-end encrypted" banner.
- Small lock icon or badge on shared albums indicating encrypted status.
- **Important**: only ship this messaging once the architecture actually
  guarantees it. A false "we can't see your data" claim is a serious legal
  and trust liability (FTC-type deceptive practices exposure) — the
  engineering has to match the marketing exactly.

---

## Honest trade-offs of true E2EE (read before committing)

E2EE is the right call for the "no one but us can see it" promise, but it
changes what's possible elsewhere in the product. Worth deciding on
deliberately, not discovering later:

- **Password/account recovery gets harder.** If a user forgets their password
  and there's no separate key-backup mechanism, their encrypted photos are
  unrecoverable by design — that's the same trade-off Signal/WhatsApp make.
  Decide early: do you offer an optional encrypted cloud key backup (user sets
  a recovery phrase), accepting that as a slight weakening of pure E2EE, or do
  you accept "lose your password, lose your photos"?
- **No server-side thumbnails/previews for free.** Generating thumbnails
  normally happens server-side; under E2EE the client must generate and
  encrypt thumbnails too.
- **No server-side content moderation or CSAM scanning** in the traditional
  sense, since the server can't see content. This is a real product/legal
  consideration for any photo-sharing app and worth researching (e.g.
  client-side scanning approaches) before launch.
- **Multi-device support is harder.** Each new device needs a way to get the
  user's private key securely (e.g. QR-code pairing with an existing logged-in
  device, like Signal does) rather than just logging in with a password.
- **Search and server-side features are limited** — full-text search,
  auto-tagging, etc. either can't run server-side or need separate
  privacy-preserving approaches.

None of these are blockers — they're the same trade-offs WhatsApp/Signal
made — but they should be explicit decisions, not surprises during build.

---

## UX requirements (older-user friendly)

- Large tap targets, high-contrast text, minimal steps per task.
- Plain language, no technical jargon in the UI ("Share" not "Sync").
- Background auto-upload so users never wonder "did this save?"
- One clear primary action per screen.
- Avoid nested menus or hidden gestures.

---

## Build order / milestones

1. Backend skeleton: user accounts + auth integration.
2. Storage pipeline: presigned upload/download flow end-to-end.
3. Core frontend: sign up, log in, view own photos, upload a photo.
4. Sharing: create albums, invite friends, enforce permissions.
5. Accessibility polish: test with real older users, simplify based on feedback.
6. Security hardening: rate limiting, audit logs, dependency review, pen test
   if budget allows.

**MVP definition**: a user can sign up, upload a photo (stored securely in the
cloud, not on-device), and view it back — before sharing features are added.

---

## Open decisions to revisit

- REST vs GraphQL for the API.
- Which auth provider (Firebase / Cognito / Auth0 / Clerk).
- Which cloud storage provider (S3 / GCS / R2) — affects pricing and CDN pairing.
- **Key recovery strategy**: optional encrypted backup / recovery phrase vs.
  strict "lose password, lose photos."
- **Multi-device key sync**: QR-pairing a new device to an existing one
  (Signal-style) vs. simpler but weaker approaches.
- Content moderation approach given the server can't see photo content.
- Push notifications for "your friend shared photos with you."
- Video support in addition to photos (larger files, may need transcoding,
  and client-side encryption of video streams is more complex than stills).
