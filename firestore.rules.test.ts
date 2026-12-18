/**
 * Security Rules Unit Test Specification (Dirty Dozen Adversarial Suite)
 * Documents expected PERMISSION_DENIED outcomes for every adversarial vector.
 */

export interface SecurityTestCase {
  id: number;
  name: string;
  actor: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED' | 'ALLOW';
}

export const dirtyDozenTests: SecurityTestCase[] = [
  {
    id: 1,
    name: 'Unverified email spoof cannot use admin privileges',
    actor: 'unverified_admin_email',
    operation: 'delete',
    path: '/posts/post_1',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Non-admin student cannot delete posts',
    actor: 'student_1',
    operation: 'delete',
    path: '/posts/post_1',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Shadow field injection rejected on post create',
    actor: 'student_1',
    operation: 'create',
    path: '/posts/post_2',
    payload: { title: 'Hi', content: 'Body', isOfficial: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Author UID spoofing rejected on post create',
    actor: 'student_1',
    operation: 'create',
    path: '/posts/post_3',
    payload: { authorId: 'student_2', title: 'Spoof', content: 'Test' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Non-admin cannot create notice category post',
    actor: 'student_1',
    operation: 'create',
    path: '/posts/post_4',
    payload: { category: '공지', title: 'Fake Notice', content: 'Test' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Non-admin cannot pin a post',
    actor: 'student_1',
    operation: 'update',
    path: '/posts/post_1',
    payload: { isPinned: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Like count cannot be forged without atomic like doc',
    actor: 'student_1',
    operation: 'update',
    path: '/posts/post_1',
    payload: { likeCount: 999 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'User cannot create like doc under another user UID',
    actor: 'student_1',
    operation: 'create',
    path: '/posts/post_1/likes/student_2',
    payload: { postId: 'post_1', userId: 'student_2' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Forged createdAt timestamp rejected',
    actor: 'student_1',
    operation: 'create',
    path: '/posts/post_5',
    payload: { createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Student cannot self-assign admin role',
    actor: 'student_1',
    operation: 'create',
    path: '/admins/student_1',
    payload: { uid: 'student_1', displayName: 'Student 1', addedBy: 'student_1' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Student cannot read another classmate private PII record',
    actor: 'student_1',
    operation: 'get',
    path: '/users_private/student_2',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Oversized post content (>3000 chars) rejected',
    actor: 'student_1',
    operation: 'create',
    path: '/posts/post_6',
    payload: { title: 'Big', content: 'x'.repeat(3500) },
    expected: 'PERMISSION_DENIED',
  },
];
