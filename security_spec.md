# PhotoSelect Pro — Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Strict Photographer Isolation**: All private collections (`photographers`, `clients`, `driveConnections`, `driveFolders`, `projects`, `notifications`) are readable and writable ONLY by the verified photographer whose `request.auth.uid` matches the owner field (`uid` or `photographerId`).
2. **PII Separation**: Client email, client phone, photographer phone, and studio address reside strictly in `/projects` and `/photographers` — NEVER in `/galleries/{galleryToken}`.
3. **Unguessable Token Access without Enumeration**: `/galleries/{galleryToken}` forbids `list` globally (`allow list: if false`). Unauthenticated clients may only `get` a gallery or list its `photos` subcollection when holding the exact high-entropy `galleryToken` AND `gallery.isEnabled == true`.
4. **Locked Gallery Immutability**: Once `gallery.isLocked == true` (after final submission) or `gallery.isEnabled == false`, unauthenticated clients CANNOT mutate photo states, gallery counts, or create new submissions. Only the photographer owner may reopen a gallery.
5. **Selection Limit Enforcement**: Unauthenticated clients cannot set `selectedCount` above `selectionLimit` unless `allowExtraSelections == true`.
6. **Immutable Snapshots & Audit Logs**: `submissions` and `activities` are append-only (`update` and `delete` strictly denied).
7. **Zero OAuth Token Storage**: Google Drive OAuth access tokens are held exclusively in browser memory and never written to Firestore.

## 2. The Dirty Dozen Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated PII Read**: `GET /photographers/{otherUid}` without auth -> DENIED.
2. **Cross-Tenant Project Read**: Authenticated photographer B attempts `GET /projects/{projectOwnedByA}` -> DENIED.
3. **Gallery Enumeration Attack**: Any user attempts `LIST /galleries` -> DENIED.
4. **Shadow Field Injection on Profile**: Owner sends `{ ...validProfile, isAdmin: true }` -> DENIED via `keys().hasOnly(...)`.
5. **Unverified Email Write**: Authenticated user with `email_verified: false` tries to create `/projects/{id}` -> DENIED.
6. **Client Mutating Locked Gallery**: Unauthenticated client tries to update `state` on `/galleries/{token}/photos/{photoId}` when parent gallery has `isLocked: true` -> DENIED.
7. **Client Tampering with Selection Limit**: Client attempts to update `selectionLimit: 9999` on `/galleries/{token}` -> DENIED via `affectedKeys().hasOnly(...)`.
8. **Client Exceeding Selection Limit**: Client attempts to update `selectedCount: 201` when `selectionLimit: 200` and `allowExtraSelections: false` -> DENIED.
9. **Client Deleting Photos**: Unauthenticated client attempts `DELETE /galleries/{token}/photos/{photoId}` -> DENIED.
10. **Submission Tampering**: Anyone attempts `UPDATE /galleries/{token}/submissions/{subId}` -> DENIED (immutable).
11. **Oversized ID Poisoning**: Creating `/projects/` with a 500-character ID or invalid characters -> DENIED via `isValidId()`.
12. **Fake Notification Spoofing**: Client creates notification for a non-existent `galleryToken` or wrong `photographerId` -> DENIED via parent gallery `get()` verification.
