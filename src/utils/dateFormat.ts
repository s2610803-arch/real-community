import { Timestamp } from 'firebase/firestore';

export function formatKoreanTime(ts: Timestamp | null): string {
  if (!ts) return '방금 전';
  const date = ts.toDate();
  const diffMs = Date.now() - date.getTime();
  const diffSec = Math.floor(diffMs / 1000);
  if (diffSec < 60) return '방금 전';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}분 전`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour}시간 전`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay < 7) return `${diffDay}일 전`;

  return date.toLocaleDateString('ko-KR', {
    month: 'short',
    day: 'numeric',
  });
}

export function formatKoreanFullDate(ts: Timestamp | null): string {
  if (!ts) return '방금 전';
  return ts.toDate().toLocaleString('ko-KR', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatKoreanShortDateTime(ts: Timestamp): string {
  return ts.toDate().toLocaleString('ko-KR', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function isPostBanActive(
  ban: { expiresAt?: Timestamp | null } | null | undefined,
  nowMs = Date.now(),
): boolean {
  if (!ban) return false;
  if (!ban.expiresAt) return true;
  return ban.expiresAt.toMillis() > nowMs;
}

export function formatRemainingTime(expiresAt: Timestamp, nowMs = Date.now()): string {
  const diffMs = Math.max(0, expiresAt.toMillis() - nowMs);
  const totalMinutes = Math.floor(diffMs / 60000);
  if (totalMinutes < 1) return '1분 미만 남음';
  if (totalMinutes < 60) return `${totalMinutes}분 남음`;
  const totalHours = Math.floor(totalMinutes / 60);
  const remMinutes = totalMinutes % 60;
  if (totalHours < 24) {
    return remMinutes > 0 ? `${totalHours}시간 ${remMinutes}분 남음` : `${totalHours}시간 남음`;
  }
  const days = Math.floor(totalHours / 24);
  const remHours = totalHours % 24;
  return remHours > 0 ? `${days}일 ${remHours}시간 남음` : `${days}일 남음`;
}
