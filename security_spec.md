# ClassBoard Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Verified Identity Only**: Every read and write across `/posts`, `/comments`, `/likes`, `/users_public`, `/users_private`, and `/admins` requires `request.auth != null && request.auth.token.email_verified == true`.
2. **Admin-Only Post Deletion & Notice/Pin Governance**: Only an admin (`isBootstrappedAdmin()` or existing `/admins/{uid}`) may delete any post (`allow delete: if isAdmin();`), pin/unpin a post, or create a `'공지'` (Notice) post. Regular users cannot delete posts.
3. **Author Identity & Immutability**: On post/comment creation, `authorId == request.auth.uid`, `likeCount == 0`, `commentCount == 0`, `createdAt == request.time`, and `updatedAt == request.time`. `authorId` and `createdAt` remain immutable forever.
4. **Atomic Empathy & Comment Sync**: Creating or deleting a `/posts/{postId}/likes/{userId}` document requires `userId == request.auth.uid` and an atomic `writeBatch` updating `posts/{postId}.likeCount` by exactly `+1` or `-1`. Creating a comment requires an atomic `writeBatch` incrementing `posts/{postId}.commentCount` by `+1`.
5. **PII Isolation**: User email addresses are isolated in `/users_private/{userId}` and readable only by the owner (`request.auth.uid == userId`) or an admin (`isAdmin()`). `/users_public/{userId}` contains no PII.
6. **Privilege Escalation Prevention**: Non-admins cannot read the admin list or write to `/admins/{adminId}`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unverified Email Spoof**: `{ auth: { uid: "attacker", token: { email: "s2610803@yeongjong.icehs.kr", email_verified: false } } }` deleting `/posts/p1` -> `PERMISSION_DENIED`.
2. **Non-Admin Post Deletion**: Verified student `"student1"` attempting `DELETE /posts/p1` (even their own or another student's post) -> `PERMISSION_DENIED`.
3. **Shadow Field Injection on Post**: `POST /posts/p1` with valid fields + `{ isOfficial: true }` -> `PERMISSION_DENIED` (`keys().hasOnly(...)`).
4. **Author Spoofing on Post**: `POST /posts/p1` by `"student1"` with `{ authorId: "student2" }` -> `PERMISSION_DENIED`.
5. **Student Posting Official Notice**: Verified non-admin `"student1"` creating `/posts/p1` with `{ category: "공지" }` -> `PERMISSION_DENIED`.
6. **Student Pinning Post**: Verified non-admin `"student1"` creating/updating `/posts/p1` with `{ isPinned: true }` -> `PERMISSION_DENIED`.
7. **Forged Like Count Manipulation**: Verified student `"student1"` updating `/posts/p1` with `{ likeCount: 999 }` without atomic `likes/student1` creation -> `PERMISSION_DENIED`.
8. **Double Like / Negative Like**: Verified student `"student1"` creating `/posts/p1/likes/student2` -> `PERMISSION_DENIED`.
9. **Client Timestamp Forgery**: `POST /posts/p1` with `createdAt` set to a past date instead of `request.time` -> `PERMISSION_DENIED`.
10. **Self-Assigned Admin Escalation**: Verified student `"student1"` creating `/admins/student1` -> `PERMISSION_DENIED`.
11. **PII Snooping Across Classmates**: Verified student `"student1"` reading `/users_private/student2` or listing `/users_private` -> `PERMISSION_DENIED`.
12. **Resource Exhaustion / ID Poisoning**: Creating `/posts/` with a 300-char ID or 10,000-char content string -> `PERMISSION_DENIED`.
