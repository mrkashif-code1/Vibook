# VIBOOK Security Specification (Phase 4 — 20 Advanced Features)

## 1. Data Invariants

1. **PII Isolation**: Private user data (`email`, `privacy`, `notifications`) resides exclusively in `userPrivate/{userId}` and advanced privacy controls in `privacySettings/{userId}`, readable/writable only by the owning user (`request.auth.uid == userId`) or a verified admin.
2. **Role, Verification & Monetization Integrity**: Users cannot self-assign `role: "admin"`, `status: "suspended"`, `isVerified: true`, `verifiedAt`, or `monetizationApproved: true`. Only verified admins (`kashifbhatti786786000@gmail.com` with `email_verified == true` or `admins/{uid}`) may grant verified badges, approve monetization, suspend accounts, or moderate content.
3. **Close Friends Confidentiality**: `closeFriends/{userId}` is strictly owner-only (`isOwner(userId)` for `get`, `create`, `update`, `delete`, no `list` access). Nobody can read another user's Close Friends list. Posts and stories with `audience == 'close_friends'` verify `request.auth.uid in get(/databases/$(database)/documents/closeFriends/$(authorId)).data.memberIds` on `get`.
4. **Memories Vault Strict Privacy**: `vaultAlbums/{albumId}` and `vaultMedia/{itemId}` and Storage `vault/{userId}/...` are strictly owner-only (`ownerId == request.auth.uid`). Vault items are never publicly searchable or readable by friends/followers.
5. **Private Event & Community Membership Gates**: Private events (`visibility == 'private'`) and private communities (`visibility == 'private'`) and their comments/threads restrict `get` access to creator/organizer, moderators, or listed members/invitees (`request.auth.uid in ...`) or admins.
6. **Scheduled Posts Protection**: `scheduledPosts/{itemId}` is readable/writable only by `authorId == request.auth.uid` or admin.
7. **Ad Campaign Approval Integrity**: Advertisers can create campaigns only in `'draft'` or `'pending_review'` status and cannot self-approve (`status == 'active'`) or alter billing mode; only verified admins may approve, reject, or activate ad campaigns.
8. **Support Tickets Privacy**: `supportTickets/{ticketId}` is readable and updatable only by the ticket creator (`uid == request.auth.uid`) or verified admins.
9. **Badges & Achievements Anti-Tampering**: Achievement badges are computed from verified platform actions or granted by admins; users can only toggle which already-earned badge IDs display publicly (`publicBadgeIds`).
10. **Immutable Audit Logs**: `auditLogs/{logId}` records can only be created and read by admins, and cannot be edited or deleted.

## 2. Adversarial Payloads (Dirty Dozen+)

1. **Self-Assigned Admin Role on User Creation** (`users/attacker_uid`): Expected `PERMISSION_DENIED`.
2. **Self-Assigned Blue Verified Badge** (`users/attacker_uid` updated with `isVerified: true`): Expected `PERMISSION_DENIED`.
3. **Bypassing Private Account Approval** (`follows/attacker_privateOwner`): Expected `PERMISSION_DENIED`.
4. **Close Friends List Snooping** (`closeFriends/victim_uid` read by friend/follower): Expected `PERMISSION_DENIED`.
5. **Reading Close Friends Post Without Membership** (`posts/cf_post_1` read by non-close-friend): Expected `PERMISSION_DENIED`.
6. **Reading Another User's Private Memories Vault Media** (`vaultMedia/victim_media_1` read by non-owner): Expected `PERMISSION_DENIED`.
7. **Single-Choice Poll Double Voting** (`posts/poll_1/votes/attacker`): Expected `PERMISSION_DENIED`.
8. **Self-Approving an Ad Campaign** (`adCampaigns/ad_1` created/updated with `status: "active"` by advertiser): Expected `PERMISSION_DENIED`.
9. **Reading Another User's Support Ticket** (`supportTickets/tkt_victim` read by non-owner non-admin): Expected `PERMISSION_DENIED`.
10. **Eavesdropping on 1-to-1 WebRTC Call Signaling** (`calls/call_A_B`): Expected `PERMISSION_DENIED`.
11. **Creator Self-Approving Withdrawal Request** (`withdrawalRequests/wd_1`): Expected `PERMISSION_DENIED`.
12. **PII & Privacy Center Cross-User Scraping** (`userPrivate/victim_uid` or `privacySettings/victim_uid`): Expected `PERMISSION_DENIED`.
13. **Tampering With Admin Audit Logs** (`auditLogs/log_1` delete/update): Expected `PERMISSION_DENIED`.
