import React, { useEffect, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  collection,
  limit,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import {
  Flag,
  Heart,
  MessageCircle,
  Pencil,
  Pin,
  Send,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType, VALIDATION_LIMITS } from '../firebase';
import { createComment, deleteComment } from '../services/communityService';
import { CommentItem, PostItem } from '../types';
import { formatKoreanFullDate, formatKoreanTime } from '../utils/dateFormat';
import { PostMediaImage } from './PostMediaImage';
import { ReportTargetPayload } from './ReportModal';
import { ThoughtfulActionModal } from './ThoughtfulActionModal';

interface PostDetailModalProps {
  post: PostItem | null;
  currentUser: User | null;
  isAdmin: boolean;
  isLiked: boolean;
  onClose: () => void;
  onToggleLike: (postId: string) => Promise<void>;
  onEdit: (post: PostItem) => void;
  onTogglePin: (post: PostItem) => Promise<void>;
  onRequestDeletePost: (post: PostItem) => void;
  onReport: (target: ReportTargetPayload) => void;
}

export const PostDetailModal: React.FC<PostDetailModalProps> = ({
  post,
  currentUser,
  isAdmin,
  isLiked,
  onClose,
  onToggleLike,
  onEdit,
  onTogglePin,
  onRequestDeletePost,
  onReport,
}) => {
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [loadingComments, setLoadingComments] = useState(false);
  const [commentInput, setCommentInput] = useState('');
  const [pendingComment, setPendingComment] = useState<string | null>(null);
  const [submittingComment, setSubmittingComment] = useState(false);
  const [liking, setLiking] = useState(false);
  const [deletingCommentId, setDeletingCommentId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const commentInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!post || !currentUser) {
      setComments([]);
      return;
    }

    setLoadingComments(true);
    setError('');
    const path = `posts/${post.id}/comments`;
    const commentsQuery = query(
      collection(db, 'posts', post.id, 'comments'),
      where('postId', '==', post.id),
      limit(200),
    );

    const unsubscribe = onSnapshot(
      commentsQuery,
      (snapshot) => {
        const list: CommentItem[] = snapshot.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<CommentItem, 'id'>),
          }))
          .sort((a, b) => {
            const aMs = a.createdAt ? a.createdAt.toMillis() : Date.now();
            const bMs = b.createdAt ? b.createdAt.toMillis() : Date.now();
            return aMs - bMs;
          });
        setComments(list);
        setLoadingComments(false);
      },
      (err) => {
        setLoadingComments(false);
        handleFirestoreError(err, OperationType.LIST, path);
      },
    );

    return unsubscribe;
  }, [post?.id, currentUser?.uid]);

  if (!post) return null;

  const isAuthor = currentUser?.uid === post.authorId;

  const handleLikeClick = async () => {
    if (!currentUser || liking) return;
    setLiking(true);
    try {
      await onToggleLike(post.id);
    } finally {
      setLiking(false);
    }
  };

  const handleCommentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;
    const trimmed = commentInput.trim();
    if (!trimmed) return;
    setError('');
    setPendingComment(trimmed);
  };

  const handleConfirmComment = async () => {
    if (!currentUser || !pendingComment) return;
    setSubmittingComment(true);
    setError('');
    try {
      await createComment(post.id, currentUser, pendingComment);
      setCommentInput('');
      setPendingComment(null);
    } catch (err) {
      setPendingComment(null);
      setError(err instanceof Error ? err.message : '댓글 작성에 실패했습니다.');
    } finally {
      setSubmittingComment(false);
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    setDeletingCommentId(commentId);
    try {
      await deleteComment(post.id, commentId);
    } catch (err) {
      setError(err instanceof Error ? err.message : '댓글 삭제에 실패했습니다.');
    } finally {
      setDeletingCommentId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-slate-900/50 backdrop-blur-sm p-0 md:p-4"
      onClick={onClose}
    >
      <div
        className="flex flex-col w-full md:max-w-2xl h-[92dvh] md:h-auto md:max-h-[88vh] rounded-t-3xl md:rounded-2xl bg-white shadow-xl border border-slate-200 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="pt-2.5 pb-1 md:hidden shrink-0">
          <div className="mx-auto h-1.5 w-10 rounded-full bg-slate-200" />
        </div>

        {/* Modal Top Header */}
        <div className="flex items-center justify-between gap-3 px-6 py-4 border-b border-slate-100 shrink-0">
          <div className="flex items-center gap-2 text-xs text-slate-500 truncate">
            <span className="font-semibold text-blue-700">{post.category}</span>
            {post.isPinned && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-blue-700 font-medium">상단 고정</span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span className="truncate">{formatKoreanFullDate(post.createdAt)}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900 shrink-0 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          <div>
            <h2 className="text-xl font-bold text-slate-900 leading-snug">{post.title}</h2>
            <div className="mt-3 flex items-center justify-between gap-4">
              <div className="flex items-center gap-2.5">
                {post.authorPhoto ? (
                  <img
                    src={post.authorPhoto}
                    alt={post.authorName}
                    referrerPolicy="no-referrer"
                    className="h-8 w-8 rounded-full object-cover bg-slate-100"
                  />
                ) : (
                  <div className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-50 text-xs font-semibold text-blue-700">
                    {post.authorName.slice(0, 1)}
                  </div>
                )}
                <div className="text-sm font-medium text-slate-800">{post.authorName}</div>
              </div>

              {/* Action Controls: Edit for Author/Admin, Pin & Delete strictly for Admin */}
              <div className="flex items-center gap-1.5">
                {(isAuthor || isAdmin) && (
                  <button
                    type="button"
                    onClick={() => onEdit(post)}
                    className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    <span>수정</span>
                  </button>
                )}
                {isAdmin && (
                  <>
                    <button
                      type="button"
                      onClick={() => void onTogglePin(post)}
                      className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-50 cursor-pointer"
                    >
                      <Pin className="h-3.5 w-3.5" />
                      <span>{post.isPinned ? '고정 해제' : '고정'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onRequestDeletePost(post)}
                      className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>삭제</span>
                    </button>
                  </>
                )}
              </div>
            </div>

            <div className="mt-5 whitespace-pre-wrap text-[15px] leading-relaxed text-slate-800">
              {post.content}
            </div>

            {(post.imageUrl || post.mediaId) && (
              <div className="mt-4">
                <PostMediaImage
                  imageUrl={post.imageUrl}
                  mediaId={post.mediaId}
                  alt={post.title}
                  className="max-h-[420px]"
                />
              </div>
            )}

            {/* Empathy, Comment Count & Report Row */}
            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-100">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => void handleLikeClick()}
                  disabled={liking}
                  aria-pressed={isLiked}
                  className={`min-h-[44px] inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium transition-colors cursor-pointer ${
                    isLiked
                      ? 'bg-rose-50 text-rose-600 border border-rose-200'
                      : 'bg-slate-50 text-slate-700 border border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <Heart className={`h-4 w-4 ${isLiked ? 'fill-rose-600 text-rose-600' : ''}`} />
                  <span>공감</span>
                  <span className="tabular-nums font-semibold">{post.likeCount}</span>
                </button>

                <div className="inline-flex items-center gap-1.5 px-2 text-sm text-slate-600">
                  <MessageCircle className="h-4 w-4" />
                  <span>댓글</span>
                  <span className="tabular-nums font-semibold">{comments.length || post.commentCount}</span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {!isAuthor && (
                  <button
                    type="button"
                    onClick={() =>
                      onReport({
                        targetType: 'post',
                        targetId: post.id,
                        postId: post.id,
                        targetTitle: post.title,
                        targetAuthorId: post.authorId,
                        targetAuthorName: post.authorName,
                      })
                    }
                    className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium text-slate-500 hover:bg-amber-50 hover:text-amber-700 transition-colors cursor-pointer"
                  >
                    <Flag className="h-3.5 w-3.5" />
                    <span>게시글 신고</span>
                  </button>
                )}
                {!isAdmin && isAuthor && (
                  <div className="flex items-center gap-1 text-xs text-slate-400">
                    <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                    <span>삭제는 관리자만 가능</span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Comments Thread */}
          <div className="pt-2 border-t border-slate-100">
            <h3 className="text-sm font-semibold text-slate-900 mb-3">
              댓글 <span className="tabular-nums text-slate-500">{comments.length}</span>
            </h3>

            {loadingComments ? (
              <p className="py-6 text-center text-sm text-slate-500">댓글을 불러오는 중입니다...</p>
            ) : comments.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-500">
                아직 댓글이 없습니다. 첫 번째 공감 댓글을 남겨보세요.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {comments.map((comment) => {
                  const canDeleteComment = isAdmin || currentUser?.uid === comment.authorId;
                  const canReportComment = currentUser?.uid !== comment.authorId;
                  return (
                    <li key={comment.id} className="py-3.5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-2 text-xs text-slate-500">
                          <span className="font-semibold text-slate-800">{comment.authorName}</span>
                          <span aria-hidden="true">·</span>
                          <span>{formatKoreanTime(comment.createdAt)}</span>
                        </div>
                        <div className="flex items-center gap-1">
                          {canReportComment && (
                            <button
                              type="button"
                              onClick={() =>
                                onReport({
                                  targetType: 'comment',
                                  targetId: comment.id,
                                  postId: post.id,
                                  targetTitle: comment.content.slice(0, 120),
                                  targetAuthorId: comment.authorId,
                                  targetAuthorName: comment.authorName,
                                })
                              }
                              className="min-h-[36px] px-2 text-xs text-slate-400 hover:text-amber-700 transition-colors cursor-pointer"
                            >
                              신고
                            </button>
                          )}
                          {canDeleteComment && (
                            <button
                              type="button"
                              disabled={deletingCommentId === comment.id}
                              onClick={() => void handleDeleteComment(comment.id)}
                              className="min-h-[36px] px-2 text-xs text-slate-400 hover:text-rose-600 transition-colors cursor-pointer"
                            >
                              {deletingCommentId === comment.id ? '삭제 중...' : '삭제'}
                            </button>
                          )}
                        </div>
                      </div>
                      <p className="mt-1.5 whitespace-pre-wrap text-sm text-slate-800 leading-relaxed">
                        {comment.content}
                      </p>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>

        {/* Sticky Comment Input Bar */}
        <form
          onSubmit={handleCommentSubmit}
          className="border-t border-slate-200 bg-slate-50 px-4 py-3 pb-safe shrink-0"
        >
          {error && (
            <p role="alert" className="mb-2 text-xs font-medium text-rose-600">
              {error}
            </p>
          )}
          <div className="flex items-center gap-2">
            <input
              ref={commentInputRef}
              type="text"
              value={commentInput}
              maxLength={VALIDATION_LIMITS.COMMENT_CONTENT_MAX}
              onChange={(e) => setCommentInput(e.target.value)}
              placeholder="따뜻한 댓글을 입력하세요..."
              className="flex-1 min-h-[44px] rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none"
            />
            <button
              type="submit"
              disabled={submittingComment || !commentInput.trim()}
              aria-label="댓글 등록"
              className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-700 px-4 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-50 transition-colors shrink-0 cursor-pointer"
            >
              <Send className="h-4 w-4" />
              <span className="hidden sm:inline">등록</span>
            </button>
          </div>
        </form>
      </div>

      <ThoughtfulActionModal
        pendingAction={
          pendingComment ? { type: 'comment', post, content: pendingComment } : null
        }
        onCancel={() => {
          setPendingComment(null);
          window.setTimeout(() => commentInputRef.current?.focus(), 20);
        }}
        onConfirm={handleConfirmComment}
      />
    </div>
  );
};
