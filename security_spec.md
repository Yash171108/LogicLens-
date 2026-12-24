# LogicLens Firestore Security Specification

## 1. Data Invariants
1. A `/users/{uid}` document can only be created or read by the matching authenticated owner (`request.auth.uid == uid`) or a verified admin.
2. Self-assigned admin privilege escalation is forbidden: a non-admin creating `/users/{uid}` MUST set `role == 'student'`, and `role`, `uid`, `email`, and `createdAt` are immutable on update.
3. PII (`email`) inside `/users/{uid}` is never exposed to other students — `allow list` on `/users` is strictly restricted to verified admins.
4. Per-question drafts under `/users/{uid}/drafts/{questionId}` require `ownerId == uid` and `questionId == {questionId}` with strict size caps (`code <= 20000` chars).
5. Admin privileges require either the verified runtime bootstrap email (`26l274@psgitech.ac.in` with `email_verified == true`) or a document in `/admins/{request.auth.uid}`.
6. Only verified admins may write, edit, or delete `/chapters/{chapterId}`, `/questions/{questionId}`, or `/admins/{uid}`.
7. All document IDs are validated with `isValidId(id)` (`^[a-zA-Z0-9_\-]+$`, max 128 chars) on single-doc operations.
8. Timestamps (`createdAt`, `updatedAt`, `lastActive`, `grantedAt`) must equal `request.time`.

## 2. "Dirty Dozen" Adversarial Payloads (All Must Return `PERMISSION_DENIED`)
1. **Self-Admin Escalation on Create**: Student creates `/users/{uid}` with `role: "admin"`.
2. **Role Tampering on Update**: Student updates `/users/{uid}` setting `role: "admin"`.
3. **Cross-User PII Read**: Student A runs `get` on `/users/{studentBUid}`.
4. **Blanket User List Scraping**: Student A runs `list` on `/users`.
5. **Shadow Ghost Field Injection**: Student updates `/users/{uid}` adding `{ isVerified: true }`.
6. **Spoofed Unverified Admin Email**: Unverified token (`email_verified: false`) with email `26l274@psgitech.ac.in` tries to write `/chapters/ch1`.
7. **Client Timestamp Forgery**: Student creates `/users/{uid}` with `createdAt: "2020-01-01T00:00:00Z"`.
8. **Cross-User Draft Hijack**: Student A writes `/users/{studentBUid}/drafts/sm-1` with `ownerId: studentAUid`.
9. **Oversized Draft Code Bomb**: Student writes `/users/{uid}/drafts/sm-1` with `code` length 50000.
10. **Path ID Poisoning**: Client writes `/questions/../../bad$id` with invalid characters.
11. **Student Creating Curriculum Question**: Non-admin creates `/questions/q-hack`.
12. **Unbounded Solved Array**: Student updates `/users/{uid}` with `solvedIds` array of 500 items.
