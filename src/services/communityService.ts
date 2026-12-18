import { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  db,
  handleFirestoreError,
  OperationType,
  PostCategory,
  VALIDATION_LIMITS,
} from '../firebase';
import { AdminMemberItem, PublicUserItem } from '../types';

function sanitizeDisplayName(user: User): string {
  const raw = user.displayName || user.email?.split('@')[0] || '반 친구';
  const trimmed = raw.trim().slice(0, VALIDATION_LIMITS.DISPLAY_NAME_MAX);
  return trimmed.length > 0 ? trimmed : '반 친구';
}

function sanitizePhotoUrl(url: string | null): string {
  return (url || '').trim().slice(0, 500);
}

export async function syncUserProfile(user: User): Promise<void> {
  if (!user.emailVerified) return;

  const publicPath = `users_public/${user.uid}`;
  const privatePath = `users_private/${user.uid}`;
  const displayName = sanitizeDisplayName(user);
  const photoURL = sanitizePhotoUrl(user.photoURL);
  const email = (user.email || '').trim().slice(0, 254);

  try {
    const publicRef = doc(db, 'users_public', user.uid);
    const publicSnap = await getDoc(publicRef);

    if (!publicSnap.exists()) {
      await setDoc(publicRef, {
        uid: user.uid,
        displayName,
        photoURL,
        visibility: 'class',
        joinedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const existing = publicSnap.data();
      if (
        existing.displayName !== displayName ||
        existing.photoURL !== photoURL ||
        existing.visibility !== 'class'
      ) {
        await updateDoc(publicRef, {
          displayName,
          photoURL,
          visibility: 'class',
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, publicPath);
  }

  if (email.length >= 3) {
    try {
      const privateRef = doc(db, 'users_private', user.uid);
      const privateSnap = await getDoc(privateRef);

      if (!privateSnap.exists()) {
        await setDoc(privateRef, {
          uid: user.uid,
          email,
          updatedAt: serverTimestamp(),
        });
      } else if (privateSnap.data().email !== email) {
        await updateDoc(privateRef, {
          email,
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, privatePath);
    }
  }
}

export async function checkIsAdmin(user: User): Promise<boolean> {
  if (!user.emailVerified) return false;
  if (user.email === BOOTSTRAPPED_ADMIN_EMAIL) return true;

  const path = `admins/${user.uid}`;
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    return snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function createPost(
  user: User,
  input: {
    title: string;
    content: string;
    category: PostCategory;
    isPinned: boolean;
  },
  isAdmin: boolean,
): Promise<string> {
  const title = input.title.trim().slice(0, VALIDATION_LIMITS.POST_TITLE_MAX);
  const content = input.content.trim().slice(0, VALIDATION_LIMITS.POST_CONTENT_MAX);
  if (!title || !content) {
    throw new Error('제목과 내용을 모두 입력해 주세요.');
  }

  const category: PostCategory = !isAdmin && input.category === '공지' ? '자유' : input.category;
  const isPinned = isAdmin ? input.isPinned : false;

  const postRef = doc(collection(db, 'posts'));
  const path = `posts/${postRef.id}`;

  try {
    await setDoc(postRef, {
      title,
      content,
      category,
      authorId: user.uid,
      authorName: sanitizeDisplayName(user),
      authorPhoto: sanitizePhotoUrl(user.photoURL),
      likeCount: 0,
      commentCount: 0,
      isPinned,
      visibility: 'class',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return postRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updatePost(
  postId: string,
  input: {
    title: string;
    content: string;
    category: PostCategory;
  },
  isAdmin: boolean,
): Promise<void> {
  const title = input.title.trim().slice(0, VALIDATION_LIMITS.POST_TITLE_MAX);
  const content = input.content.trim().slice(0, VALIDATION_LIMITS.POST_CONTENT_MAX);
  if (!title || !content) {
    throw new Error('제목과 내용을 모두 입력해 주세요.');
  }

  const category: PostCategory = !isAdmin && input.category === '공지' ? '자유' : input.category;
  const path = `posts/${postId}`;

  try {
    await updateDoc(doc(db, 'posts', postId), {
      title,
      content,
      category,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function togglePinPost(postId: string, nextPinned: boolean): Promise<void> {
  const path = `posts/${postId}`;
  try {
    await updateDoc(doc(db, 'posts', postId), {
      isPinned: nextPinned,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deletePostAsAdmin(postId: string): Promise<void> {
  const path = `posts/${postId}`;
  try {
    const postRef = doc(db, 'posts', postId);
    const commentsQuery = query(
      collection(db, 'posts', postId, 'comments'),
      where('postId', '==', postId),
      limit(100),
    );
    const likesQuery = query(
      collection(db, 'posts', postId, 'likes'),
      where('postId', '==', postId),
      limit(100),
    );

    const [commentsSnap, likesSnap] = await Promise.all([
      getDocs(commentsQuery),
      getDocs(likesQuery),
    ]);

    const batch = writeBatch(db);
    commentsSnap.docs.forEach((d) => batch.delete(d.ref));
    likesSnap.docs.forEach((d) => batch.delete(d.ref));
    batch.delete(postRef);
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchUserLikeState(postId: string, uid: string): Promise<boolean> {
  const path = `posts/${postId}/likes/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'posts', postId, 'likes', uid));
    return snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function toggleLikePost(postId: string, uid: string): Promise<boolean> {
  const path = `posts/${postId}/likes/${uid}`;
  try {
    const postRef = doc(db, 'posts', postId);
    const likeRef = doc(db, 'posts', postId, 'likes', uid);

    const [postSnap, likeSnap] = await Promise.all([getDoc(postRef), getDoc(likeRef)]);
    if (!postSnap.exists()) {
      throw new Error('게시글을 찾을 수 없습니다.');
    }

    const currentLikes = Number(postSnap.data().likeCount ?? 0);
    const batch = writeBatch(db);

    if (likeSnap.exists()) {
      batch.delete(likeRef);
      batch.update(postRef, { likeCount: Math.max(0, currentLikes - 1) });
      await batch.commit();
      return false;
    } else {
      batch.set(likeRef, {
        postId,
        userId: uid,
        createdAt: serverTimestamp(),
      });
      batch.update(postRef, { likeCount: currentLikes + 1 });
      await batch.commit();
      return true;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function createComment(postId: string, user: User, rawContent: string): Promise<void> {
  const content = rawContent.trim().slice(0, VALIDATION_LIMITS.COMMENT_CONTENT_MAX);
  if (!content) {
    throw new Error('댓글 내용을 입력해 주세요.');
  }

  const commentRef = doc(collection(db, 'posts', postId, 'comments'));
  const path = `posts/${postId}/comments/${commentRef.id}`;

  try {
    const postRef = doc(db, 'posts', postId);
    const postSnap = await getDoc(postRef);
    if (!postSnap.exists()) {
      throw new Error('게시글이 존재하지 않습니다.');
    }

    const currentCount = Number(postSnap.data().commentCount ?? 0);
    const batch = writeBatch(db);
    batch.set(commentRef, {
      postId,
      content,
      authorId: user.uid,
      authorName: sanitizeDisplayName(user),
      authorPhoto: sanitizePhotoUrl(user.photoURL),
      createdAt: serverTimestamp(),
    });
    batch.update(postRef, { commentCount: currentCount + 1 });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteComment(postId: string, commentId: string): Promise<void> {
  const path = `posts/${postId}/comments/${commentId}`;
  try {
    const postRef = doc(db, 'posts', postId);
    const commentRef = doc(db, 'posts', postId, 'comments', commentId);
    const postSnap = await getDoc(postRef);
    const currentCount = postSnap.exists() ? Number(postSnap.data().commentCount ?? 0) : 0;

    const batch = writeBatch(db);
    batch.delete(commentRef);
    if (postSnap.exists()) {
      batch.update(postRef, { commentCount: Math.max(0, currentCount - 1) });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function loadPublicMembers(): Promise<PublicUserItem[]> {
  const path = 'users_public';
  try {
    const q = query(
      collection(db, path),
      where('visibility', '==', 'class'),
      limit(150),
    );
    const snap = await getDocs(q);
    const members = snap.docs.map((d) => d.data() as PublicUserItem);
    return members.sort((a, b) => {
      const aMs = a.joinedAt ? a.joinedAt.toMillis() : 0;
      const bMs = b.joinedAt ? b.joinedAt.toMillis() : 0;
      return bMs - aMs;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function loadAdminMembers(): Promise<AdminMemberItem[]> {
  const path = 'admins';
  try {
    const snap = await getDocs(query(collection(db, path), limit(100)));
    return snap.docs.map((d) => d.data() as AdminMemberItem);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function loadPrivateEmailsForAdmin(): Promise<Record<string, string>> {
  const path = 'users_private';
  try {
    const snap = await getDocs(query(collection(db, path), limit(100)));
    const map: Record<string, string> = {};
    snap.docs.forEach((d) => {
      const data = d.data() as { uid: string; email: string };
      map[data.uid] = data.email;
    });
    return map;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function grantAdminRole(
  targetUser: PublicUserItem,
  currentAdminUid: string,
): Promise<void> {
  const path = `admins/${targetUser.uid}`;
  try {
    await setDoc(doc(db, 'admins', targetUser.uid), {
      uid: targetUser.uid,
      displayName: targetUser.displayName.slice(0, VALIDATION_LIMITS.DISPLAY_NAME_MAX),
      addedBy: currentAdminUid,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function revokeAdminRole(targetUid: string): Promise<void> {
  const path = `admins/${targetUid}`;
  try {
    await deleteDoc(doc(db, 'admins', targetUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
