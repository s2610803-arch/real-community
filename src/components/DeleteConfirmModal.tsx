import React, { useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { PostItem } from '../types';

interface DeleteConfirmModalProps {
  post: PostItem | null;
  onCancel: () => void;
  onConfirm: (postId: string) => Promise<void>;
}

export const DeleteConfirmModal: React.FC<DeleteConfirmModalProps> = ({
  post,
  onCancel,
  onConfirm,
}) => {
  const [deleting, setDeleting] = useState(false);

  if (!post) return null;

  const handleConfirm = async () => {
    setDeleting(true);
    try {
      await onConfirm(post.id);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4"
      onClick={onCancel}
    >
      <div
        className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl border border-slate-200"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-50 text-rose-600 shrink-0">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="닫기"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <h3 className="mt-4 text-lg font-semibold text-slate-900">부적절한 게시글 삭제</h3>
        <p className="mt-2 text-sm text-slate-600 leading-relaxed">
          관리자 권한으로 <strong className="text-slate-900">“{post.title}”</strong> 게시글과
          연결된 댓글을 영구 삭제합니다. 삭제 후에는 복구할 수 없습니다.
        </p>

        <div className="mt-6 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            disabled={deleting}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            취소
          </button>
          <button
            type="button"
            onClick={() => void handleConfirm()}
            disabled={deleting}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-rose-600 text-sm font-medium text-white hover:bg-rose-700 disabled:opacity-60 cursor-pointer"
          >
            {deleting ? '삭제 중...' : '삭제 확인'}
          </button>
        </div>
      </div>
    </div>
  );
};
