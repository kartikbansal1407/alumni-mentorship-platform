/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { db, auth, googleProvider, signInWithPopup, signOut } from './lib/firebase';
import { doc, onSnapshot, getDoc } from 'firebase/firestore';
import { AppUser, MentorProfile } from './types';
import UserProfileSetup from './components/UserProfileSetup';
import MentorDirectory from './components/MentorDirectory';
import DiscussionForum from './components/DiscussionForum';
import Dashboard from './components/Dashboard';
import { Compass, MessageSquare, LayoutDashboard, LogOut, GraduationCap, Briefcase, Key, RefreshCw, AlertCircle, Sparkles, BookOpen, Check } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import firebaseConfig from '../firebase-applet-config.json';

type TabType = 'directory' | 'forum' | 'dashboard';

export default function App() {
  const [user, setUser] = useState<any>(null);
  const [profile, setProfile] = useState<AppUser | null>(null);
  const [mentorProfile, setMentorProfile] = useState<MentorProfile | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [profileLoading, setProfileLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<TabType>('directory');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let unsubscribeProfile: (() => void) | null = null;

    // Listen for auth state changes
    const unsubscribeAuth = auth.onAuthStateChanged(async (currentUser) => {
      // Unsubscribe any existing profile listener first
      if (unsubscribeProfile) {
        unsubscribeProfile();
        unsubscribeProfile = null;
      }

      setUser(currentUser);
      setAuthLoading(false);

      if (currentUser) {
        setProfileLoading(true);
        setError(null);
        
        // Listen to active user's profile document changes
        const docRef = doc(db, 'users', currentUser.uid);

        const establishListener = (retriesLeft = 3) => {
          if (!auth.currentUser) return;

          unsubscribeProfile = onSnapshot(
            docRef,
            async (snapshot) => {
              if (snapshot.exists()) {
                const profileData = snapshot.data() as AppUser;
                setProfile(profileData);
                
                // If alumni, load their mentor profile
                if (profileData.role === 'alumni') {
                  const mentorRef = doc(db, 'mentors', currentUser.uid);
                  const mentorSnap = await getDoc(mentorRef);
                  if (mentorSnap.exists()) {
                    setMentorProfile(mentorSnap.data() as MentorProfile);
                  }
                }
              } else {
                setProfile(null);
                setMentorProfile(null);
              }
              setProfileLoading(false);
            },
            (err) => {
              console.error('Snapshot failed', err);
              if (retriesLeft > 0 && auth.currentUser) {
                console.log(`Retrying profile onSnapshot listener... (${retriesLeft} attempts left)`);
                setTimeout(() => {
                  establishListener(retriesLeft - 1);
                }, 500);
              } else {
                if (auth.currentUser) {
                  setError('Missing or insufficient permissions reading profile. Please refresh or verify permissions.');
                }
                setProfileLoading(false);
              }
            }
          );
        };

        establishListener();
      } else {
        setProfile(null);
        setMentorProfile(null);
        setProfileLoading(false);
      }
    });

    return () => {
      unsubscribeAuth();
      if (unsubscribeProfile) {
        unsubscribeProfile();
      }
    };
  }, []);

  const handleSignIn = async () => {
    setError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err: any) {
      console.error('Sign in failed', err);
      setError(err.message || 'Google Sign-In failed. Please try again.');
    }
  };

  const handleSignOut = async () => {
    try {
      await signOut(auth);
      setActiveTab('directory');
    } catch (err) {
      console.error('Sign out failed', err);
    }
  };

  const handleProfileSetupComplete = (userProfile: AppUser, mentorPayload?: MentorProfile) => {
    setProfile(userProfile);
    if (mentorPayload) {
      setMentorProfile(mentorPayload);
    }
    setActiveTab('directory');
  };

  const handleProfileUpdatedFromDashboard = (updatedUser: AppUser, updatedMentor?: MentorProfile) => {
    setProfile(updatedUser);
    if (updatedMentor) {
      setMentorProfile(updatedMentor);
    }
  };

  // Render content based on selected tab
  const renderTabContent = () => {
    switch (activeTab) {
      case 'directory':
        return <MentorDirectory currentUserProfile={profile} />;
      case 'forum':
        return <DiscussionForum currentUserProfile={profile} />;
      case 'dashboard':
        return <Dashboard currentUserProfile={profile} onProfileUpdate={handleProfileUpdatedFromDashboard} />;
    }
  };

  if (authLoading) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center">
        <RefreshCw className="w-10 h-10 text-indigo-600 animate-spin mb-4" />
        <p className="text-sm font-semibold text-slate-600">Initializing Alumni Mentorship Platform...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f8fafc] text-slate-800 flex flex-col justify-between font-sans">
      
      {/* Dynamic Header */}
      <header className="bg-white border-b border-slate-100 sticky top-0 z-40 shadow-sm" id="main-header">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          
          {/* Logo & Platform Name */}
          <div className="flex items-center gap-2.5 cursor-pointer" onClick={() => setActiveTab('directory')}>
            <div className="p-2 bg-indigo-600 text-white rounded-xl shadow-md shadow-indigo-100">
              <GraduationCap className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-lg font-black tracking-tight text-slate-900 font-display">AlumLink</h1>
              <p className="text-[10px] text-indigo-600 font-bold uppercase tracking-wider -mt-1">Mentorship Portal</p>
            </div>
          </div>

          {/* Navigation Tabs (Only when authenticated & profile set up) */}
          {user && profile && (
            <nav className="hidden md:flex items-center gap-1.5 bg-slate-50 border border-slate-100 p-1 rounded-xl">
              <button
                onClick={() => setActiveTab('directory')}
                className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold transition-all ${
                  activeTab === 'directory'
                    ? 'bg-white text-indigo-700 shadow-sm'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
                id="tab-directory"
              >
                <Compass className="w-4 h-4" /> Discover Mentors
              </button>
              <button
                onClick={() => setActiveTab('forum')}
                className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold transition-all ${
                  activeTab === 'forum'
                    ? 'bg-white text-indigo-700 shadow-sm'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
                id="tab-forum"
              >
                <MessageSquare className="w-4 h-4" /> Discussion Board
              </button>
              <button
                onClick={() => setActiveTab('dashboard')}
                className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold transition-all ${
                  activeTab === 'dashboard'
                    ? 'bg-white text-indigo-700 shadow-sm'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
                id="tab-dashboard"
              >
                <LayoutDashboard className="w-4 h-4" /> My Dashboard
              </button>
            </nav>
          )}

          {/* Right Header: Profile details / Sign In button */}
          <div className="flex items-center gap-3">
            {user ? (
              <div className="flex items-center gap-3">
                {/* Account info summary */}
                <div className="hidden sm:flex flex-col items-end text-right">
                  <span className="text-xs font-bold text-slate-800">{user.displayName}</span>
                  {profile && (
                    <span className="text-[10px] text-indigo-600 font-bold uppercase tracking-wider">
                      {profile.role === 'alumni' ? 'Alumni / Mentor' : 'Student'}
                    </span>
                  )}
                </div>

                {/* Avatar */}
                <img
                  src={user.photoURL || `https://api.dicebear.com/7.x/initials/svg?seed=${user.displayName}`}
                  alt="User Avatar"
                  referrerPolicy="no-referrer"
                  className="w-9 h-9 rounded-full border border-slate-200"
                />

                {/* Log Out button */}
                <button
                  onClick={handleSignOut}
                  className="p-2 hover:bg-slate-100 text-slate-400 hover:text-red-600 rounded-xl transition-all border border-slate-100"
                  title="Sign out"
                  id="sign-out-btn"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <button
                onClick={handleSignIn}
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-xl shadow-md shadow-slate-100 transition-all flex items-center gap-1.5"
                id="google-sign-in-nav-btn"
              >
                <Key className="w-4 h-4" /> Login
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 flex-1">
        {error && (
          <div className="mb-6 p-4 bg-red-50 text-red-600 border border-red-100 rounded-xl text-sm font-mono flex items-start gap-2.5">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">Database & Permission Status</p>
              <p className="text-xs text-red-500 mt-1">{error}</p>
            </div>
          </div>
        )}

        {/* Not Authenticated Landing Hero Page */}
        {!user && (
          <div className="max-w-4xl mx-auto my-8 grid grid-cols-1 md:grid-cols-2 gap-10 items-center" id="landing-hero-page">
            {/* Value Proposition */}
            <div className="space-y-6">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-indigo-50 text-indigo-700 border border-indigo-100">
                <Sparkles className="w-3.5 h-3.5 text-indigo-600" /> Bridging the gap
              </div>
              <h2 className="text-4xl md:text-5xl font-extrabold tracking-tight text-slate-900 font-display leading-[1.1]">
                Unlocking the Power of <span className="text-indigo-600">Alumni Networks</span>
              </h2>
              <p className="text-slate-500 text-base leading-relaxed">
                Connect students with graduated alumni for tailored 1-on-1 mentorship, career counseling, or general technical guidance. Learn from professionals in active roles.
              </p>

              <div className="space-y-3 pt-2">
                <div className="flex items-start gap-2 text-sm text-slate-600">
                  <Check className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
                  <span><strong>Secure Booking Sessions:</strong> Schedule tailored video or offline meetings instantly.</span>
                </div>
                <div className="flex items-start gap-2 text-sm text-slate-600">
                  <Check className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
                  <span><strong>Open Discussion Boards:</strong> Ask open-ended technical or interviewing questions.</span>
                </div>
                <div className="flex items-start gap-2 text-sm text-slate-600">
                  <Check className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
                  <span><strong>Professional Profiles:</strong> Showcase expertise and domains of professional mastery.</span>
                </div>
              </div>
            </div>

            {/* Login Card */}
            <div className="bg-white rounded-2xl shadow-xl border border-slate-100 p-8 text-center flex flex-col justify-center items-center">
              <div className="p-4 bg-indigo-50 text-indigo-600 rounded-2xl mb-5">
                <BookOpen className="w-10 h-10" />
              </div>
              <h3 className="text-2xl font-bold text-slate-900 font-display">Get Started</h3>
              <p className="text-slate-400 text-sm mt-1 mb-8 max-w-xs mx-auto">
                Sign in securely with your student or alumni Google account to explore the platform.
              </p>

              <button
                onClick={handleSignIn}
                className="w-full max-w-xs py-3.5 px-5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl transition-all shadow-md shadow-indigo-100 hover:shadow-lg flex items-center justify-center gap-2"
                id="google-sign-in-btn"
              >
                <img src="https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg" alt="Google Logo" className="w-5 h-5" />
                Sign in with Google
              </button>
            </div>
          </div>
        )}

        {/* Authenticated but Profile is still Loading */}
        {user && profileLoading && (
          <div className="py-20 text-center flex flex-col items-center justify-center">
            <RefreshCw className="w-8 h-8 text-indigo-600 animate-spin mb-3" />
            <p className="text-sm text-slate-500 font-medium">Validating account registration status...</p>
          </div>
        )}

        {/* Authenticated, and Needs Profile Setup */}
        {user && !profileLoading && !profile && (
          <UserProfileSetup onComplete={handleProfileSetupComplete} />
        )}

        {/* Authenticated, Profile Setup Done -> Main Content Panels */}
        {user && !profileLoading && profile && (
          <div>
            {/* Mobile Tab Switcher */}
            <div className="md:hidden flex bg-white border border-slate-100 p-1 rounded-xl mb-6">
              <button
                onClick={() => setActiveTab('directory')}
                className={`flex-1 py-2 text-center rounded-lg text-xs font-bold transition-all ${
                  activeTab === 'directory' ? 'bg-indigo-50 text-indigo-700' : 'text-slate-500'
                }`}
              >
                Directory
              </button>
              <button
                onClick={() => setActiveTab('forum')}
                className={`flex-1 py-2 text-center rounded-lg text-xs font-bold transition-all ${
                  activeTab === 'forum' ? 'bg-indigo-50 text-indigo-700' : 'text-slate-500'
                }`}
              >
                Forum
              </button>
              <button
                onClick={() => setActiveTab('dashboard')}
                className={`flex-1 py-2 text-center rounded-lg text-xs font-bold transition-all ${
                  activeTab === 'dashboard' ? 'bg-indigo-50 text-indigo-700' : 'text-slate-500'
                }`}
              >
                Dashboard
              </button>
            </div>

            {/* Standard Desktop/Active view panel */}
            <div className="min-h-[500px]">
              {renderTabContent()}
            </div>
          </div>
        )}
      </main>

      {/* Simple Footer */}
      <footer className="bg-white border-t border-slate-100 py-6 text-center text-xs text-slate-400" id="main-footer">
        <p>&copy; 2026 AlumLink Alumni Mentorship Platform. All Rights Reserved.</p>
        <p className="mt-1.5 font-mono text-[10px]">Active database ID: {firebaseConfig.projectId}</p>
      </footer>

    </div>
  );
}
