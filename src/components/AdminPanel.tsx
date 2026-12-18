import React, { useEffect, useMemo, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  Clock,
  ExternalLink,
  Flag,
  ShieldCheck,
  ShieldOff,
  Trash2,
  Unlock,
  UserCheck,
  Users,
  UserX,
  X,
  XCircle,
} from 'lucide-react';
import { BOOTSTRAPPED_ADMIN_EMAIL, VALIDATION_LIMITS } from '../firebase';
import {
  banUserFromPosting,
  deleteReportRecord,
  grantAdminRole,
  kickUserAccount,
  loadAdminMembers,
  loadAllReportsForAdmin,
  loadKickedUsers,
  loadPostBannedMembers,
  loadPrivateEmailsForAdmin,
  loadPublicMembers,
  resolveReportAndDeleteTarget,
  restoreKickedUser,
  revokeAdminRole,
  unbanUserFromPosting,
  updateReportStatus,
} from '../services/communityService';
import {
  AdminMemberItem,
  KickedUserItem,
  PostBanItem,
  PublicUserItem,
  ReportItem,
} from '../types';
import {
  formatKoreanShortDateTime,
  formatKoreanTime,
  formatRemainingTime,
  isPostBanActive,
} from '../utils/dateFormat';

interface AdminPanelProps {
  currentAdminUid: string;
  currentAdminEmail: string;
  onOpenPost: (postId: string) => void;
  onStatusMessage?: (message: string) => void;
  onMemberListChanged?: () => void;
}

type AdminTab = 'reports' | 'roles';
type ReportFilter = 'pending' | 'handled' | 'all';

type BanDurationPreset = '10m' | '1h' | '6h' | '24h' | '72h' | '7d' | 'custom' | 'permanent';
type CustomDurationUnit = 'minutes' | 'hours' | 'days';

const BAN_DURATION_PRESETS: { key: BanDurationPreset; label: string; minutes: number | null }[] = [
  { key: '10m', label: '10분', minutes: 10 },
  { key: '1h', label: '1시간', minutes: 60 },
  { key: '6h', label: '6시간', minutes: 360 },
  { key: '24h', label: '1일', minutes: 1440 },
  { key: '72h', label: '3일', minutes: 4320 },
  { key: '7d', label: '7일', minutes: 10080 },
  { key: 'custom', label: '직접 입력', minutes: null },
  { key: 'permanent', label: '해제 전까지', minutes: null },
];

