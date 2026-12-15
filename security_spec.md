# Security Spec — Várzea Manager 27 (Multiplayer Firestore)

## 1. Data Invariants
1. A user profile at `/users/{userId}` can only be read, created, or updated by the verified authenticated user matching `userId`. `uid` and `createdAt` are immutable.
2. An online room at `/rooms/{roomCode}` requires a 6-character uppercase alphanumeric `roomCode`, a verified `hostUid == request.auth.uid` on creation, and a bounded `memberUids` array (`<= 8` entries).
3. Only authenticated verified users may read `/rooms/{roomCode}` by exact 6-character code to join; `list` queries are strictly locked to `request.auth.uid in resource.data.memberUids`.
4. Subcollections `/rooms/{roomCode}/squads/{bucketId}` and `/rooms/{roomCode}/live/{docId}` enforce Master Gate membership via `get(/databases/$(database)/documents/rooms/$(roomCode)).data.memberUids`.
5. Server timestamps (`request.time`) are strictly enforced on `createdAt` and `updatedAt` across all collections.

## 2. Dirty Dozen Adversarial Payloads (Must All Return PERMISSION_DENIED)
1. Unauthenticated write to `/rooms/AB12CD`.
2. Creating `/rooms/AB12CD` with `hostUid` set to another user's UID (Identity Spoofing).
3. Creating `/rooms/invalid_long_id_poison` (Path Variable Poisoning).
4. Creating `/rooms/AB12CD` with an injected ghost field `isAdmin: true` (Shadow Field).
5. Creating `/rooms/AB12CD` with `memberUids` size > 8 or missing creator UID.
6. Updating `/rooms/AB12CD` to mutate immutable `hostUid` or `createdAt`.
7. Updating `/rooms/AB12CD` with client-forged `updatedAt` timestamp instead of `request.time`.
8. Reading `/users/other_uid` by a non-owner user (PII/Profile Isolation).
9. Listing `/rooms` without a `memberUids` `array-contains` filter (Collection Scraping).
10. Writing to `/rooms/AB12CD/squads/BRASILEIRAO_A` by a user not in `memberUids` (Master Gate Bypass).
11. Writing to `/rooms/AB12CD/live/current` with a malformed non-map `commands` field (Value Poisoning).
12. Deleting `/rooms/AB12CD` by a non-host member.
