import React, { useState } from 'react';
import { Heart, MessageCircle, X } from 'lucide-react';
import { PostItem } from '../types';

export type PendingReflectionAction =
  | { type: 'like'; post: PostItem }
  | { type: 'comment'; post: PostItem; content: string };

interface ThoughtfulActionModalProps {
  pendingAction: PendingReflectionAction | null;
  onCancel: () => void;
  onConfirm: () => Promise<void>;
}

export const ThoughtfulActionModal: React.FC<ThoughtfulActionModalProps> = ({
  pendingAction,
  onCancel,
  onConfirm,
}) => {
  const [submitting, setSubmitting] = useState(false);

  if (!pendingAction) return null;

  const isComment = pendingAction.type === 'comment';

  const handleConfirm = async () => {
    setSubmitting(true);
    try {
      await onConfirm();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end md:items-center justify-center bg-slate-900/55 backdrop-blur-sm p-0 md:p-4"
      onClick={() => {
        if (!submitting) onCancel();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="reflection-modal-title"
        className="w-full md:max-w-md rounded-t-3xl md:rounded-2xl bg-white p-6 pb-8 md:pb-6 shadow-2xl border border-slate-200"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-slate-200 md:hidden" />

        <div className="flex items-start justify-between gap-3">
          <div
            className={`flex h-10 w-10 items-center justify-center rounded-xl shrink-0 ${
              isComment ? 'bg-blue-50 text-blue-700' : 'bg-rose-50 text-rose-600'
            }`}
          >
            {isComment ? <MessageCircle className="h-5 w-5" /> : <Heart className="h-5 w-5" />}
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onCancel}
            aria-label="닫기"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <h3
          id="reflection-modal-title"
          className="mt-4 text-lg font-semibold text-slate-900 leading-snug"
        >
          {isComment
            ? '댓글을 남기기 전, 한 번 더 생각해 볼까요?'
            : '공감을 누르기 전, 한 번 더 생각해 볼까요?'}
        </h3>

        <div className="mt-3 rounded-xl bg-slate-50 border border-slate-200/80 px-4 py-3">
          <div className="text-[11px] font-medium text-slate-500">
            {isComment ? '작성한 댓글 내용' : '대상 게시글'}
          </div>
          <p className="mt-1 text-sm text-slate-800 leading-relaxed line-clamp-3 whitespace-pre-wrap">
            {isComment ? pendingAction.content : pendingAction.post.title}
          </p>
        </div>

        <ul className="mt-4 space-y-2 text-sm text-slate-600 leading-relaxed">
          {isComment ? (
            <>
              <li>1. 글을 쓴 친구의 기분을 상하게 하거나 오해를 살 표현은 없나요?</li>
              <li>2. 서로를 존중하고 배려하는 따뜻한 말투로 작성했나요?</li>
            </>
          ) : (
            <>
              <li>1. 게시글 내용을 끝까지 읽고 진심으로 공감하는 마음인가요?</li>
              <li>2. 나의 공감이 반 친구에게 건강한 응원이 될까요?</li>
            </>
          )}
        </ul>

        <div className="mt-6 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5">
          <button
            type="button"
            disabled={submitting}
            onClick={onCancel}
            className="min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
          >
            {isComment ? '다시 수정하기' : '조금 더 읽어볼게요'}
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleConfirm()}
            className={`min-h-[44px] px-5 py-2.5 rounded-xl text-sm font-medium text-white transition-colors disabled:opacity-60 cursor-pointer ${
              isComment
                ? 'bg-blue-700 hover:bg-blue-800'
                : 'bg-rose-600 hover:bg-rose-700'
            }`}
          >
            {submitting
              ? '등록 중...'
              : isComment
                ? '생각했어요, 댓글 등록'
                : '네, 진심으로 공감해요'}
          </button>
        </div>
      </div>
    </div>
  );
};
