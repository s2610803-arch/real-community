import React, { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import {
  Ban,
  Flag,
  Heart,
  Home,
  LogIn,
  LogOut,
  Megaphone,
  MessageCircle,
  PenSquare,
  Pin,
  Search,
  Shield,
  Trash2,
  Users,
  UserX,
} from 'lucide-react';
import { AdminPanel } from './components/AdminPanel';
import { DeleteConfirmModal } from './components/DeleteConfirmModal';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PostComposerModal } from './components/PostComposerModal';
import { PostDetailModal } from './components/PostDetailModal';
import { PostMediaImage } from './components/PostMediaImage';
import { PWAInstallButton } from './components/PWAInstallButton';
import { ReportModal, ReportTargetPayload } from './components/ReportModal';
import { PendingReflectionAction, ThoughtfulActionModal } from './components/ThoughtfulActionModal';
import {
  auth,
  BOOTSTRAPPED_ADMIN_EMAIL,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
  POST_CATEGORIES,
  PostCategory,
} from './firebase';
import {
  checkIsAdmin,
  createPost,
  deletePostAsAdmin,
  fetchMyKickStatus,
  fetchUserLikeState,
  loadPublicMembers,
  submitReport,
  syncUserProfile,
  toggleLikePost,
  togglePinPost,
  updatePost,
} from './services/communityService';
import {
  CategoryFilter,
  KickedUserItem,
  MobileSection,
  PostBanItem,
  PostItem,
  PublicUserItem,
} from './types';
import {
  formatKoreanFullDate,
  formatKoreanTime,
  formatRemainingTime,
  isPostBanActive,
} from './utils/dateFormat';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [authError, setAuthError] = useState('');
  const [signingIn, setSigningIn] = useState(false);

  const [posts, setPosts] = useState<PostItem[]>([]);
  const [postsLoading, setPostsLoading] = useState(false);
  const [members, setMembers] = useState<PublicUserItem[]>([]);
  const [membersLoading, setMembersLoading] = useState(false);

  const [likedMap, setLikedMap] = useState<Record<string, boolean>>({});
  const checkedLikesRef = useRef<Set<string>>(new Set());

  const [activeSection, setActiveSection] = useState<MobileSection>('feed');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('전체');
  const [searchQuery, setSearchQuery] = useState('');

  const [composerOpen, setComposerOpen] = useState(false);
  const [editingPost, setEditingPost] = useState<PostItem | null>(null);
  const [selectedPostId, setSelectedPostId] = useState<string | null>(null);
  const [postToDelete, setPostToDelete] = useState<PostItem | null>(null);
  const [reportTarget, setReportTarget] = useState<ReportTargetPayload | null>(null);
  const [pendingReportsCount, setPendingReportsCount] = useState(0);
  const [postBanInfo, setPostBanInfo] = useState<PostBanItem | null>(null);
  const [kickInfo, setKickInfo] = useState<KickedUserItem | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [pendingReflection, setPendingReflection] = useState<PendingReflectionAction | null>(null);
  const [actionMessage, setActionMessage] = useState('');

  // Auth Readiness Gate
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      checkedLikesRef.current.clear();
      setLikedMap({});
      setKickInfo(null);

      if (nextUser && nextUser.emailVerified) {
        try {
          if (nextUser.email !== BOOTSTRAPPED_ADMIN_EMAIL) {
            const kicked = await fetchMyKickStatus(nextUser.uid);
            if (kicked) {
              setKickInfo(kicked);
              setIsAdmin(false);
              setAuthReady(true);
              return;
            }
          }

          await syncUserProfile(nextUser);
          const adminFlag = await checkIsAdmin(nextUser);
          setIsAdmin(adminFlag);
        } catch (err) {
          console.error('Auth sync error:', err);
          setIsAdmin(false);
        }
      } else {
        setIsAdmin(false);
      }
      setAuthReady(true);
    });

    return unsubscribe;
  }, []);

  const isKicked = !!kickInfo && user?.email !== BOOTSTRAPPED_ADMIN_EMAIL;

  // Live listener for current user's expulsion status
  useEffect(() => {
    if (!authReady || !user || !user.emailVerified || user.email === BOOTSTRAPPED_ADMIN_EMAIL) {
      return;
    }

    const path = `kicked_users/${user.uid}`;
    const unsubscribe = onSnapshot(
      doc(db, 'kicked_users', user.uid),
      (snapshot) => {
        if (snapshot.exists()) {
          setKickInfo(snapshot.data() as KickedUserItem);
          setIsAdmin(false);
          setSelectedPostId(null);
          setComposerOpen(false);
          setReportTarget(null);
        } else {
          setKickInfo(null);
        }
      },
      (err) => {
        handleFirestoreError(err, OperationType.GET, path);
      },
    );

    return unsubscribe;
  }, [authReady, user?.uid, user?.email, user?.emailVerified]);

  // Live Posts Feed (gated on authReady + verified + non-kicked user)
  useEffect(() => {
    if (!authReady || !user || !user.emailVerified || isKicked) {
      setPosts([]);
      return;
    }

    setPostsLoading(true);
    const path = 'posts';
    const postsQuery = query(
      collection(db, path),
      where('visibility', '==', 'class'),
      limit(150),
    );

    const unsubscribe = onSnapshot(
      postsQuery,
      (snapshot) => {
        const loaded: PostItem[] = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<PostItem, 'id'>),
        }));
        setPosts(loaded);
        setPostsLoading(false);
      },
      (err) => {
        setPostsLoading(false);
        handleFirestoreError(err, OperationType.LIST, path);
      },
    );

    return unsubscribe;
  }, [authReady, user?.uid, user?.emailVerified, isKicked]);

  // Check user's like state lazily for newly loaded posts
  useEffect(() => {
    if (!user || !user.emailVerified || isKicked || posts.length === 0) return;

    const unchecked = posts.filter((p) => !checkedLikesRef.current.has(p.id));
    if (unchecked.length === 0) return;

    unchecked.forEach((p) => checkedLikesRef.current.add(p.id));

    void Promise.all(
      unchecked.map(async (p) => {
        try {
          const liked = await fetchUserLikeState(p.id, user.uid);
          return [p.id, liked] as const;
        } catch {
          return [p.id, false] as const;
        }
      }),
    ).then((results) => {
      setLikedMap((prev) => {
        const next = { ...prev };
        results.forEach(([id, liked]) => {
          next[id] = liked;
        });
        return next;
      });
    });
  }, [posts, user?.uid, user?.emailVerified, isKicked]);

  // Load classmate directory when opening Members tab or sidebar count
  useEffect(() => {
    if (!authReady || !user || !user.emailVerified || isKicked) {
      setMembers([]);
      return;
    }

    setMembersLoading(true);
    void loadPublicMembers()
      .then((list) => setMembers(list))
      .finally(() => setMembersLoading(false));
  }, [authReady, user?.uid, user?.emailVerified, isKicked, activeSection === 'members']);

  // Live pending reports count for Admins
  useEffect(() => {
    if (!authReady || !user || !user.emailVerified || !isAdmin || isKicked) {
      setPendingReportsCount(0);
      return;
    }

    const path = 'reports';
    const pendingQuery = query(
      collection(db, path),
      where('status', '==', 'pending'),
      limit(100),
    );

    const unsubscribe = onSnapshot(
      pendingQuery,
      (snapshot) => {
        setPendingReportsCount(snapshot.size);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, path);
      },
    );

    return unsubscribe;
  }, [authReady, user?.uid, user?.emailVerified, isAdmin, isKicked]);

  // Live current user's post-ban status
  useEffect(() => {
    if (!authReady || !user || !user.emailVerified || isKicked) {
      setPostBanInfo(null);
      return;
    }

    const path = `post_bans/${user.uid}`;
    const unsubscribe = onSnapshot(
      doc(db, 'post_bans', user.uid),
      (snapshot) => {
        if (snapshot.exists()) {
          setPostBanInfo(snapshot.data() as PostBanItem);
        } else {
          setPostBanInfo(null);
        }
      },
      (err) => {
        handleFirestoreError(err, OperationType.GET, path);
      },
    );

    return unsubscribe;
  }, [authReady, user?.uid, user?.emailVerified, isKicked]);

  // Keep countdown & automatic expiry live when a timed post restriction is active
  useEffect(() => {
    const expiresAt = postBanInfo?.expiresAt;
    if (!expiresAt) return;

    const current = Date.now();
    setNowMs(current);
    const remainingMs = expiresAt.toMillis() - current;
    if (remainingMs <= 0) return;

    const intervalId = window.setInterval(() => {
      setNowMs(Date.now());
    }, 30000);

    const expiryTimeoutId = window.setTimeout(() => {
      setNowMs(Date.now());
    }, remainingMs + 250);

    return () => {
      window.clearInterval(intervalId);
      window.clearTimeout(expiryTimeoutId);
    };
  }, [postBanInfo?.expiresAt]);

  const isPostBanned = !isAdmin && isPostBanActive(postBanInfo, nowMs);

  const selectedPost = useMemo(
    () => posts.find((p) => p.id === selectedPostId) || null,
    [posts, selectedPostId],
  );

  const visiblePosts = useMemo(() => {
    const base = posts.filter((post) => {
      if (activeSection === 'notices' && post.category !== '공지') return false;
      if (activeSection === 'feed' && categoryFilter !== '전체' && post.category !== categoryFilter) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        return (
          post.title.toLowerCase().includes(q) ||
          post.content.toLowerCase().includes(q) ||
          post.authorName.toLowerCase().includes(q)
        );
      }
      return true;
    });

    return [...base].sort((a, b) => {
      if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
      const aTime = a.createdAt ? a.createdAt.toMillis() : Date.now();
      const bTime = b.createdAt ? b.createdAt.toMillis() : Date.now();
      return bTime - aTime;
    });
  }, [posts, activeSection, categoryFilter, searchQuery]);

  const totalLikesCount = useMemo(
    () => posts.reduce((acc, p) => acc + (p.likeCount || 0), 0),
    [posts],
  );

  const showToast = (msg: string) => {
    setActionMessage(msg);
    window.setTimeout(() => {
      setActionMessage((prev) => (prev === msg ? '' : prev));
    }, 3200);
  };

  const handleSignIn = async () => {
    setSigningIn(true);
    setAuthError('');
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const code = (err as { code?: string }).code || '';
      if (code === 'auth/popup-blocked') {
        setAuthError('브라우저에서 로그인 팝업이 차단되었습니다. 팝업 허용 후 다시 시도해 주세요.');
      } else if (code !== 'auth/popup-closed-by-user') {
        setAuthError('로그인 중 문제가 발생했습니다. 잠시 후 다시 시도해 주세요.');
      }
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setSelectedPostId(null);
    setActiveSection('feed');
  };

  const openComposerForNew = () => {
    if (isPostBanned) {
      showToast('관리자에 의해 게시글 작성이 제한된 계정입니다.');
      return;
    }
    setEditingPost(null);
    setComposerOpen(true);
  };

  const handleSavePost = async (data: {
    title: string;
    content: string;
    category: PostCategory;
    isPinned: boolean;
    photoFile: File | null;
    removePhoto: boolean;
  }) => {
    if (!user) return;
    if (editingPost) {
      await updatePost(
        editingPost.id,
        {
          ...data,
          existingImageUrl: editingPost.imageUrl,
          existingMediaId: editingPost.mediaId,
        },
        isAdmin,
        user,
      );
      showToast('게시글이 수정되었습니다.');
    } else {
      if (isPostBanned) {
        throw new Error('관리자에 의해 게시글 작성이 제한된 계정입니다.');
      }
      await createPost(user, data, isAdmin);
      showToast('새 게시글이 등록되었습니다.');
    }
  };

  const handleToggleLike = async (postId: string) => {
    if (!user) return;
    const prevLiked = !!likedMap[postId];
    setLikedMap((prev) => ({ ...prev, [postId]: !prevLiked }));
    try {
      const serverLiked = await toggleLikePost(postId, user.uid);
      setLikedMap((prev) => ({ ...prev, [postId]: serverLiked }));
    } catch (err) {
      setLikedMap((prev) => ({ ...prev, [postId]: prevLiked }));
      throw err;
    }
  };

  const handleLikeIntent = async (post: PostItem) => {
    if (!user) return;
    if (likedMap[post.id]) {
      await handleToggleLike(post.id);
      return;
    }
    setPendingReflection({ type: 'like', post });
  };

  const handleTogglePin = async (post: PostItem) => {
    if (!isAdmin) return;
    await togglePinPost(post.id, !post.isPinned);
    showToast(post.isPinned ? '상단 고정이 해제되었습니다.' : '게시글을 상단에 고정했습니다.');
  };

  const handleConfirmDelete = async (postId: string) => {
    if (!isAdmin) return;
    await deletePostAsAdmin(postId, postToDelete?.mediaId);
    if (selectedPostId === postId) {
      setSelectedPostId(null);
    }
    setPostToDelete(null);
    showToast('관리자 권한으로 게시글을 삭제했습니다.');
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="text-center space-y-2">
          <div className="mx-auto h-8 w-8 rounded-full border-2 border-blue-700 border-t-transparent animate-spin" />
          <p className="text-sm text-slate-600">8반 커뮤니티를 불러오는 중입니다...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 pb-20 md:pb-10">
      {/* Desktop Header (Top Bar Contract: 3 zones) */}
      <header className="hidden md:block sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Title */}
          <button
            type="button"
            onClick={() => {
              setActiveSection('feed');
              setCategoryFilter('전체');
            }}
            className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            8반 커뮤니티
          </button>

          {/* Zone 2: Single-line Text Navigation Links */}
          {user && !isKicked ? (
            <nav className="flex items-center gap-7 text-sm font-medium">
              <button
                type="button"
                onClick={() => setActiveSection('feed')}
                className={`py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  activeSection === 'feed'
                    ? 'text-blue-700 border-b-2 border-blue-700'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                전체 피드
              </button>
              <button
                type="button"
                onClick={() => setActiveSection('notices')}
                className={`py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  activeSection === 'notices'
                    ? 'text-blue-700 border-b-2 border-blue-700'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                공지사항
              </button>
              <button
                type="button"
                onClick={() => setActiveSection('members')}
                className={`py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  activeSection === 'members'
                    ? 'text-blue-700 border-b-2 border-blue-700'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                우리반 친구들
              </button>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => setActiveSection('admin')}
                  className={`py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    activeSection === 'admin'
                      ? 'text-blue-700 border-b-2 border-blue-700'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  관리자 설정
                  {pendingReportsCount > 0 && (
                    <span className="ml-1 tabular-nums font-semibold text-rose-600">
                      ({pendingReportsCount})
                    </span>
                  )}
                </button>
              )}
            </nav>
          ) : (
            <div />
          )}

          {/* Zone 3: Single Primary Action */}
          <div className="shrink-0">
            {user && isKicked ? (
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="min-h-[40px] inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogOut className="h-4 w-4" />
                <span>로그아웃</span>
              </button>
            ) : user ? (
              <button
                type="button"
                onClick={openComposerForNew}
                className={`min-h-[40px] inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isPostBanned
                    ? 'border border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                    : 'bg-blue-700 text-white hover:bg-blue-800'
                }`}
              >
                {isPostBanned ? <Ban className="h-4 w-4" /> : <PenSquare className="h-4 w-4" />}
                <span>{isPostBanned ? '작성 제한됨' : '글쓰기'}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void handleSignIn()}
                disabled={signingIn}
                className="min-h-[40px] inline-flex items-center gap-2 rounded-xl bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogIn className="h-4 w-4" />
                <span>{signingIn ? '로그인 중...' : 'Google 로그인'}</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Mobile Sticky Top App Bar (<= 48px) */}
      <header className="md:hidden sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200 pt-safe">
        <div className="h-12 px-4 flex items-center justify-between gap-4">
          <span className="font-display text-base font-bold text-slate-900 whitespace-nowrap shrink-0">
            8반 커뮤니티
          </span>
          {user && isKicked ? (
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>로그아웃</span>
            </button>
          ) : user ? (
            <button
              type="button"
              onClick={openComposerForNew}
              className={`min-h-[36px] inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                isPostBanned
                  ? 'border border-amber-200 bg-amber-50 text-amber-800'
                  : 'bg-blue-700 text-white'
              }`}
            >
              {isPostBanned ? <Ban className="h-3.5 w-3.5" /> : <PenSquare className="h-3.5 w-3.5" />}
              <span>{isPostBanned ? '제한됨' : '글쓰기'}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void handleSignIn()}
              disabled={signingIn}
              className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-medium text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogIn className="h-3.5 w-3.5" />
              <span>로그인</span>
            </button>
          )}
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-6xl mx-auto px-4 md:px-6 pt-5 md:pt-8">
        {!user ? (
          /* Signed-out Landing View */
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch py-4 md:py-10">
            <section className="lg:col-span-7 flex flex-col justify-center rounded-2xl bg-white border border-slate-200 p-6 md:p-10">
              <p className="text-xs font-semibold text-blue-700 tracking-wide">
                반 친구 전용 소통 공간
              </p>
              <h1 className="mt-3 text-3xl md:text-4xl font-bold text-slate-900 leading-tight">
                우리 반 소식과 이야기를 한곳에서 나누세요
              </h1>
              <p className="mt-4 text-base text-slate-600 leading-relaxed max-w-xl">
                수업 공지부터 자유로운 일상 이야기, 질문까지 반 친구들과 편하게 올리고 공감과
                댓글로 소통할 수 있습니다. iPhone Safari에서도 홈 화면에 추가해 바로 사용할 수
                있습니다.
              </p>

              <div className="mt-8 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                <button
                  type="button"
                  onClick={() => void handleSignIn()}
                  disabled={signingIn}
                  className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 px-6 py-3 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60 transition-colors cursor-pointer"
                >
                  <LogIn className="h-4 w-4" />
                  <span>{signingIn ? 'Google 계정 확인 중...' : 'Google 계정으로 반 입장하기'}</span>
                </button>
                <div className="sm:w-auto">
                  <PWAInstallButton />
                </div>
              </div>

              {authError && (
                <p role="alert" className="mt-4 text-sm font-medium text-rose-600">
                  {authError}
                </p>
              )}
            </section>

            <section className="lg:col-span-5 rounded-2xl bg-white border border-slate-200 p-6 md:p-8 flex flex-col justify-between">
              <div className="space-y-5">
                <h2 className="text-base font-semibold text-slate-900">주요 기능 안내</h2>
                <div className="space-y-4 divide-y divide-slate-100">
                  <div className="pt-1">
                    <h3 className="text-sm font-semibold text-slate-900">게시글 작성 및 말머리 분류</h3>
                    <p className="mt-1 text-sm text-slate-600">
                      자유, 질문, 정보 말머리로 글을 올리고 공지사항은 상단에 고정해 놓치지 않도록 보여줍니다.
                    </p>
                  </div>
                  <div className="pt-4">
                    <h3 className="text-sm font-semibold text-slate-900">공감 및 실시간 댓글</h3>
                    <p className="mt-1 text-sm text-slate-600">
                      친구들의 글에 하트 공감을 누르고 댓글로 바로 의견을 나눌 수 있습니다.
                    </p>
                  </div>
                  <div className="pt-4">
                    <h3 className="text-sm font-semibold text-slate-900">관리자 전용 게시물 관리</h3>
                    <p className="mt-1 text-sm text-slate-600">
                      부적절한 게시글 삭제 권한은 지정된 반 관리자에게만 부여되어 안전하게 운영됩니다.
                    </p>
                  </div>
                  <div className="pt-4">
                    <h3 className="text-sm font-semibold text-slate-900">iOS · 모바일 웹앱 최적화</h3>
                    <p className="mt-1 text-sm text-slate-600">
                      아이폰 Safari와 안드로이드, PC 브라우저 모두에서 깔끔하고 빠르게 동작합니다.
                    </p>
                  </div>
                </div>
              </div>
            </section>
          </div>
        ) : isKicked ? (
          /* Expelled Account Notice */
          <div className="max-w-lg mx-auto py-12">
            <section className="rounded-2xl bg-white border border-rose-200 p-6 md:p-8 text-center space-y-4">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
                <UserX className="h-6 w-6" />
              </div>
              <h1 className="text-xl font-bold text-slate-900">
                8반 커뮤니티에서 추방된 계정입니다
              </h1>
              <p className="text-sm text-slate-600 leading-relaxed">
                최고 관리자에 의해 커뮤니티 이용이 제한되었으며, 우리반 친구들 목록에서도 제외되었습니다.
              </p>
              {kickInfo?.reason && (
                <div className="rounded-xl bg-rose-50/70 border border-rose-200/80 px-4 py-3 text-xs text-rose-800">
                  추방 사유: {kickInfo.reason}
                </div>
              )}
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="min-h-[44px] w-full inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-medium text-white hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <LogOut className="h-4 w-4" />
                <span>다른 계정으로 로그인 (로그아웃)</span>
              </button>
            </section>
          </div>
        ) : (
          /* Authenticated Community Workspace */
          <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-8 items-start">
            {/* Primary Column */}
            <div className="min-w-0 space-y-5">
              {/* Mobile Quick Profile & Install Strip */}
              <div className="md:hidden flex items-center justify-between gap-3 rounded-2xl bg-white border border-slate-200 px-4 py-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 truncate">
                    <span className="truncate">{user.displayName || '반 친구'}</span>
                    {isAdmin && (
                      <span className="text-xs font-medium text-blue-700 shrink-0">관리자</span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 truncate">{user.email}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <PWAInstallButton compact />
                  <button
                    type="button"
                    onClick={() => void handleSignOut()}
                    aria-label="로그아웃"
                    className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
                  >
                    <LogOut className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {isPostBanned && (
                <div
                  role="status"
                  className="rounded-2xl bg-amber-50 border border-amber-200 px-5 py-4 flex items-start gap-3"
                >
                  <Ban className="h-5 w-5 text-amber-700 shrink-0 mt-0.5" />
                  <div className="space-y-1 text-sm">
                    <p className="font-semibold text-amber-900">
                      {postBanInfo?.expiresAt
                        ? '관리자에 의해 새 게시글 작성이 일시 제한된 계정입니다.'
                        : '관리자에 의해 새 게시글 작성이 제한된 계정입니다.'}
                    </p>
                    {postBanInfo?.expiresAt && (
                      <p className="text-xs font-medium text-amber-900 tabular-nums">
                        해제 예정: {formatKoreanFullDate(postBanInfo.expiresAt)} (
                        {formatRemainingTime(postBanInfo.expiresAt, nowMs)})
                      </p>
                    )}
                    {postBanInfo?.reason && (
                      <p className="text-xs text-amber-800">사유: {postBanInfo.reason}</p>
                    )}
                    <p className="text-xs text-amber-800/90">
                      게시글 열람과 공감·댓글 참여는 가능하며, 해제 문의는 반 관리자에게 요청해 주세요.
                    </p>
                  </div>
                </div>
              )}

              {activeSection === 'admin' && isAdmin ? (
                <AdminPanel
                  currentAdminUid={user.uid}
                  currentAdminEmail={user.email || ''}
                  onOpenPost={(postId) => {
                    const exists = posts.some((p) => p.id === postId);
                    if (!exists) {
                      showToast('이미 삭제되었거나 존재하지 않는 게시글입니다.');
                      return;
                    }
                    setSelectedPostId(postId);
                  }}
                  onStatusMessage={showToast}
                  onMemberListChanged={() => {
                    void loadPublicMembers().then((list) => setMembers(list));
                  }}
                />
              ) : activeSection === 'members' ? (
                <section className="rounded-2xl bg-white border border-slate-200 p-6">
                  <div className="flex items-center justify-between pb-4 border-b border-slate-100">
                    <div>
                      <h1 className="text-lg font-semibold text-slate-900">우리반 친구들</h1>
                      <p className="mt-0.5 text-sm text-slate-600">
                        함께 커뮤니티에 참여한 반 구성원 목록입니다.
                      </p>
                    </div>
                    <span className="text-sm font-semibold text-slate-700 tabular-nums">
                      {members.length}명
                    </span>
                  </div>
                  {membersLoading ? (
                    <p className="py-10 text-center text-sm text-slate-500">목록을 불러오는 중입니다...</p>
                  ) : members.length === 0 ? (
                    <p className="py-10 text-center text-sm text-slate-500">아직 참여한 친구가 없습니다.</p>
                  ) : (
                    <ul className="divide-y divide-slate-100 mt-2">
                      {members.map((m) => (
                        <li key={m.uid} className="flex items-center justify-between gap-4 py-3.5">
                          <div className="flex items-center gap-3 min-w-0">
                            {m.photoURL ? (
                              <img
                                src={m.photoURL}
                                alt={m.displayName}
                                referrerPolicy="no-referrer"
                                className="h-10 w-10 rounded-full object-cover bg-slate-100 shrink-0"
                              />
                            ) : (
                              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-blue-50 text-sm font-semibold text-blue-700 shrink-0">
                                {m.displayName.slice(0, 1)}
                              </div>
                            )}
                            <span className="text-sm font-medium text-slate-900 truncate">
                              {m.displayName}
                            </span>
                          </div>
                          <span className="text-xs text-slate-400 shrink-0">
                            {formatKoreanTime(m.joinedAt)} 참여
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              ) : (
                <>
                  {/* Filter & Search Toolbar */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    {activeSection === 'feed' ? (
                      <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-200/60 overflow-x-auto">
                        {(['전체', ...POST_CATEGORIES] as CategoryFilter[]).map((cat) => {
                          const active = categoryFilter === cat;
                          return (
                            <button
                              key={cat}
                              type="button"
                              onClick={() => setCategoryFilter(cat)}
                              className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                                active
                                  ? 'bg-white text-slate-900 shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900'
                              }`}
                            >
                              {cat}
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <h1 className="text-lg font-bold text-slate-900">반 공지사항</h1>
                    )}

                    <div className="relative sm:w-64">
                      <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="search"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="제목, 내용, 작성자 검색"
                        className="w-full min-h-[42px] rounded-xl border border-slate-200 bg-white pl-10 pr-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Posts Feed */}
                  {postsLoading ? (
                    <div className="space-y-3">
                      {[1, 2, 3].map((n) => (
                        <div
                          key={n}
                          className="rounded-2xl bg-white border border-slate-200 p-5 space-y-3"
                        >
                          <div className="h-3 w-32 rounded bg-slate-100" />
                          <div className="h-5 w-2/3 rounded bg-slate-100" />
                          <div className="h-4 w-full rounded bg-slate-100" />
                        </div>
                      ))}
                    </div>
                  ) : visiblePosts.length === 0 ? (
                    <div className="rounded-2xl bg-white border border-slate-200 p-10 text-center">
                      <p className="text-base font-semibold text-slate-900">
                        {searchQuery.trim()
                          ? '검색 결과가 없습니다'
                          : activeSection === 'notices'
                            ? '등록된 공지사항이 없습니다'
                            : '아직 올라온 게시글이 없습니다'}
                      </p>
                      <p className="mt-1.5 text-sm text-slate-500">
                        첫 번째 게시글을 작성해 반 친구들과 이야기를 시작해 보세요.
                      </p>
                      {!isPostBanned && (
                        <button
                          type="button"
                          onClick={openComposerForNew}
                          className="mt-5 min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-blue-700 px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-800 transition-colors cursor-pointer"
                        >
                          <PenSquare className="h-4 w-4" />
                          <span>첫 게시글 작성하기</span>
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-3.5">
                      {visiblePosts.map((post) => {
                        const isLiked = !!likedMap[post.id];
                        return (
                          <article
                            key={post.id}
                            className="rounded-2xl bg-white border border-slate-200/90 p-5 hover:border-slate-300 transition-colors"
                          >
                            {/* Unboxed Metadata Line (Zero-Pill Rule) */}
                            <div className="flex items-center justify-between gap-3">
                              <div className="flex items-center gap-2 text-xs text-slate-500 min-w-0">
                                <span
                                  className={`font-semibold shrink-0 ${
                                    post.category === '공지' ? 'text-blue-700' : 'text-slate-700'
                                  }`}
                                >
                                  {post.category}
                                </span>
                                {post.isPinned && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="inline-flex items-center gap-1 font-medium text-blue-700 shrink-0">
                                      <Pin className="h-3 w-3" />
                                      고정
                                    </span>
                                  </>
                                )}
                                <span aria-hidden="true">·</span>
                                <span className="truncate font-medium text-slate-700">
                                  {post.authorName}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span className="shrink-0">{formatKoreanTime(post.createdAt)}</span>
                              </div>

                              {isAdmin && (
                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => void handleTogglePin(post)}
                                    aria-label={post.isPinned ? '고정 해제' : '상단 고정'}
                                    className="min-h-[36px] px-2 rounded-lg text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-blue-700 transition-colors cursor-pointer"
                                  >
                                    {post.isPinned ? '고정해제' : '고정'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setPostToDelete(post)}
                                    aria-label="부적절한 게시글 삭제"
                                    className="min-h-[36px] inline-flex items-center gap-1 px-2 rounded-lg text-xs font-medium text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                    <span>삭제</span>
                                  </button>
                                </div>
                              )}
                            </div>

                            {/* Clickable Post Body */}
                            <button
                              type="button"
                              onClick={() => setSelectedPostId(post.id)}
                              className="mt-2.5 block w-full text-left cursor-pointer focus:outline-none group"
                            >
                              <h2 className="text-base md:text-lg font-semibold text-slate-900 group-hover:text-blue-700 transition-colors leading-snug">
                                {post.title}
                              </h2>
                              <p className="mt-1.5 text-sm text-slate-600 leading-relaxed line-clamp-3 whitespace-pre-line">
                                {post.content}
                              </p>
                              {(post.imageUrl || post.mediaId) && (
                                <PostMediaImage
                                  imageUrl={post.imageUrl}
                                  mediaId={post.mediaId}
                                  alt={post.title}
                                  className="mt-3 max-h-72"
                                />
                              )}
                            </button>

                            {/* Bottom Actions: Empathy, Comments & Report */}
                            <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
                              <div className="flex items-center gap-3">
                                <button
                                  type="button"
                                  onClick={() => void handleLikeIntent(post)}
                                  aria-pressed={isLiked}
                                  className={`min-h-[40px] inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                                    isLiked
                                      ? 'bg-rose-50 text-rose-600'
                                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                                  }`}
                                >
                                  <Heart
                                    className={`h-4 w-4 ${isLiked ? 'fill-rose-600 text-rose-600' : ''}`}
                                  />
                                  <span>공감</span>
                                  <span className="tabular-nums font-semibold">{post.likeCount}</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => setSelectedPostId(post.id)}
                                  className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer"
                                >
                                  <MessageCircle className="h-4 w-4" />
                                  <span>댓글</span>
                                  <span className="tabular-nums font-semibold">{post.commentCount}</span>
                                </button>
                              </div>

                              {post.authorId !== user.uid && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setReportTarget({
                                      targetType: 'post',
                                      targetId: post.id,
                                      postId: post.id,
                                      targetTitle: post.title,
                                      targetAuthorId: post.authorId,
                                      targetAuthorName: post.authorName,
                                    })
                                  }
                                  aria-label="게시글 신고"
                                  className="min-h-[40px] inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-medium text-slate-400 hover:bg-amber-50 hover:text-amber-700 transition-colors cursor-pointer"
                                >
                                  <Flag className="h-3.5 w-3.5" />
                                  <span>신고</span>
                                </button>
                              )}
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Desktop Sidebar */}
            <aside className="hidden lg:block space-y-5 sticky top-24">
              {/* Profile Card */}
              <div className="rounded-2xl bg-white border border-slate-200 p-5">
                <div className="flex items-center gap-3">
                  {user.photoURL ? (
                    <img
                      src={user.photoURL}
                      alt={user.displayName || '프로필'}
                      referrerPolicy="no-referrer"
                      className="h-11 w-11 rounded-full object-cover bg-slate-100 shrink-0"
                    />
                  ) : (
                    <div className="flex h-11 w-11 items-center justify-center rounded-full bg-blue-50 text-sm font-bold text-blue-700 shrink-0">
                      {(user.displayName || '반').slice(0, 1)}
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-slate-900 truncate">
                        {user.displayName || '반 친구'}
                      </span>
                      <span
                        className={`text-xs font-medium shrink-0 ${
                          isAdmin ? 'text-blue-700' : 'text-slate-500'
                        }`}
                      >
                        {isAdmin ? '관리자' : '반 친구'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 truncate">{user.email}</p>
                  </div>
                </div>

                <div className="mt-5 grid grid-cols-3 gap-2 pt-4 border-t border-slate-100 text-center">
                  <div>
                    <div className="text-base font-bold text-slate-900 tabular-nums">
                      {posts.length}
                    </div>
                    <div className="text-[11px] text-slate-500">게시글</div>
                  </div>
                  <div>
                    <div className="text-base font-bold text-slate-900 tabular-nums">
                      {totalLikesCount}
                    </div>
                    <div className="text-[11px] text-slate-500">받은 공감</div>
                  </div>
                  <div>
                    <div className="text-base font-bold text-slate-900 tabular-nums">
                      {members.length}
                    </div>
                    <div className="text-[11px] text-slate-500">참여 친구</div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => void handleSignOut()}
                  className="mt-4 w-full min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors cursor-pointer"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>로그아웃</span>
                </button>
              </div>

              {/* iOS & PWA Install Card */}
              <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-3">
                <h2 className="text-sm font-semibold text-slate-900">iOS · 모바일에서 바로 열기</h2>
                <p className="text-xs text-slate-600 leading-relaxed">
                  iPhone Safari에서 홈 화면에 추가하면 앱처럼 전체 화면으로 빠르게 접속할 수 있습니다.
                </p>
                <PWAInstallButton />
              </div>

              {/* Moderation Policy Card */}
              <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-2">
                <h2 className="text-sm font-semibold text-slate-900">우리반 커뮤니티 약속</h2>
                <p className="text-xs text-slate-600 leading-relaxed">
                  모두가 기분 좋게 소통할 수 있도록 비방, 욕설, 도배 등 부적절한 게시글은 관리자만
                  삭제할 수 있습니다.
                </p>
              </div>
            </aside>
          </div>
        )}
      </main>

      {/* Mobile Bottom Tab Bar (Thumb Zone, <= 56px + safe area) */}
      {user && !isKicked && (
        <nav
          aria-label="하단 메뉴"
          className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-safe"
        >
          <div className="grid grid-cols-4 h-14 items-center">
            <button
              type="button"
              onClick={() => setActiveSection('feed')}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
                activeSection === 'feed' ? 'text-blue-700' : 'text-slate-500'
              }`}
            >
              <Home className="h-5 w-5" />
              <span className="text-[10px] font-medium">피드</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveSection('notices')}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
                activeSection === 'notices' ? 'text-blue-700' : 'text-slate-500'
              }`}
            >
              <Megaphone className="h-5 w-5" />
              <span className="text-[10px] font-medium">공지</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveSection('members')}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
                activeSection === 'members' ? 'text-blue-700' : 'text-slate-500'
              }`}
            >
              <Users className="h-5 w-5" />
              <span className="text-[10px] font-medium">친구</span>
            </button>

            {isAdmin ? (
              <button
                type="button"
                onClick={() => setActiveSection('admin')}
                className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
                  activeSection === 'admin' ? 'text-blue-700' : 'text-slate-500'
                }`}
              >
                <Shield className="h-5 w-5" />
                <span className="text-[10px] font-medium tabular-nums">
                  {pendingReportsCount > 0 ? `관리자 (${pendingReportsCount})` : '관리자'}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={openComposerForNew}
                className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
                  isPostBanned ? 'text-amber-700' : 'text-slate-500 hover:text-blue-700'
                }`}
              >
                {isPostBanned ? <Ban className="h-5 w-5" /> : <PenSquare className="h-5 w-5" />}
                <span className="text-[10px] font-medium">
                  {isPostBanned ? '제한됨' : '글쓰기'}
                </span>
              </button>
            )}
          </div>
        </nav>
      )}

      {/* Action Toast */}
      {actionMessage && (
        <div
          role="status"
          className="fixed bottom-20 md:bottom-6 right-4 z-50 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-medium text-white shadow-lg"
        >
          {actionMessage}
        </div>
      )}

      <OfflineIndicator />

      {/* Modals */}
      {!isKicked && (
        <>
          <PostComposerModal
            isOpen={composerOpen}
            isAdmin={isAdmin}
            editingPost={editingPost}
            onClose={() => {
              setComposerOpen(false);
              setEditingPost(null);
            }}
            onSubmit={handleSavePost}
          />

          <PostDetailModal
            post={selectedPost}
            currentUser={user}
            isAdmin={isAdmin}
            isLiked={selectedPost ? !!likedMap[selectedPost.id] : false}
            onClose={() => setSelectedPostId(null)}
            onToggleLike={async (postId) => {
              const target = posts.find((p) => p.id === postId);
              if (target) {
                await handleLikeIntent(target);
              }
            }}
            onEdit={(post) => {
              setEditingPost(post);
              setComposerOpen(true);
            }}
            onTogglePin={handleTogglePin}
            onRequestDeletePost={(post) => setPostToDelete(post)}
            onReport={(target) => setReportTarget(target)}
          />

          <ReportModal
            target={reportTarget}
            onClose={() => setReportTarget(null)}
            onSubmit={async ({ reason, detail }) => {
              if (!user || !reportTarget) return;
              await submitReport(user, {
                ...reportTarget,
                reason,
                detail,
              });
              showToast('신고가 관리자에게 접수되었습니다.');
            }}
          />

          <DeleteConfirmModal
            post={postToDelete}
            onCancel={() => setPostToDelete(null)}
            onConfirm={handleConfirmDelete}
          />

          <ThoughtfulActionModal
            pendingAction={pendingReflection}
            onCancel={() => setPendingReflection(null)}
            onConfirm={async () => {
              if (!pendingReflection) return;
              const postId = pendingReflection.post.id;
              setPendingReflection(null);
              await handleToggleLike(postId);
              showToast('따뜻한 공감을 전했습니다.');
            }}
          />
        </>
      )}
    </div>
  );
}
