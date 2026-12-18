import React, { useEffect, useState } from 'react';
import { Pin, X } from 'lucide-react';
import { POST_CATEGORIES, PostCategory, VALIDATION_LIMITS } from '../firebase';
import { PostItem } from '../types';

interface PostComposerModalProps {
  isOpen: boolean;
  isAdmin: boolean;
  editingPost: PostItem | null;
  onClose: () => void;
  onSubmit: (data: {
    title: string;
    content: string;
    category: PostCategory;
    isPinned: boolean;
  }) => Promise<void>;
}

export const PostComposerModal: React.FC<PostComposerModalProps> = ({
  isOpen,
  isAdmin,
  editingPost,
  onClose,
  onSubmit,
}) => {
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [category, setCategory] = useState<PostCategory>('자유');
  const [isPinned, setIsPinned] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    if (editingPost) {
      setTitle(editingPost.title);
      setContent(editingPost.content);
      setCategory(editingPost.category);
      setIsPinned(editingPost.isPinned);
    } else {
      setTitle('');
      setContent('');
      setCategory('자유');
      setIsPinned(false);
    }
    setError('');
  }, [isOpen, editingPost]);

  if (!isOpen) return null;

  const availableCategories = isAdmin
    ? POST_CATEGORIES
    : POST_CATEGORIES.filter((cat) => cat !== '공지');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedTitle = title.trim();
    const trimmedContent = content.trim();

    if (!trimmedTitle) {
      setError('제목을 입력해 주세요.');
      return;
    }
    if (!trimmedContent) {
      setError('내용을 입력해 주세요.');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      await onSubmit({
        title: trimmedTitle,
        content: trimmedContent,
        category,
        isPinned: isAdmin ? isPinned : false,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : '저장에 실패했습니다. 다시 시도해 주세요.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-slate-900/50 backdrop-blur-sm p-0 md:p-4"
      onClick={onClose}
    >
      <div
        className="w-full md:max-w-xl max-h-[92vh] overflow-y-auto rounded-t-3xl md:rounded-2xl bg-white p-6 pb-8 md:pb-6 shadow-xl border border-slate-200"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-slate-200 md:hidden" />

        <div className="flex items-center justify-between gap-4">
          <h2 className="text-lg font-semibold text-slate-900">
            {editingPost ? '게시글 수정' : '새 게시글 작성'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-800 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <span className="block text-xs font-medium text-slate-600 mb-2">말머리 선택</span>
            <div className="flex flex-wrap gap-2">
              {availableCategories.map((cat) => {
                const active = category === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`min-h-[44px] px-4 py-2 rounded-xl text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-blue-700 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="post-title" className="text-xs font-medium text-slate-600">
                제목
              </label>
              <span className="text-xs text-slate-400 tabular-nums">
                {title.length}/{VALIDATION_LIMITS.POST_TITLE_MAX}
              </span>
            </div>
            <input
              id="post-title"
              type="text"
              value={title}
              maxLength={VALIDATION_LIMITS.POST_TITLE_MAX}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="반 친구들과 나눌 제목을 입력하세요"
              className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="post-content" className="text-xs font-medium text-slate-600">
                내용
              </label>
              <span className="text-xs text-slate-400 tabular-nums">
                {content.length}/{VALIDATION_LIMITS.POST_CONTENT_MAX}
              </span>
            </div>
            <textarea
              id="post-content"
              rows={6}
              value={content}
              maxLength={VALIDATION_LIMITS.POST_CONTENT_MAX}
              onChange={(e) => setContent(e.target.value)}
              placeholder="수업 소식, 질문, 반 이야기 등을 편하게 적어주세요. 서로를 배려하는 고운 말을 사용해 주세요."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-sm text-slate-900 leading-relaxed placeholder:text-slate-400 focus:border-blue-700 focus:bg-white focus:outline-none resize-y"
            />
          </div>

          {isAdmin && !editingPost && (
            <label className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 cursor-pointer">
              <div className="flex items-center gap-2.5 text-sm font-medium text-slate-800">
                <Pin className="h-4 w-4 text-blue-700" />
                <span>게시판 상단에 고정하기</span>
              </div>
              <input
                type="checkbox"
                checked={isPinned}
                onChange={(e) => setIsPinned(e.target.checked)}
                className="h-5 w-5 accent-blue-700 rounded cursor-pointer"
              />
            </label>
          )}

          {error && (
            <p role="alert" className="text-sm text-rose-600 font-medium">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
            >
              취소
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="min-h-[44px] px-6 py-2.5 rounded-xl bg-blue-700 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-60 transition-colors cursor-pointer"
            >
              {submitting ? '저장 중...' : editingPost ? '수정 완료' : '게시글 올리기'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
