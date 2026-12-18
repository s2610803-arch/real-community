import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Flag,
  ShieldCheck,
  ShieldOff,
  Trash2,
  Users,
  XCircle,
} from 'lucide-react';
import { BOOTSTRAPPED_ADMIN_EMAIL } from '../firebase';
import {
  deleteReportRecord,
  grantAdminRole,
  loadAdminMembers,
  loadAllReportsForAdmin,
  loadPrivateEmailsForAdmin,
  loadPublicMembers,
  resolveReportAndDeleteTarget,
  revokeAdminRole,
  updateReportStatus,
} from '../services/communityService';
import { AdminMemberItem, PublicUserItem, ReportItem } from '../types';
import { formatKoreanTime } from '../utils/dateFormat';

interface AdminPanelProps {
  currentAdminUid: string;
  onOpenPost: (postId: string) => void;
}

type AdminTab = 'reports' | 'roles';
type ReportFilter = 'pending' | 'handled' | 'all';

export const AdminPanel: React.FC<AdminPanelProps> = ({ currentAdminUid, onOpenPost }) => {
  const [activeTab, setActiveTab] = useState<AdminTab>('reports');
  const [reportFilter, setReportFilter] = useState<ReportFilter>('pending');

  const [reports, setReports] = useState<ReportItem[]>([]);
  const [reportsLoading, setReportsLoading] = useState(true);
  const [busyReportId, setBusyReportId] = useState<string | null>(null);

  const [members, setMembers] = useState<PublicUserItem[]>([]);
  const [admins, setAdmins] = useState<AdminMemberItem[]>([]);
  const [emailsByUid, setEmailsByUid] = useState<Record<string, string>>({});
  const [membersLoading, setMembersLoading] = useState(true);
  const [busyUid, setBusyUid] = useState<string | null>(null);

  const fetchReports = async () => {
    setReportsLoading(true);
    try {
      const list = await loadAllReportsForAdmin();
      setReports(list);
    } finally {
      setReportsLoading(false);
    }
  };

  const fetchMembers = async () => {
    setMembersLoading(true);
    try {
      const [memberList, adminList, emailMap] = await Promise.all([
        loadPublicMembers(),
        loadAdminMembers(),
        loadPrivateEmailsForAdmin(),
      ]);
      setMembers(memberList);
      setAdmins(adminList);
      setEmailsByUid(emailMap);
    } finally {
      setMembersLoading(false);
    }
  };

  useEffect(() => {
    void fetchReports();
    void fetchMembers();
  }, []);

  const pendingCount = useMemo(
    () => reports.filter((r) => r.status === 'pending').length,
    [reports],
  );

  const visibleReports = useMemo(() => {
    if (reportFilter === 'pending') return reports.filter((r) => r.status === 'pending');
    if (reportFilter === 'handled') return reports.filter((r) => r.status !== 'pending');
    return reports;
  }, [reports, reportFilter]);

  const adminUidSet = new Set(admins.map((a) => a.uid));

  const handleResolveDelete = async (report: ReportItem) => {
    setBusyReportId(report.id);
    try {
      await resolveReportAndDeleteTarget(report, currentAdminUid);
      await fetchReports();
    } finally {
      setBusyReportId(null);
    }
  };

  const handleDismiss = async (reportId: string) => {
    setBusyReportId(reportId);
    try {
      await updateReportStatus(reportId, 'dismissed', currentAdminUid);
      await fetchReports();
    } finally {
      setBusyReportId(null);
    }
  };

  const handleDeleteRecord = async (reportId: string) => {
    setBusyReportId(reportId);
    try {
      await deleteReportRecord(reportId);
      await fetchReports();
    } finally {
      setBusyReportId(null);
    }
  };

  const handleGrant = async (member: PublicUserItem) => {
    setBusyUid(member.uid);
    try {
      await grantAdminRole(member, currentAdminUid);
      await fetchMembers();
    } finally {
      setBusyUid(null);
    }
  };

  const handleRevoke = async (uid: string) => {
    setBusyUid(uid);
    try {
      await revokeAdminRole(uid);
      await fetchMembers();
    } finally {
      setBusyUid(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Admin Section Switcher */}
      <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-200/60 w-fit">
        <button
          type="button"
          onClick={() => setActiveTab('reports')}
          className={`min-h-[40px] inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === 'reports'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Flag className="h-3.5 w-3.5" />
          <span>신고 관리</span>
          {pendingCount > 0 && (
            <span className="tabular-nums font-semibold text-rose-600">({pendingCount})</span>
          )}
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('roles')}
          className={`min-h-[40px] inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === 'roles'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Users className="h-3.5 w-3.5" />
          <span>관리자 권한</span>
        </button>
      </div>

      {activeTab === 'reports' ? (
        <section className="rounded-2xl bg-white border border-slate-200 p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">접수된 신고 관리</h2>
              <p className="mt-1 text-sm text-slate-600">
                친구가 신고한 부적절한 게시글이나 댓글을 확인하고 삭제하거나 기각합니다.
              </p>
            </div>

            <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 self-start sm:self-auto">
              {(
                [
                  ['pending', '대기 중'],
                  ['handled', '처리 완료'],
                  ['all', '전체'],
                ] as [ReportFilter, string][]
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setReportFilter(key)}
                  className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    reportFilter === key
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {reportsLoading ? (
            <div className="py-10 text-center text-sm text-slate-500">
              신고 내역을 불러오는 중입니다...
            </div>
          ) : visibleReports.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500">
              {reportFilter === 'pending'
                ? '처리 대기 중인 신고가 없습니다.'
                : '표시할 신고 내역이 없습니다.'}
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 mt-2">
              {visibleReports.map((report) => {
                const isBusy = busyReportId === report.id;
                const statusLabel =
                  report.status === 'pending'
                    ? '대기 중'
                    : report.status === 'resolved'
                      ? '삭제 처리됨'
                      : '기각됨';
                const statusClass =
                  report.status === 'pending'
                    ? 'text-amber-700'
                    : report.status === 'resolved'
                      ? 'text-rose-600'
                      : 'text-slate-500';

                return (
                  <li key={report.id} className="py-4 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`font-semibold ${statusClass}`}>{statusLabel}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-medium text-slate-800">
                          {report.targetType === 'post' ? '게시글 신고' : '댓글 신고'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="text-rose-700 font-medium">{report.reason}</span>
                      </div>
                      <span>{formatKoreanTime(report.createdAt)}</span>
                    </div>

                    <div className="rounded-xl bg-slate-50 border border-slate-200/70 px-3.5 py-2.5 space-y-1">
                      <div className="text-xs text-slate-500">
                        작성자: <span className="font-medium text-slate-800">{report.targetAuthorName}</span>
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        신고자: <span className="font-medium text-slate-800">{report.reporterName}</span>
                      </div>
                      <p className="text-sm font-medium text-slate-900 line-clamp-2">
                        {report.targetTitle}
                      </p>
                      {report.detail && (
                        <p className="text-xs text-slate-600 leading-relaxed">
                          사유 메모: {report.detail}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      <button
                        type="button"
                        onClick={() => onOpenPost(report.postId)}
                        className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        <span>게시글 보기</span>
                      </button>

                      {report.status === 'pending' ? (
                        <>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleResolveDelete(report)}
                            className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>
                              {isBusy
                                ? '처리 중...'
                                : report.targetType === 'post'
                                  ? '게시글 삭제 후 완료'
                                  : '댓글 삭제 후 완료'}
                            </span>
                          </button>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleDismiss(report.id)}
                            className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            <span>문제없음 (기각)</span>
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleDeleteRecord(report.id)}
                          className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-500 hover:text-rose-600 hover:bg-rose-50 disabled:opacity-50 cursor-pointer"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>신고 기록 지우기</span>
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      ) : (
        <section className="rounded-2xl bg-white border border-slate-200 p-6">
          <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-100">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">반 관리자 권한 관리</h2>
              <p className="mt-1 text-sm text-slate-600">
                부적절한 게시글과 댓글을 삭제하고 신고를 처리할 수 있는 반 관리자(선생님·반장 등)를 지정합니다.
              </p>
            </div>
            <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 whitespace-nowrap shrink-0">
              <Users className="h-4 w-4" />
              <span className="tabular-nums">{members.length}명</span>
            </div>
          </div>

          {membersLoading ? (
            <div className="py-10 text-center text-sm text-slate-500">회원 목록을 불러오는 중입니다...</div>
          ) : members.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500">아직 가입한 반 친구가 없습니다.</div>
          ) : (
            <ul className="divide-y divide-slate-100 mt-2">
              {members.map((member) => {
                const email = emailsByUid[member.uid] || '';
                const isOwner = email === BOOTSTRAPPED_ADMIN_EMAIL;
                const isMemberAdmin = isOwner || adminUidSet.has(member.uid);
                const isBusy = busyUid === member.uid;

                return (
                  <li key={member.uid} className="flex items-center justify-between gap-4 py-3.5">
                    <div className="flex items-center gap-3 min-w-0">
                      {member.photoURL ? (
                        <img
                          src={member.photoURL}
                          alt={member.displayName}
                          referrerPolicy="no-referrer"
                          className="h-10 w-10 rounded-full object-cover bg-slate-100 shrink-0"
                        />
                      ) : (
                        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-blue-50 text-sm font-semibold text-blue-700 shrink-0">
                          {member.displayName.slice(0, 1)}
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 truncate">
                          <span className="truncate">{member.displayName}</span>
                          {isMemberAdmin && (
                            <span className="text-xs font-medium text-blue-700 shrink-0">
                              {isOwner ? '최고 관리자' : '관리자'}
                            </span>
                          )}
                        </div>
                        {email && <p className="text-xs text-slate-500 truncate">{email}</p>}
                      </div>
                    </div>

                    {!isOwner && (
                      <div className="shrink-0">
                        {isMemberAdmin ? (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleRevoke(member.uid)}
                            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 disabled:opacity-50 transition-colors cursor-pointer"
                          >
                            <ShieldOff className="h-3.5 w-3.5" />
                            <span>{isBusy ? '처리 중...' : '관리자 해제'}</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleGrant(member)}
                            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-50 transition-colors cursor-pointer"
                          >
                            <ShieldCheck className="h-3.5 w-3.5" />
                            <span>{isBusy ? '처리 중...' : '관리자 지정'}</span>
                          </button>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}
    </div>
  );
};
