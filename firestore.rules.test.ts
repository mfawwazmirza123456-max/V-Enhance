/**
 * Payload-First Security TDD Verification Spec for V-Enhance Firestore Rules.
 * Covers the Dirty Dozen adversarial payloads against UserAccount, ConnectedChannel,
 * VideoProject, AiShortClip, and ExportRecord.
 */

export interface SecurityTestCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  authUid: string | null;
  emailVerified: boolean;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED' | 'ALLOWED';
}

export const DIRTY_DOZEN_CASES: SecurityTestCase[] = [
  {
    id: 1,
    name: 'Unauthenticated profile read',
    operation: 'get',
    path: '/users/user_1',
    authUid: null,
    emailVerified: false,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Cross-tenant channel read',
    operation: 'get',
    path: '/users/user_1/channels/ch_1',
    authUid: 'user_2',
    emailVerified: true,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Unverified email write rejected',
    operation: 'create',
    path: '/users/user_1',
    authUid: 'user_1',
    emailVerified: false,
    payload: { uid: 'user_1', email: 'a@b.com', displayName: 'A' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Identity spoofing via ownerId mismatch',
    operation: 'create',
    path: '/users/user_1/channels/ch_1',
    authUid: 'user_1',
    emailVerified: true,
    payload: { id: 'ch_1', ownerId: 'user_2', platform: 'YouTube', channelName: 'Fake' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Shadow field injection on channel',
    operation: 'create',
    path: '/users/user_1/channels/ch_1',
    authUid: 'user_1',
    emailVerified: true,
    payload: { id: 'ch_1', ownerId: 'user_1', isAdmin: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Oversized or malformed document ID poisoning',
    operation: 'create',
    path: '/users/user_1/channels/bad$id',
    authUid: 'user_1',
    emailVerified: true,
    payload: { id: 'bad$id', ownerId: 'user_1' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Disallowed platform enum value',
    operation: 'create',
    path: '/users/user_1/channels/ch_1',
    authUid: 'user_1',
    emailVerified: true,
    payload: { id: 'ch_1', ownerId: 'user_1', platform: 'UnknownNet' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Client-forged createdAt timestamp',
    operation: 'create',
    path: '/users/user_1/projects/proj_1',
    authUid: 'user_1',
    emailVerified: true,
    payload: { id: 'proj_1', ownerId: 'user_1', createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Immutable ownerId mutation on update',
    operation: 'update',
    path: '/users/user_1/projects/proj_1',
    authUid: 'user_1',
    emailVerified: true,
    payload: { ownerId: 'user_2' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Orphaned AI clip creation without parent project',
    operation: 'create',
    path: '/users/user_1/projects/missing_proj/clips/clip_1',
    authUid: 'user_1',
    emailVerified: true,
    payload: { id: 'clip_1', ownerId: 'user_1', projectId: 'missing_proj' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Terminal export status tampering after download',
    operation: 'update',
    path: '/users/user_1/exports/exp_1',
    authUid: 'user_1',
    emailVerified: true,
    payload: { status: 'packaged' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Cross-tenant list query on channels',
    operation: 'list',
    path: '/users/user_1/channels',
    authUid: 'user_2',
    emailVerified: true,
    expected: 'PERMISSION_DENIED',
  },
];
