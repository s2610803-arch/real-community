import React, { useEffect, useState } from 'react';
import { Flag, X } from 'lucide-react';
import { REPORT_REASONS, ReportReason, VALIDATION_LIMITS } from '../firebase';
import { ReportTargetType } from '../types';

export interface ReportTargetPayload {
  targetType: ReportTargetType;
  targetId: string;
  postId: string;
  targetTitle: string;
  targetAuthorId: string;
  targetAuthorName: string;
}

interface ReportModalProps {
  target: ReportTargetPayload | null;
  onClose: () => void;
  onSubmit: (data: { reason: ReportReason; detail: string }) => Promise<void>;
}

export const ReportModal: React.FC<ReportModalProps> = ({ target, onClose, onSubmit }) => {
  const [reason, setReason] = useState<ReportReason>(REPORT_REASONS[0]);
  const [detail, setDetail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!target) return;
    setReason(REPORT_REASONS[0]);
    setDetail('');
    setError('');
  }, [target]);

  if (!target) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      await onSubmit({
        reason,
        detail: detail.trim().slice(0, VALIDATION_LIMITS.REPORT_DETAIL_MAX),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : '신고 접수에 실패했습니다. 다시 시도해 주세요.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[75] flex items-end md:items-center justify-center bg-slate-900/55 backdrop-blur-sm p-0 md:p-4"
      onClick={() => {
        if (!submitting) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="report-modal-title"
        className="w-full md:max-w-md max-h-[90vh] overflow-y-auto rounded-t-3xl md:rounded-2xl bg-white p-6 pb-8 md:pb-6 shadow-2xl border border-slate-200"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-slate-200 md:hidden" />

        <div className="flex items-start justify-between gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-700 shrink-0">
            <Flag className="h-5 w-5" />
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="닫기"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <h3 id="report-modal-title" className="mt-4 text-lg font-semibold text-slate-900">
          {target.targetType === 'post' ? '부적절한 게시글 신고' : '부적절한 댓글 신고'}
        </h3>
        <p className="mt-1 text-sm text-slate-600">
          접수된 신고는 반 관리자가 확인한 뒤 삭제 또는 기각 처리합니다.
        </p>

        <div className="mt-3 rounded-xl bg-slate-50 border border-slate-200/80 px-4 py-3">
          <div className="text-[11px] font-medium text-slate-500">
            신고 대상 · {target.targetAuthorName}
          </div>
          <p className="mt-1 text-sm text-slate-800 line-clamp-2">{target.targetTitle}</p>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <span className="block text-xs font-medium text-slate-600 mb-2">신고 사유</span>
            <div className="flex flex-wrap gap-2">
              {REPORT_REASONS.map((item) => {
                const active = reason === item;
                return (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setReason(item)}
                    className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {item}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="report-detail" className="text-xs font-medium text-slate-600">
                상세 내용 (선택)
              </label>
              <span className="text-xs text-slate-400 tabular-nums">
                {detail.length}/{VALIDATION_LIMITS.REPORT_DETAIL_MAX}
              </span>
            </div>
            <textarea
              id="report-detail"
              rows={3}
              value={detail}
              maxLength={VALIDATION_LIMITS.REPORT_DETAIL_MAX}
              onChange={(e) => setDetail(e.target.value)}
              placeholder="관리자가 확인하는 데 도움이 되는 내용을 적어주세요."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:bg-white focus:outline-none resize-y"
            />
          </div>

          {error && (
            <p role="alert" className="text-sm font-medium text-rose-600">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-1">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              취소
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="min-h-[44px] px-5 py-2 rounded-xl bg-rose-600 text-sm font-medium text-white hover:bg-rose-700 disabled:opacity-60 cursor-pointer"
            >
              {submitting ? '접수 중...' : '신고 접수'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