export const AdminPanel: React.FC<AdminPanelProps> = ({
  currentAdminUid,
  currentAdminEmail,
  onOpenPost,
  onStatusMessage,
  onMemberListChanged,
}) => {
  const isBootstrappedOwner = currentAdminEmail === BOOTSTRAPPED_ADMIN_EMAIL;

  const [activeTab, setActiveTab] = useState<AdminTab>('reports');
  const [reportFilter, setReportFilter] = useState<ReportFilter>('pending');

  const [reports, setReports] = useState<ReportItem[]>([]);
  const [reportsLoading, setReportsLoading] = useState(true);
  const [busyReportId, setBusyReportId] = useState<string | null>(null);

  const [members, setMembers] = useState<PublicUserItem[]>([]);
  const [admins, setAdmins] = useState<AdminMemberItem[]>([]);
  const [postBans, setPostBans] = useState<PostBanItem[]>([]);
  const [kickedUsers, setKickedUsers] = useState<KickedUserItem[]>([]);
  const [emailsByUid, setEmailsByUid] = useState<Record<string, string>>({});
  const [membersLoading, setMembersLoading] = useState(true);
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [banDraftTarget, setBanDraftTarget] = useState<{ uid: string; displayName: string } | null>(
    null,
  );
  const [banReasonInput, setBanReasonInput] = useState('');
  const [banDurationPreset, setBanDurationPreset] = useState<BanDurationPreset>('24h');
  const [customAmount, setCustomAmount] = useState('2');
  const [customUnit, setCustomUnit] = useState<CustomDurationUnit>('hours');
  const [banModalError, setBanModalError] = useState('');
  const [kickDraftTarget, setKickDraftTarget] = useState<{ uid: string; displayName: string } | null>(
    null,
  );
  const [kickReasonInput, setKickReasonInput] = useState('');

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
      const [memberList, adminList, emailMap, banList, kickedList] = await Promise.all([
        loadPublicMembers(),
        loadAdminMembers(),
        loadPrivateEmailsForAdmin(),
        loadPostBannedMembers(),
        isBootstrappedOwner ? loadKickedUsers() : Promise.resolve([]),
      ]);
      setMembers(memberList);
      setAdmins(adminList);
      setEmailsByUid(emailMap);
      setPostBans(banList);
      setKickedUsers(kickedList);
    } finally {
      setMembersLoading(false);
    }
  };

  useEffect(() => {
    void fetchReports();
    void fetchMembers();
  }, [isBootstrappedOwner]);

  const pendingCount = useMemo(
    () => reports.filter((r) => r.status === 'pending').length,
    [reports],
  );

  const visibleReports = useMemo(() => {
    if (reportFilter === 'pending') return reports.filter((r) => r.status === 'pending');
    if (reportFilter === 'handled') return reports.filter((r) => r.status !== 'pending');
    return reports;
  }, [reports, reportFilter]);

  const adminUidSet = useMemo(() => new Set(admins.map((a) => a.uid)), [admins]);
  const kickedUidSet = useMemo(() => new Set(kickedUsers.map((k) => k.uid)), [kickedUsers]);
  const activePostBanMap = useMemo(() => {
    const map = new Map<string, PostBanItem>();
    const now = Date.now();
    postBans.forEach((b) => {
      if (isPostBanActive(b, now)) {
        map.set(b.uid, b);
      }
    });
    return map;
  }, [postBans]);

  const computeSelectedDurationMinutes = (): number | null => {
    if (banDurationPreset === 'permanent') return null;
    if (banDurationPreset === 'custom') {
      const n = Math.floor(Number(customAmount));
      if (!Number.isFinite(n) || n < 1) return NaN;
      const multiplier = customUnit === 'minutes' ? 1 : customUnit === 'hours' ? 60 : 1440;
      return Math.min(n * multiplier, 365 * 1440);
    }
    const found = BAN_DURATION_PRESETS.find((p) => p.key === banDurationPreset);
    return found ? found.minutes : 1440;
  };

  const formatDurationSummary = (minutes: number | null): string => {
    if (minutes === null) return '관리자가 직접 해제할 때까지';
    if (minutes < 60) return `${minutes}분`;
    if (minutes < 1440 && minutes % 60 === 0) return `${minutes / 60}시간`;
    if (minutes >= 1440 && minutes % 1440 === 0) return `${minutes / 1440}일`;
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    return mins > 0 ? `${hours}시간 ${mins}분` : `${hours}시간`;
  };

  const handleResolveDelete = async (report: ReportItem) => {
    setBusyReportId(report.id);
    try {
      await resolveReportAndDeleteTarget(report, currentAdminUid);
      await fetchReports();
      onStatusMessage?.('신고 대상 삭제 및 처리 완료했습니다.');
    } finally {
      setBusyReportId(null);
    }
  };

  const handleDismiss = async (reportId: string) => {
    setBusyReportId(reportId);
    try {
      await updateReportStatus(reportId, 'dismissed', currentAdminUid);
      await fetchReports();
      onStatusMessage?.('신고를 기각 처리했습니다.');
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
      onStatusMessage?.(`${member.displayName} 님을 관리자로 지정했습니다.`);
    } finally {
      setBusyUid(null);
    }
  };

  const handleRevoke = async (uid: string) => {
    setBusyUid(uid);
    try {
      await revokeAdminRole(uid);
      await fetchMembers();
      onStatusMessage?.('관리자 권한을 해제했습니다.');
    } finally {
      setBusyUid(null);
    }
  };

  const openBanModal = (target: { uid: string; displayName: string }) => {
    setBanDraftTarget(target);
    setBanReasonInput('');
    setBanDurationPreset('24h');
    setCustomAmount('2');
    setCustomUnit('hours');
    setBanModalError('');
  };

  const handleConfirmBan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!banDraftTarget) return;

    const minutes = computeSelectedDurationMinutes();
    if (minutes !== null && (Number.isNaN(minutes) || minutes < 1)) {
      setBanModalError('제한 시간은 1 이상의 숫자로 입력해 주세요.');
      return;
    }

    setBanModalError('');
    setBusyUid(banDraftTarget.uid);
    try {
      await banUserFromPosting(banDraftTarget, currentAdminUid, banReasonInput, minutes);
      const name = banDraftTarget.displayName;
      setBanDraftTarget(null);
      setBanReasonInput('');
      await fetchMembers();
      const durationText = minutes === null ? '해제 전까지' : `${formatDurationSummary(minutes)} 동안`;
      onStatusMessage?.(`${name} 계정의 게시글 작성을 ${durationText} 제한했습니다.`);
    } finally {
      setBusyUid(null);
    }
  };

  const handleUnban = async (uid: string, displayName: string) => {
    setBusyUid(uid);
    try {
      await unbanUserFromPosting(uid);
      await fetchMembers();
      onStatusMessage?.(`${displayName} 계정의 게시글 작성 제한을 해제했습니다.`);
    } finally {
      setBusyUid(null);
    }
  };

  const openKickModal = (target: { uid: string; displayName: string }) => {
    if (!isBootstrappedOwner) return;
    setKickDraftTarget(target);
    setKickReasonInput('');
  };

  const handleConfirmKick = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!kickDraftTarget || !isBootstrappedOwner) return;
    setBusyUid(kickDraftTarget.uid);
    try {
      await kickUserAccount(kickDraftTarget, currentAdminUid, kickReasonInput);
      const name = kickDraftTarget.displayName;
      setKickDraftTarget(null);
      setKickReasonInput('');
      await fetchMembers();
      onMemberListChanged?.();
      onStatusMessage?.(`${name} 계정을 추방하고 우리반 친구들 목록에서 삭제했습니다.`);
    } finally {
      setBusyUid(null);
    }
  };

  const handleRestoreKick = async (uid: string, displayName: string) => {
    if (!isBootstrappedOwner) return;
    setBusyUid(uid);
    try {
      await restoreKickedUser(uid);
      await fetchMembers();
      onStatusMessage?.(`${displayName} 계정의 추방을 해제했습니다. 다시 로그인하면 목록에 표시됩니다.`);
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
          <span>회원 · 권한 관리</span>
          {activePostBanMap.size > 0 && (
            <span className="tabular-nums font-semibold text-amber-700">
              ({activePostBanMap.size})
            </span>
          )}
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

                      {report.targetAuthorId !== currentAdminUid &&
                        !adminUidSet.has(report.targetAuthorId) &&
                        emailsByUid[report.targetAuthorId] !== BOOTSTRAPPED_ADMIN_EMAIL &&
                        !kickedUidSet.has(report.targetAuthorId) &&
                        (activePostBanMap.has(report.targetAuthorId) ? (
                          <button
                            type="button"
                            disabled={busyUid === report.targetAuthorId}
                            onClick={() =>
                              void handleUnban(report.targetAuthorId, report.targetAuthorName)
                            }
                            className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-800 hover:bg-amber-100 disabled:opacity-50 cursor-pointer"
                          >
                            <Unlock className="h-3.5 w-3.5" />
                            <span>글쓰기 제한 해제</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={busyUid === report.targetAuthorId}
                            onClick={() =>
                              openBanModal({
                                uid: report.targetAuthorId,
                                displayName: report.targetAuthorName,
                              })
                            }
                            className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-amber-700 hover:bg-amber-50 hover:border-amber-200 disabled:opacity-50 cursor-pointer"
                          >
                            <Ban className="h-3.5 w-3.5" />
                            <span>작성자 글쓰기 제한</span>
                          </button>
                        ))}

                      {isBootstrappedOwner &&
                        report.targetAuthorId !== currentAdminUid &&
                        emailsByUid[report.targetAuthorId] !== BOOTSTRAPPED_ADMIN_EMAIL &&
                        (kickedUidSet.has(report.targetAuthorId) ? (
                          <span className="text-xs font-medium text-rose-600 px-2">
                            추방된 계정
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={busyUid === report.targetAuthorId}
                            onClick={() =>
                              openKickModal({
                                uid: report.targetAuthorId,
                                displayName: report.targetAuthorName,
                              })
                            }
                            className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-white px-3 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50 disabled:opacity-50 cursor-pointer"
                          >
                            <UserX className="h-3.5 w-3.5" />
                            <span>계정 추방</span>
                          </button>
                        ))}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      ) : (
        <section className="rounded-2xl bg-white border border-slate-200 p-6">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b border-slate-100">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">회원 권한 및 글쓰기 제한 관리</h2>
              <p className="mt-1 text-sm text-slate-600">
                반 관리자 권한을 지정하거나, 규칙을 어긴 특정 계정의 새 게시글 작성을 제한할 수 있습니다.
              </p>
            </div>
            <div className="flex items-center gap-2 text-xs font-medium text-slate-500 whitespace-nowrap shrink-0">
              <Users className="h-4 w-4" />
              <span className="tabular-nums">{members.length}명</span>
              {activePostBanMap.size > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums text-amber-700 font-semibold">
                    글쓰기 제한 {activePostBanMap.size}명
                  </span>
                </>
              )}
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
                const banInfo = activePostBanMap.get(member.uid);
                const isBusy = busyUid === member.uid;

                return (
                  <li
                    key={member.uid}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-3.5"
                  >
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
                        <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-900">
                          <span className="truncate">{member.displayName}</span>
                          {isMemberAdmin && (
                            <span className="text-xs font-medium text-blue-700 shrink-0">
                              {isOwner ? '최고 관리자' : '관리자'}
                            </span>
                          )}
                          {banInfo && !isMemberAdmin && (
                            <span className="text-xs font-medium text-amber-700 shrink-0">
                              · 글쓰기 제한 (
                              {banInfo.expiresAt
                                ? `${formatKoreanShortDateTime(banInfo.expiresAt)}까지 · ${formatRemainingTime(banInfo.expiresAt)}`
                                : '해제 전까지'}
                              )
                            </span>
                          )}
                        </div>
                        {email && <p className="text-xs text-slate-500 truncate">{email}</p>}
                        {banInfo && !isMemberAdmin && banInfo.reason && (
                          <p className="mt-0.5 text-xs text-amber-700 truncate">
                            제한 사유: {banInfo.reason}
                          </p>
                        )}
                      </div>
                    </div>

                    {!isOwner && member.uid !== currentAdminUid && (
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {!isMemberAdmin && (
                          banInfo ? (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleUnban(member.uid, member.displayName)}
                              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-medium text-amber-800 hover:bg-amber-100 disabled:opacity-50 transition-colors cursor-pointer"
                            >
                              <Unlock className="h-3.5 w-3.5" />
                              <span>{isBusy ? '처리 중...' : '글쓰기 제한 해제'}</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                openBanModal({ uid: member.uid, displayName: member.displayName })
                              }
                              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-amber-700 hover:bg-amber-50 hover:border-amber-200 disabled:opacity-50 transition-colors cursor-pointer"
                            >
                              <Ban className="h-3.5 w-3.5" />
                              <span>글쓰기 제한</span>
                            </button>
                          )
                        )}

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
                            disabled={isBusy || !!banInfo}
                            title={banInfo ? '글쓰기 제한을 먼저 해제해 주세요' : undefined}
                            onClick={() => void handleGrant(member)}
                            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-45 transition-colors cursor-pointer"
                          >
                            <ShieldCheck className="h-3.5 w-3.5" />
                            <span>{isBusy ? '처리 중...' : '관리자 지정'}</span>
                          </button>
                        )}

                        {isBootstrappedOwner && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              openKickModal({ uid: member.uid, displayName: member.displayName })
                            }
                            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-white px-3.5 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50 disabled:opacity-50 transition-colors cursor-pointer"
                          >
                            <UserX className="h-3.5 w-3.5" />
                            <span>추방</span>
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

      {activeTab === 'roles' && isBootstrappedOwner && (
        <section className="rounded-2xl bg-white border border-slate-200 p-6">
          <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-100">
            <div>
              <h3 className="text-base font-semibold text-slate-900">추방된 계정 관리</h3>
              <p className="mt-1 text-xs text-slate-600">
                최고 관리자만 실행·확인할 수 있습니다. 추방된 계정은 커뮤니티 접근이 차단되며 우리반 친구들 목록에서 삭제됩니다.
              </p>
            </div>
            <span className="text-xs font-semibold text-slate-500 tabular-nums shrink-0">
              {kickedUsers.length}명
            </span>
          </div>

          {kickedUsers.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500">추방된 계정이 없습니다.</p>
          ) : (
            <ul className="divide-y divide-slate-100 mt-2">
              {kickedUsers.map((item) => {
                const email = emailsByUid[item.uid] || '';
                const isBusy = busyUid === item.uid;
                return (
                  <li
                    key={item.uid}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-3.5"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-900">
                        <span className="truncate">{item.displayName}</span>
                        <span className="text-xs font-medium text-rose-600 shrink-0">
                          · {formatKoreanTime(item.createdAt)} 추방됨
                        </span>
                      </div>
                      {email && <p className="text-xs text-slate-500 truncate">{email}</p>}
                      {item.reason && (
                        <p className="mt-0.5 text-xs text-slate-600 truncate">
                          사유: {item.reason}
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleRestoreKick(item.uid, item.displayName)}
                      className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 shrink-0 cursor-pointer"
                    >
                      <UserCheck className="h-3.5 w-3.5" />
                      <span>{isBusy ? '처리 중...' : '추방 해제'}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      {/* Admin Post Restriction Modal */}
      {banDraftTarget && (
        <div
          className="fixed inset-0 z-[75] flex items-end md:items-center justify-center bg-slate-900/55 backdrop-blur-sm p-0 md:p-4"
          onClick={() => {
            if (!busyUid) setBanDraftTarget(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="ban-modal-title"
            className="w-full md:max-w-md rounded-t-3xl md:rounded-2xl bg-white p-6 pb-8 md:pb-6 shadow-2xl border border-slate-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-slate-200 md:hidden" />

            <div className="flex items-start justify-between gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-700 shrink-0">
                <Ban className="h-5 w-5" />
              </div>
              <button
                type="button"
                disabled={!!busyUid}
                onClick={() => setBanDraftTarget(null)}
                aria-label="닫기"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <h3 id="ban-modal-title" className="mt-4 text-lg font-semibold text-slate-900">
              게시글 작성 제한 지정
            </h3>
            <p className="mt-1 text-sm text-slate-600">
              <span className="font-semibold text-slate-900">{banDraftTarget.displayName}</span> 계정이
              새 게시글을 올리지 못하도록 제한합니다. 언제든 다시 해제할 수 있습니다.
            </p>

            <form onSubmit={handleConfirmBan} className="mt-4 space-y-4">
              <div>
                <span className="block text-xs font-medium text-slate-600 mb-2">제한 기간</span>
                <div className="grid grid-cols-4 gap-2">
                  {BAN_DURATION_PRESETS.map((preset) => {
                    const active = banDurationPreset === preset.key;
                    return (
                      <button
                        key={preset.key}
                        type="button"
                        onClick={() => {
                          setBanDurationPreset(preset.key);
                          setBanModalError('');
                        }}
                        className={`min-h-[40px] px-2 py-1.5 rounded-xl text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                          active
                            ? 'bg-slate-900 text-white'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>

                {banDurationPreset === 'custom' && (
                  <div className="mt-2.5 flex items-center gap-2">
                    <input
                      type="number"
                      min={1}
                      max={365}
                      value={customAmount}
                      onChange={(e) => setCustomAmount(e.target.value)}
                      aria-label="직접 입력 시간"
                      className="w-24 min-h-[42px] rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 tabular-nums focus:border-blue-700 focus:bg-white focus:outline-none"
                    />
                    <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100">
                      {(
                        [
                          ['minutes', '분'],
                          ['hours', '시간'],
                          ['days', '일'],
                        ] as [CustomDurationUnit, string][]
                      ).map(([unit, label]) => (
                        <button
                          key={unit}
                          type="button"
                          onClick={() => setCustomUnit(unit)}
                          className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-medium cursor-pointer ${
                            customUnit === unit
                              ? 'bg-white text-slate-900 shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {(() => {
                  const mins = computeSelectedDurationMinutes();
                  return (
                    <p className="mt-2 inline-flex items-center gap-1.5 text-xs text-slate-500">
                      <Clock className="h-3.5 w-3.5 shrink-0" />
                      <span>
                        {mins === null
                          ? '관리자가 직접 해제할 때까지 글쓰기가 제한됩니다.'
                          : Number.isNaN(mins) || mins < 1
                            ? '올바른 제한 시간을 입력해 주세요.'
                            : `${formatDurationSummary(mins)} 후 자동 해제됩니다.`}
                      </span>
                    </p>
                  );
                })()}
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="ban-reason-input" className="text-xs font-medium text-slate-600">
                    제한 사유 (선택 · 해당 사용자에게 표시됨)
                  </label>
                  <span className="text-xs text-slate-400 tabular-nums">
                    {banReasonInput.length}/{VALIDATION_LIMITS.POST_BAN_REASON_MAX}
                  </span>
                </div>
                <input
                  id="ban-reason-input"
                  type="text"
                  value={banReasonInput}
                  maxLength={VALIDATION_LIMITS.POST_BAN_REASON_MAX}
                  onChange={(e) => setBanReasonInput(e.target.value)}
                  placeholder="예: 도배 및 부적절한 게시글 반복 작성"
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:bg-white focus:outline-none"
                />
              </div>

              {banModalError && (
                <p role="alert" className="text-xs font-medium text-rose-600">
                  {banModalError}
                </p>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={!!busyUid}
                  onClick={() => setBanDraftTarget(null)}
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  취소
                </button>
                <button
                  type="submit"
                  disabled={!!busyUid}
                  className="min-h-[44px] px-5 py-2 rounded-xl bg-amber-600 text-sm font-medium text-white hover:bg-amber-700 disabled:opacity-60 cursor-pointer"
                >
                  {busyUid ? '적용 중...' : '글쓰기 제한 적용'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Owner-Only Account Expulsion Modal */}
      {kickDraftTarget && isBootstrappedOwner && (
        <div
          className="fixed inset-0 z-[75] flex items-end md:items-center justify-center bg-slate-900/55 backdrop-blur-sm p-0 md:p-4"
          onClick={() => {
            if (!busyUid) setKickDraftTarget(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="kick-modal-title"
            className="w-full md:max-w-md rounded-t-3xl md:rounded-2xl bg-white p-6 pb-8 md:pb-6 shadow-2xl border border-slate-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-slate-200 md:hidden" />

            <div className="flex items-start justify-between gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-50 text-rose-600 shrink-0">
                <UserX className="h-5 w-5" />
              </div>
              <button
                type="button"
                disabled={!!busyUid}
                onClick={() => setKickDraftTarget(null)}
                aria-label="닫기"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <h3 id="kick-modal-title" className="mt-4 text-lg font-semibold text-slate-900">
              계정 추방하기
            </h3>
            <p className="mt-1 text-sm text-slate-600 leading-relaxed">
              <span className="font-semibold text-slate-900">{kickDraftTarget.displayName}</span>{' '}
              계정을 추방하면 8반 커뮤니티 접근이 즉시 차단되고,{' '}
              <span className="font-medium text-slate-800">우리반 친구들</span> 목록에서도 삭제됩니다.
            </p>

            <form onSubmit={handleConfirmKick} className="mt-4 space-y-4">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="kick-reason-input" className="text-xs font-medium text-slate-600">
                    추방 사유 (선택)
                  </label>
                  <span className="text-xs text-slate-400 tabular-nums">
                    {kickReasonInput.length}/{VALIDATION_LIMITS.POST_BAN_REASON_MAX}
                  </span>
                </div>
                <input
                  id="kick-reason-input"
                  type="text"
                  value={kickReasonInput}
                  maxLength={VALIDATION_LIMITS.POST_BAN_REASON_MAX}
                  onChange={(e) => setKickReasonInput(e.target.value)}
                  placeholder="예: 지속적인 커뮤니티 규칙 위반"
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:bg-white focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={!!busyUid}
                  onClick={() => setKickDraftTarget(null)}
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  취소
                </button>
                <button
                  type="submit"
                  disabled={!!busyUid}
                  className="min-h-[44px] px-5 py-2 rounded-xl bg-rose-600 text-sm font-medium text-white hover:bg-rose-700 disabled:opacity-60 cursor-pointer"
                >
                  {busyUid ? '추방 중...' : '계정 추방하기'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
