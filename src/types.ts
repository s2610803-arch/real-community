import { Timestamp } from 'firebase/firestore';
import { PostCategory } from './firebase';

export interface PostItem {
  id: string;
  title: string;
  content: string;
  category: PostCategory;
  authorId: string;
  authorName: string;
  authorPhoto: string;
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

export type CategoryFilter = '전체' | PostCategory;
export type MobileSection = 'feed' | 'notices' | 'members' | 'admin';
