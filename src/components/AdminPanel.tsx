import React, { useEffect, useState } from 'react';
import { ShieldCheck, ShieldOff, Users } from 'lucide-react';
import { BOOTSTRAPPED_ADMIN_EMAIL } from '../firebase';
import {
  grantAdminRole,
  loadAdminMembers,
  loadPrivateEmailsForAdmin,
  loadPublicMembers,
  revokeAdminRole,
} from '../services/communityService';
import { AdminMemberItem, PublicUserItem } from '../types';

interface AdminPanelProps {
  currentAdminUid: string;
}

export const AdminPanel: React.FC<AdminPanelProps> = ({ currentAdminUid }) => {
  const [members, setMembers] = useState<PublicUserItem[]>([]);
  const [admins, setAdmins] = useState<AdminMemberItem[]>([]);
  const [emailsByUid, setEmailsByUid] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [busyUid, setBusyUid] = useState<string | null>(null);

  const fetchAll = async () => {
    setLoading(true);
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
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchAll();
  }, []);

  const adminUidSet = new Set(admins.map((a) => a.uid));

  const handleGrant = async (member: PublicUserItem) => {
    setBusyUid(member.uid);
    try {
      await grantAdminRole(member, currentAdminUid);
      await fetchAll();
    } finally {
      setBusyUid(null);
    }
  };

  const handleRevoke = async (uid: string) => {
    setBusyUid(uid);
    try {
      await revokeAdminRole(uid);
      await fetchAll();
    } finally {
      setBusyUid(null);
    }
  };

  return (
    <section className="rounded-2xl bg-white border border-slate-200 p-6 shadow-xs">
      <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-100">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">반 관리자 권한 관리</h2>
          <p className="mt-1 text-sm text-slate-600">
            부적절한 게시글과 댓글을 삭제하고 공지를 고정할 수 있는 반 관리자(선생님·반장 등)를 지정합니다.
          </p>
        </div>
        <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 whitespace-nowrap shrink-0">
          <Users className="h-4 w-4" />
          <span className="tabular-nums">{members.length}명</span>
        </div>
      </div>

      {loading ? (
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
  );
};
