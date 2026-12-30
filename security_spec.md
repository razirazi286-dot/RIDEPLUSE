# RidePulse Security Specification

## 1. Data Invariants
1. Every document under `/users/{userId}` and its subcollections (`services`, `fuelLogs`, `rides`, `pins`) belongs strictly to the authenticated, email-verified user whose `request.auth.uid == userId` and `data.ownerId == request.auth.uid`.
2. PII (`email`, `displayName`, `photoURL`) is stored only inside `/users/{userId}` and is never readable or listable by any other user.
3. No subcollection record (`services`, `fuelLogs`, `rides`, `pins`) can be created unless the parent `/users/{userId}` profile document exists.
4. `ownerId` and `createdAt` are immutable once created. `createdAt` and `updatedAt` must match `request.time`.
5. No arbitrary/shadow fields are allowed on create (`keys().hasOnly(...)`) or update (`affectedKeys().hasOnly(...)`).
6. Document IDs must match `^[a-zA-Z0-9_\-]+$` and be at most 128 characters.

## 2. Adversarial "Dirty Dozen" Payloads (All Must Return PERMISSION_DENIED)
1. **Unauthenticated profile read:** `GET /users/alice` with `auth: null`.
2. **Cross-user PII read:** `GET /users/alice` with `auth: { uid: 'bob', email_verified: true }`.
3. **Unverified email write:** `CREATE /users/alice` with `auth: { uid: 'alice', email_verified: false }`.
4. **Owner spoofing on create:** `CREATE /users/alice/fuelLogs/log1` with `{ ownerId: 'bob', ... }`.
5. **Shadow field injection on create:** `CREATE /users/alice` with extra `{ isAdmin: true }`.
6. **Shadow field injection on update:** `UPDATE /users/alice` modifying `{ bikeName: 'X', role: 'admin' }`.
7. **Immutable ownerId hijack:** `UPDATE /users/alice` changing `ownerId` from `'alice'` to `'bob'`.
8. **Forged client timestamp:** `CREATE /users/alice/pins/p1` with `createdAt: '2020-01-01T00:00:00Z'` instead of `request.time`.
9. **Oversized string poisoning:** `CREATE /users/alice/pins/p1` with `label` of length 2000 (> 120).
10. **Invalid coordinate bounds:** `CREATE /users/alice/pins/p1` with `lat: 199.0, lng: -400.0`.
11. **Malformed document ID:** `CREATE /users/alice/rides/bad$id!...`.
12. **Blanket cross-user list query:** `LIST /users/alice/rides` with `auth: { uid: 'bob', email_verified: true }`.
