import React, { useState } from 'react';
import { Download, Share, PlusSquare, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-blue-700 text-white font-medium hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
          compact ? 'px-3.5 py-2 text-xs' : 'w-full px-4 py-2.5 text-sm'
        }`}
      >
        <Download className="h-4 w-4 shrink-0" />
        <span>앱으로 설치</span>
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setShowIOSGuide(true)}
        className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white text-slate-800 font-medium hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
          compact ? 'px-3.5 py-2 text-xs' : 'w-full px-4 py-2.5 text-sm'
        }`}
      >
        <Smartphone className="h-4 w-4 text-blue-700 shrink-0" />
        <span>{isIOS ? 'iPhone 홈 화면에 추가' : 'iOS · 모바일 앱 설치 안내'}</span>
      </button>

      {showIOSGuide && (
        <div
          className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-slate-900/50 backdrop-blur-sm p-0 md:p-4"
          onClick={() => setShowIOSGuide(false)}
        >
          <div
            className="w-full md:max-w-md rounded-t-3xl md:rounded-2xl bg-white p-6 pb-8 md:pb-6 shadow-xl border border-slate-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-slate-200 md:hidden" />
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="text-lg font-semibold text-slate-900">iOS (iPhone · iPad) 설치 방법</h3>
                <p className="mt-1 text-sm text-slate-600">
                  별도 앱스토어 없이 Safari에서 홈 화면에 추가해 앱처럼 바로 열 수 있습니다.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                aria-label="닫기"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-800 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <ol className="mt-5 space-y-3 text-sm text-slate-700">
              <li className="flex items-start gap-3 rounded-xl bg-slate-50 p-3.5 border border-slate-100">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-blue-700 text-xs font-semibold text-white tabular-nums">
                  1
                </span>
                <div className="leading-relaxed">
                  iPhone Safari 화면 하단(또는 상단)의{' '}
                  <span className="inline-flex items-center gap-1 font-semibold text-slate-900">
                    <Share className="h-4 w-4 text-blue-700" /> 공유
                  </span>{' '}
                  버튼을 누르세요.
                </div>
              </li>
              <li className="flex items-start gap-3 rounded-xl bg-slate-50 p-3.5 border border-slate-100">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-blue-700 text-xs font-semibold text-white tabular-nums">
                  2
                </span>
                <div className="leading-relaxed">
                  목록을 아래로 내려{' '}
                  <span className="inline-flex items-center gap-1 font-semibold text-slate-900">
                    <PlusSquare className="h-4 w-4 text-blue-700" /> 홈 화면에 추가
                  </span>
                  를 선택하세요.
                </div>
              </li>
              <li className="flex items-start gap-3 rounded-xl bg-slate-50 p-3.5 border border-slate-100">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-blue-700 text-xs font-semibold text-white tabular-nums">
                  3
                </span>
                <div className="leading-relaxed">
                  오른쪽 위 <strong className="text-slate-900">추가</strong>를 누르면 홈 화면에{' '}
                  <strong className="text-slate-900">8반 커뮤니티</strong> 아이콘이 생성됩니다.
                </div>
              </li>
            </ol>

            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="mt-5 w-full min-h-[44px] rounded-xl bg-slate-900 py-2.5 text-sm font-medium text-white hover:bg-slate-800 transition-colors cursor-pointer"
            >
              확인했어요
            </button>
          </div>
        </div>
      )}
    </>
  );
};
