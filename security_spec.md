# V-Enhance Security Specification

## 1. Data Invariants
1. **Owner Isolation**: All user profiles, linked social media channels, video projects, AI short clips, and export records are strictly scoped under `/users/{userId}` and readable/writable only by the verified owner (`request.auth.uid == userId && request.auth.token.email_verified == true`).
2. **Identity Integrity**: Every child document (`channels`, `projects`, `clips`, `exports`) must store `ownerId == request.auth.uid`, and `ownerId` and `id` and `createdAt` are immutable after creation.
3. **Parent Integrity**: A `ConnectedChannel`, `VideoProject`, or `ExportRecord` cannot be created unless the parent `/users/{userId}` document exists. An `AiShortClip` cannot be created unless the parent `/users/{userId}/projects/{projectId}` document exists and belongs to `request.auth.uid`.
4. **Strict Field Allowlisting**: Every create enforces `keys().hasAll(...)` and `keys().hasOnly(...)` matching `firebase-blueprint.json`. Every update begins with `isValid[Entity](incoming())` and restricts mutated keys with `affectedKeys().hasOnly(...)`.
5. **Temporal Integrity**: `createdAt` must equal `request.time` on create; `updatedAt` must equal `request.time` on update.
6. **Terminal Export State**: Once an `ExportRecord` reaches `status == 'downloaded'`, no further updates are permitted.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Profile Read**: Read `/users/user_1` with `auth: null` -> `PERMISSION_DENIED`.
2. **Cross-Tenant Channel Read**: Read `/users/user_1/channels/ch_1` signed in as `user_2` -> `PERMISSION_DENIED`.
3. **Email Unverified Write**: Create `/users/user_1` with `email_verified: false` -> `PERMISSION_DENIED`.
4. **Identity Spoofing on Channel Create**: Create `/users/user_1/channels/ch_1` as `user_1` with `ownerId: "user_2"` -> `PERMISSION_DENIED`.
5. **Shadow Field Injection on Channel**: Create `/users/user_1/channels/ch_1` with extra `isAdmin: true` field -> `PERMISSION_DENIED`.
6. **Oversized ID Poisoning**: Create channel with 300-char ID or invalid characters (`ch$1`) -> `PERMISSION_DENIED`.
7. **Invalid Platform Enum**: Create channel with `platform: "UnknownNet"` -> `PERMISSION_DENIED`.
8. **Backdated Timestamp Spoof**: Create project with client-supplied `createdAt` != `request.time` -> `PERMISSION_DENIED`.
9. **Immutable Field Mutation**: Update `VideoProject` attempting to change `createdAt` or `ownerId` -> `PERMISSION_DENIED`.
10. **Orphaned Clip Creation**: Create `/users/user_1/projects/nonexistent/clips/c1` without parent project -> `PERMISSION_DENIED`.
11. **Terminal Export Tampering**: Update `/users/user_1/exports/exp_1` when `existing().status == 'downloaded'` -> `PERMISSION_DENIED`.
12. **Blanket List Query**: List `/users/user_1/channels` as `user_2` -> `PERMISSION_DENIED`.
