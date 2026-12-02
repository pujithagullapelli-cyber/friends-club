import { useEffect, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { Camera, Film, MessageCircle, User as UserIcon, Users } from 'lucide-react';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from './firebase';
import {
  BLUEPRINT_LIMITS,
  clampString,
  CLUB_IMAGES,
  sanitizeHandle,
  UserPublic,
} from './types/club';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LandingView } from './components/LandingView';
import { SocialFeedView } from './components/SocialFeedView';
import { ChatRoomsView } from './components/ChatRoomsView';
import { WatchPlayView } from './components/WatchPlayView';
import {
  MembersDirectoryView,
  ProfileSettingsView,
} from './components/MembersAndProfileView';

type ClubTab = 'feed' | 'chat' | 'watch' | 'members' | 'profile';

function FriendsClubWorkspace() {
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [currentUser, setCurrentUser] = useState<UserPublic | null>(null);
  const [members, setMembers] = useState<UserPublic[]>([]);
  const [activeTab, setActiveTab] = useState<ClubTab>('feed');
  const [focusComposerSignal, setFocusComposerSignal] = useState(0);
  const [directChatTarget, setDirectChatTarget] = useState<UserPublic | null>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setAuthUser(user);
      if (!user) {
        setCurrentUser(null);
        setMembers([]);
        setAuthReady(true);
        return;
      }

      if (!user.emailVerified) {
        setAuthError('Please verify your Google account email before entering Friends Club.');
        setAuthReady(true);
        return;
      }

      try {
        const publicRef = doc(db, 'users_public', user.uid);
        const privateRef = doc(db, 'users_private', user.uid);
        const [pubSnap, privSnap] = await Promise.all([getDoc(publicRef), getDoc(privateRef)]);

        const displayName = clampString(
          user.displayName || user.email?.split('@')[0] || 'Club Member',
          BLUEPRINT_LIMITS.DISPLAY_NAME_MAX
        );
        const derivedHandle = sanitizeHandle(user.email?.split('@')[0] || displayName);
        const avatarUrl = clampString(
          user.photoURL || CLUB_IMAGES.hostAvatar,
          BLUEPRINT_LIMITS.AVATAR_URL_MAX
        );

        if (!pubSnap.exists()) {
          await setDoc(publicRef, {
            uid: user.uid,
            displayName,
            handle: derivedHandle,
            bio: 'Sharing photos, videos, and stories on Friends Club.',
            avatarUrl,
            favoriteGenre: 'Cinema',
            statusText: 'Active in Friends Club',
            visibility: 'public',
            isOnline: true,
            lastSeenAt: serverTimestamp(),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else if (pubSnap.data()?.visibility !== 'public') {
          await updateDoc(publicRef, {
            visibility: 'public',
            isOnline: true,
            lastSeenAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          await updateDoc(publicRef, {
            isOnline: true,
            lastSeenAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        if (!privSnap.exists()) {
          await setDoc(privateRef, {
            uid: user.uid,
            email: clampString(user.email || `${user.uid}@member.local`, 160),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `users_public/${user.uid}`);
      } finally {
        setAuthReady(true);
      }
    });

    return () => unsub();
  }, []);

  useEffect(() => {
    if (!authUser || !authUser.emailVerified || !authReady) return;

    const profilePath = `users_public/${authUser.uid}`;
    const unsubSelf = onSnapshot(
      doc(db, profilePath),
      (snap) => {
        if (snap.exists()) {
          setCurrentUser(snap.data() as UserPublic);
        }
      },
      (error) => handleFirestoreError(error, OperationType.GET, profilePath)
    );

    const membersQuery = query(
      collection(db, 'users_public'),
      where('visibility', '==', 'public'),
      limit(100)
    );
    const unsubMembers = onSnapshot(
      membersQuery,
      (snap) => {
        setMembers(snap.docs.map((d) => d.data() as UserPublic));
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'users_public')
    );

    const heartbeat = window.setInterval(() => {
      void updateDoc(doc(db, profilePath), {
        isOnline: true,
        lastSeenAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }).catch(() => undefined);
    }, 90_000);

    return () => {
      unsubSelf();
      unsubMembers();
      window.clearInterval(heartbeat);
    };
  }, [authUser, authReady]);

  const handleSignIn = async () => {
    setAuthError(null);
    setIsSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Unable to sign in with Google.';
      setAuthError(msg);
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    if (authUser) {
      await updateDoc(doc(db, 'users_public', authUser.uid), {
        isOnline: false,
        lastSeenAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }).catch(() => undefined);
    }
    await signOut(auth);
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#FAF9F6] flex items-center justify-center p-6">
        <div className="text-center space-y-2">
          <p className="font-display text-xl font-bold text-zinc-900">Friends Club</p>
          <p className="text-sm text-zinc-500">Opening clubhouse...</p>
        </div>
      </div>
    );
  }

  if (!authUser || !authUser.emailVerified) {
    return (
      <LandingView
        onSignIn={() => void handleSignIn()}
        isSigningIn={isSigningIn}
        authError={authError}
      />
    );
  }

  if (!currentUser) {
    return (
      <div className="min-h-screen bg-[#FAF9F6] flex items-center justify-center p-6">
        <div className="text-center space-y-2">
          <p className="font-display text-xl font-bold text-zinc-900">Friends Club</p>
          <p className="text-sm text-zinc-500">Preparing your member profile...</p>
        </div>
      </div>
    );
  }

  const navItems: { id: ClubTab; label: string; icon: typeof Camera }[] = [
    { id: 'feed', label: 'Home Feed', icon: Camera },
    { id: 'chat', label: 'Chat Rooms', icon: MessageCircle },
    { id: 'watch', label: 'Watch & Play', icon: Film },
    { id: 'members', label: 'Members', icon: Users },
    { id: 'profile', label: 'My Profile', icon: UserIcon },
  ];

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-zinc-900 flex flex-col pb-16 md:pb-0">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-30 bg-[#FAF9F6]/95 backdrop-blur-sm border-b border-zinc-200/80">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => setActiveTab('feed')}
            className="font-display text-xl font-bold tracking-tight text-zinc-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Friends Club
          </button>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium">
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'border-[#E14B32] text-zinc-900 font-semibold'
                      : 'border-transparent text-zinc-600 hover:text-zinc-900'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => {
                setActiveTab('feed');
                setFocusComposerSignal((n) => n + 1);
              }}
              className="px-4 py-2 text-sm font-medium text-white bg-[#E14B32] hover:bg-[#C93D26] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              New Post
            </button>
          </div>
        </div>
      </header>

      {/* Main Workspace Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {activeTab === 'feed' ? (
          <SocialFeedView
            currentUser={currentUser}
            focusComposerSignal={focusComposerSignal}
            onJumpToLounges={() => setActiveTab('chat')}
          />
        ) : activeTab === 'chat' ? (
          <ChatRoomsView
            currentUser={currentUser}
            members={members}
            initialDirectChatTarget={directChatTarget}
            onClearDirectChatTarget={() => setDirectChatTarget(null)}
          />
        ) : activeTab === 'watch' ? (
          <WatchPlayView
            currentUser={currentUser}
            onJumpToChat={() => setActiveTab('chat')}
          />
        ) : activeTab === 'members' ? (
          <MembersDirectoryView
            currentUser={currentUser}
            members={members}
            onMessageMember={(member) => {
              setDirectChatTarget(member);
              setActiveTab('chat');
            }}
          />
        ) : (
          <ProfileSettingsView
            currentUser={currentUser}
            userEmail={authUser.email}
            onSignOut={() => void handleSignOut()}
          />
        )}
      </main>

      <footer className="hidden md:block border-t border-zinc-200 bg-white py-4">
        <div className="max-w-7xl mx-auto px-6 flex items-center justify-between text-xs text-zinc-500">
          <span>Friends Club · Created by Poojitha Arelli</span>
          <span>Photos, Videos, 24h Stories &amp; Real-Time Chat</span>
        </div>
      </footer>

      {/* Compact Mobile Bottom Nav (< 15% viewport height) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-zinc-200 px-2 h-14 flex items-center justify-around"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 px-2 py-1 text-[11px] font-medium cursor-pointer ${
                active ? 'text-[#E14B32]' : 'text-zinc-500'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span className="whitespace-nowrap">{item.label.split(' ')[0]}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <FriendsClubWorkspace />
    </ErrorBoundary>
  );
}
