import { Timestamp } from 'firebase/firestore';
import { PostCategory, ReportReason } from './firebase';

export interface PostItem {
  id: string;
  title: string;
  content: string;
  category: PostCategory;
  authorId: string;
  authorName: string;
  authorPhoto: string;
  imageUrl?: string;
  mediaId?: string;
  likeCount: number;
  commentCount: number;
  isPinned: boolean;
  visibility?: 'class';
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface CommentItem {
  id: string;
  postId: string;
  content: string;
  authorId: string;
  authorName: string;
  authorPhoto: string;
  createdAt: Timestamp | null;
}

export interface PublicUserItem {
  uid: string;
  displayName: string;
  photoURL: string;
  visibility?: 'class';
  joinedAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface AdminMemberItem {
  uid: string;
  displayName: string;
  addedBy: string;
  createdAt: Timestamp | null;
}

export interface PostBanItem {
  uid: string;
  displayName: string;
  reason: string;
  bannedBy: string;
  createdAt: Timestamp | null;
  expiresAt?: Timestamp | null;
}

export interface KickedUserItem {
  uid: string;
  displayName: string;
  reason: string;
  kickedBy: string;
  createdAt: Timestamp | null;
}

export type ReportTargetType = 'post' | 'comment';
export type ReportStatus = 'pending' | 'resolved' | 'dismissed';

export interface ReportItem {
  id: string;
  targetType: ReportTargetType;
  targetId: string;
  postId: string;
  targetTitle: string;
  targetAuthorId: string;
  targetAuthorName: string;
  reporterId: string;
  reporterName: string;
  reason: ReportReason;
  detail: string;
  status: ReportStatus;
  resolvedBy: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export type CategoryFilter = '전체' | PostCategory;
export type MobileSection = 'feed' | 'notices' | 'members' | 'admin';
