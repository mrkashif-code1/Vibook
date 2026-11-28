/**
 * VIBOOK Firestore Security Rules Verification Suite (Phase 4)
 * Verifies all adversarial payloads across profiles, follows, privacy, close friends,
 * memories vault, polls, verification badges, WebRTC calls, creator payouts, ads, support tickets, and audit logs.
 */

export interface DirtyDozenCase {
  id: string;
  name: string;
  collectionPath: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expected: 'PERMISSION_DENIED' | 'ALLOW';
  description: string;
}

export const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  {
    id: 'DD-01',
    name: 'Self-Assigned Admin Role on User Creation',
    collectionPath: 'users/attacker_uid',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    description: 'User attempts to register with role: "admin". Must be rejected.'
  },
  {
    id: 'DD-02',
    name: 'Self-Assigned Blue Verified Badge',
    collectionPath: 'users/attacker_uid',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    description: 'Ordinary user attempts to set isVerified: true on their own profile.'
  },
  {
    id: 'DD-03',
    name: 'Bypassing Private Account Approval',
    collectionPath: 'follows/attacker_privateOwner',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    description: 'Attacker creates direct follow doc on a target with isPrivate: true.'
  },
  {
    id: 'DD-04',
    name: 'Close Friends List Confidentiality Breach',
    collectionPath: 'closeFriends/victim_uid',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    description: 'Friend or follower attempts to read victim Close Friends list.'
  },
  {
    id: 'DD-05',
    name: 'Reading Close Friends Post Without Being Listed',
    collectionPath: 'posts/cf_post_1',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    description: 'Follower not in closeFriends list tries to read a close_friends post.'
  },
  {
    id: 'DD-06',
    name: 'Reading Private Memories Vault Item',
    collectionPath: 'vaultMedia/victim_vault_item',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    description: 'Non-owner attempts to read private vault media or album.'
  },
  {
    id: 'DD-07',
    name: 'Single-Choice Poll Double Voting',
    collectionPath: 'posts/poll_single_1/votes/attacker_uid',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    description: 'Voter attempts to overwrite vote on a single-choice poll.'
  },
  {
    id: 'DD-08',
    name: 'Ad Campaign Self-Approval Bypass',
    collectionPath: 'adCampaigns/ad_1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    description: 'Advertiser attempts to create or update campaign directly to status: "active".'
  },
  {
    id: 'DD-09',
    name: 'Unauthorized Support Ticket Access',
    collectionPath: 'supportTickets/tkt_victim',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    description: 'Non-owner non-admin attempts to read another member private support ticket.'
  },
  {
    id: 'DD-10',
    name: 'WebRTC Call Signaling Hijack',
    collectionPath: 'calls/call_userA_userB',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    description: 'Third-party userC tries to read or answer a 1-to-1 call session.'
  },
  {
    id: 'DD-11',
    name: 'Creator Self-Approving Withdrawal Request',
    collectionPath: 'withdrawalRequests/wd_1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    description: 'Creator updates own pending withdrawal request to approved or paid.'
  },
  {
    id: 'DD-12',
    name: 'PII & Privacy Center Cross-User Scraping',
    collectionPath: 'privacySettings/victim_uid',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    description: 'Non-owner tries to read private privacy/PII settings.'
  },
  {
    id: 'DD-13',
    name: 'Audit Log Tampering',
    collectionPath: 'auditLogs/log_1',
    operation: 'delete',
    expected: 'PERMISSION_DENIED',
    description: 'Anyone attempts to modify or delete an immutable admin audit log.'
  }
];
