# Friends Club Security Specification (Phase 0)

## 1. Data Invariants
1. **PII Isolation**: User email addresses exist only in `/users_private/{userId}` and are strictly readable/writable by `request.auth.uid == userId`. `/users_public/{userId}` never stores emails, phone numbers, or addresses.
2. **Verified Identity**: All write operations require `request.auth != null` and `request.auth.token.email_verified == true`.
3. **Immutable Ownership & Timestamps**: `ownerId`, `authorId`, `senderId`, `uid`, and `createdAt` cannot be modified after creation. `createdAt == request.time` on creation and `updatedAt == request.time` on update.
4. **Master Gate Relational Integrity**: Subcollections (`/rooms/{roomId}/messages`, `/posts/{postId}/comments`, `/direct_chats/{chatId}/messages`) verify the parent document exists via `get()` on write and match parent visibility/participants.
5. **Atomic Counter Sync**: `posts.likesCount`, `posts.commentsCount`, `rooms.messageCount`, and `entertainment_picks.votesCount` only increment/decrement atomically alongside their subcollection document (`existsAfter` / `getAfter`).
6. **Terminal State Lock**: `entertainment_picks` with `status == 'completed'` cannot transition back or be mutated.
7. **Zero Client Query Trust**: Every `allow list` rule evaluates `resource.data` directly without `get()` or `exists()`.

## 2. Dirty Dozen Attack Payloads (Must Return PERMISSION_DENIED)
1. **Unverified Email Write**: Creating a post with `request.auth.token.email_verified == false`.
2. **Shadow Field Injection**: Creating a `/users_public/{uid}` document with an extra ghost field `{ isAdmin: true }`.
3. **Identity Spoofing**: Creating a room message with `senderId: "victim_uid"` while authenticated as `"attacker_uid"`.
4. **PII Blanket Read**: Reading `/users_private/victim_uid` as `"attacker_uid"`.
5. **ID Poisoning**: Creating a post with a 200-char ID or invalid symbols (`"../admin"`).
6. **Denial-of-Wallet Payload**: Sending a room message with `text.size() == 5000` (exceeding `1000`).
7. **Counter Inflation**: Updating `posts/{postId}` to set `likesCount: 9999` without a batched `/likes/{uid}` creation.
8. **Orphaned Subcollection Write**: Creating `/rooms/nonexistent_room/messages/m1`.
9. **DM Eavesdropping**: Listing or reading `/direct_chats/{chatId}/messages` when `request.auth.uid` is not in `participantIds`.
10. **Immutable Field Tampering**: Updating a post's `authorId` or `createdAt`.
11. **Terminal State Reopen**: Updating an `entertainment_picks/{pickId}` whose `status` is already `'completed'`.
12. **Client Timestamp Forgery**: Creating a message with a backdated `createdAt` not equal to `request.time`.
