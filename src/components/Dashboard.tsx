import React, { useState, useEffect } from 'react';
import { db, auth, handleFirestoreError, OperationType } from '../lib/firebase';
import { collection, doc, query, where, getDocs, updateDoc, deleteDoc, orderBy, serverTimestamp, setDoc } from 'firebase/firestore';
import { Booking, MentorProfile, AppUser, BookingStatus } from '../types';
import { Calendar, MessageSquare, Briefcase, User, Sparkles, Check, X, CheckCircle, Clock, AlertTriangle, Plus, Trash2, Edit2, ShieldAlert, RefreshCw, Star } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface DashboardProps {
  currentUserProfile: AppUser | null;
  onProfileUpdate: (updatedUser: AppUser, updatedMentor?: MentorProfile) => void;
}

export default function Dashboard({ currentUserProfile, onProfileUpdate }: DashboardProps) {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Edit Mentor Profile States
  const [isEditingMentor, setIsEditingMentor] = useState(false);
  const [domain, setDomain] = useState('');
  const [experience, setExperience] = useState<number>(0);
  const [bio, setBio] = useState('');
  const [availability, setAvailability] = useState<string[]>([]);
  const [newSlot, setNewSlot] = useState('');
  const [mentorProfile, setMentorProfile] = useState<MentorProfile | null>(null);
  const [isSavingMentor, setIsSavingMentor] = useState(false);

  // Deletion States
  const [isDeletingData, setIsDeletingData] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [confirmInput, setConfirmInput] = useState('');

  const fetchBookings = async () => {
    setLoading(true);
    setError(null);
    const currentUser = auth.currentUser;
    if (!currentUser || !currentUserProfile) {
      setLoading(false);
      return;
    }

    const path = 'bookings';
    try {
      let q;
      if (currentUserProfile.role === 'student') {
        q = query(
          collection(db, 'bookings'),
          where('studentId', '==', currentUser.uid)
        );
      } else {
        q = query(
          collection(db, 'bookings'),
          where('mentorId', '==', currentUser.uid)
        );
      }
      
      const querySnapshot = await getDocs(q);
      const bookingsList: Booking[] = [];
      querySnapshot.forEach((doc) => {
        bookingsList.push({ id: doc.id, ...doc.data() as any } as Booking);
      });
      
      // Sort bookings locally by createdAt (since Firestore won't let us use orderBy on dynamic where without complex indexes)
      bookingsList.sort((a, b) => {
        const aTime = a.createdAt?.seconds || 0;
        const bTime = b.createdAt?.seconds || 0;
        return bTime - aTime;
      });

      setBookings(bookingsList);
    } catch (err: any) {
      console.error('Failed to fetch bookings', err);
      try {
        handleFirestoreError(err, OperationType.LIST, path);
      } catch (firestoreErr) {
        setError('Could not load booking requests. Make sure you are signed in.');
      }
    } finally {
      setLoading(false);
    }
  };

  const fetchMentorProfile = async () => {
    const currentUser = auth.currentUser;
    if (!currentUser || currentUserProfile?.role !== 'alumni') return;

    try {
      const q = query(
        collection(db, 'mentors'),
        where('userId', '==', currentUser.uid)
      );
      const querySnapshot = await getDocs(q);
      if (!querySnapshot.empty) {
        const docSnap = querySnapshot.docs[0];
        const profile = { id: docSnap.id, ...docSnap.data() } as MentorProfile;
        setMentorProfile(profile);
        setDomain(profile.domain);
        setExperience(profile.experience);
        setBio(profile.bio);
        setAvailability(profile.availability);
      }
    } catch (err) {
      console.error('Failed to fetch mentor profile', err);
    }
  };

  useEffect(() => {
    fetchBookings();
    fetchMentorProfile();
  }, [currentUserProfile]);

  const handleUpdateStatus = async (bookingId: string, status: BookingStatus) => {
    const path = `bookings/${bookingId}`;
    try {
      await updateDoc(doc(db, 'bookings', bookingId), {
        status: status,
        updatedAt: serverTimestamp()
      });

      // Update local state smoothly
      setBookings(prev => prev.map(b => b.id === bookingId ? { ...b, status: status } : b));
    } catch (err) {
      console.error('Failed to update booking status', err);
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const handleSaveMentorProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const currentUser = auth.currentUser;
    if (!currentUser || !currentUserProfile) return;

    if (availability.length === 0) {
      setError('Please provide at least one availability slot.');
      return;
    }

    setIsSavingMentor(true);
    const path = `mentors/${currentUser.uid}`;

    try {
      const updatedMentorPayload = {
        id: currentUser.uid,
        userId: currentUser.uid,
        name: currentUserProfile.name,
        email: currentUserProfile.email,
        domain: domain,
        experience: Number(experience),
        bio: bio.trim(),
        availability: availability,
        createdAt: mentorProfile?.createdAt || serverTimestamp()
      };

      await setDoc(doc(db, 'mentors', currentUser.uid), updatedMentorPayload);
      
      setMentorProfile(updatedMentorPayload);
      setIsEditingMentor(false);
      
      // Update parent component state if needed
      onProfileUpdate(currentUserProfile, updatedMentorPayload);
    } catch (err) {
      console.error('Failed to update mentor profile', err);
      handleFirestoreError(err, OperationType.CREATE, path);
    } finally {
      setIsSavingMentor(false);
    }
  };

  const handleDeleteAllData = async () => {
    const currentUser = auth.currentUser;
    if (!currentUser || !currentUserProfile) return;

    setIsDeletingData(true);
    setError(null);

    try {
      // 1. Delete mentor profile if alumni
      if (currentUserProfile.role === 'alumni') {
        await deleteDoc(doc(db, 'mentors', currentUser.uid));
      }

      // 2. Query and delete booking requests
      const bookingsQuery = query(
        collection(db, 'bookings'),
        where(currentUserProfile.role === 'student' ? 'studentId' : 'mentorId', '==', currentUser.uid)
      );
      const bookingsSnap = await getDocs(bookingsQuery);
      const deletePromises = bookingsSnap.docs.map(doc => deleteDoc(doc.ref));
      await Promise.all(deletePromises);

      // 3. Delete user profile
      await deleteDoc(doc(db, 'users', currentUser.uid));

      // 4. Sign out
      await auth.signOut();
    } catch (err: any) {
      console.error('Failed to delete user data', err);
      setError('Could not delete your profile. Please try again or contact support.');
    } finally {
      setIsDeletingData(false);
      setShowDeleteConfirm(false);
    }
  };

  const handleAddSlot = () => {
    if (newSlot.trim() && !availability.includes(newSlot.trim())) {
      setAvailability([...availability, newSlot.trim()]);
      setNewSlot('');
    }
  };

  const handleRemoveSlot = (index: number) => {
    setAvailability(availability.filter((_, i) => i !== index));
  };

  // Status Badge styling helper
  const getStatusBadge = (status: BookingStatus) => {
    switch (status) {
      case 'pending':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-100">
            <Clock className="w-3.5 h-3.5" /> Pending
          </span>
        );
      case 'approved':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-100">
            <Calendar className="w-3.5 h-3.5" /> Approved
          </span>
        );
      case 'rejected':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-100">
            <X className="w-3.5 h-3.5" /> Declined
          </span>
        );
      case 'completed':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-100">
            <CheckCircle className="w-3.5 h-3.5" /> Completed
          </span>
        );
    }
  };

  // Metrics calculators
  const pendingCount = bookings.filter(b => b.status === 'pending').length;
  const approvedCount = bookings.filter(b => b.status === 'approved').length;
  const completedCount = bookings.filter(b => b.status === 'completed').length;

  return (
    <div className="space-y-8" id="dashboard">
      {/* Overview Stat Widgets Banner */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        {/* Profile Card */}
        <div className="bg-white rounded-xl border border-slate-100 p-5 shadow-sm flex items-center gap-4">
          <div className="p-3 bg-slate-50 text-slate-700 rounded-xl">
            <User className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider">My Identity</h3>
            <p className="text-sm font-bold text-slate-800 leading-tight truncate">{currentUserProfile?.name}</p>
            <span className="inline-block mt-1 text-[10px] font-bold uppercase tracking-wider bg-indigo-100 text-indigo-800 px-2 py-0.5 rounded-md">
              {currentUserProfile?.role === 'alumni' ? 'Alumni / Mentor' : 'Student'}
            </span>
          </div>
        </div>

        {/* Pending Requests Widget */}
        <div className="bg-white rounded-xl border border-slate-100 p-5 shadow-sm flex items-center gap-4">
          <div className="p-3 bg-amber-50 text-amber-600 rounded-xl">
            <Clock className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider">Pending Sessions</h3>
            <p className="text-2xl font-black text-slate-800 mt-1">{pendingCount}</p>
          </div>
        </div>

        {/* Approved Sessions Widget */}
        <div className="bg-white rounded-xl border border-slate-100 p-5 shadow-sm flex items-center gap-4">
          <div className="p-3 bg-indigo-50 text-indigo-600 rounded-xl">
            <Calendar className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider">Upcoming Sessions</h3>
            <p className="text-2xl font-black text-slate-800 mt-1">{approvedCount}</p>
          </div>
        </div>

        {/* Completed Sessions Widget */}
        <div className="bg-white rounded-xl border border-slate-100 p-5 shadow-sm flex items-center gap-4">
          <div className="p-3 bg-emerald-50 text-emerald-600 rounded-xl">
            <CheckCircle className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider">Completed Sessions</h3>
            <p className="text-2xl font-black text-slate-800 mt-1">{completedCount}</p>
          </div>
        </div>
      </div>

      {/* Main Grid: Profiles + Bookings split layout */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left 1/3 Panel - Profile Actions for Mentor or Guideline stats for Students */}
        <div className="space-y-6 lg:col-span-1">
          {currentUserProfile?.role === 'alumni' ? (
            /* Alumni/Mentor Profile Overview card */
            <div className="bg-white border border-slate-100 rounded-2xl p-6 shadow-sm space-y-5">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold text-slate-900 font-display">My Mentor Profile</h3>
                <button
                  onClick={() => setIsEditingMentor(true)}
                  className="p-2 hover:bg-slate-100 text-slate-500 hover:text-slate-700 rounded-lg transition-colors border border-slate-200"
                  id="edit-mentor-profile-btn"
                >
                  <Edit2 className="w-4 h-4" />
                </button>
              </div>

              {mentorProfile ? (
                <div className="space-y-4 text-sm">
                  <div>
                    <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block">Professional Focus</span>
                    <span className="font-semibold text-slate-800 mt-0.5 inline-block bg-indigo-50 border border-indigo-100 text-indigo-700 px-2.5 py-0.5 rounded-md text-xs">
                      {mentorProfile.domain}
                    </span>
                  </div>

                  <div>
                    <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block">Years Experience</span>
                    <p className="text-slate-800 font-medium mt-0.5">{mentorProfile.experience} Years</p>
                  </div>

                  <div>
                    <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block">My Bio</span>
                    <p className="text-slate-600 mt-1 text-xs leading-relaxed line-clamp-4">{mentorProfile.bio}</p>
                  </div>

                  <div>
                    <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block">Listed Availabilities</span>
                    <div className="flex flex-wrap gap-1.5 mt-2">
                      {mentorProfile.availability.map((slot, idx) => (
                        <span key={idx} className="text-[10px] font-medium bg-slate-50 text-slate-600 px-2.5 py-1 rounded-md border border-slate-100">
                          {slot}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="text-center py-6 text-slate-400 italic text-sm">
                  Mentor details not set up yet. Click edit to configure.
                </div>
              )}
            </div>
          ) : (
            /* Student Guideline card */
            <div className="bg-white border border-slate-100 rounded-2xl p-6 shadow-sm space-y-4">
              <h3 className="text-lg font-bold text-slate-900 font-display">Student Guideline</h3>
              <div className="space-y-3.5 text-xs text-slate-600 leading-relaxed">
                <div className="flex gap-2.5">
                  <span className="w-5 h-5 bg-indigo-100 text-indigo-700 font-bold rounded-full flex items-center justify-center shrink-0">1</span>
                  <p>Browse the <strong>Mentor Directory</strong> to find an alumni in your targeted career path.</p>
                </div>
                <div className="flex gap-2.5">
                  <span className="w-5 h-5 bg-indigo-100 text-indigo-700 font-bold rounded-full flex items-center justify-center shrink-0">2</span>
                  <p>Submit a booking request with a specific topic or questions you want to ask during the session.</p>
                </div>
                <div className="flex gap-2.5">
                  <span className="w-5 h-5 bg-indigo-100 text-indigo-700 font-bold rounded-full flex items-center justify-center shrink-0">3</span>
                  <p>Check back here to see if the mentor has approved or suggested adjustments to the booking.</p>
                </div>
                <div className="flex gap-2.5">
                  <span className="w-5 h-5 bg-indigo-100 text-indigo-700 font-bold rounded-full flex items-center justify-center shrink-0">4</span>
                  <p>Engage in the <strong>Discussion Board</strong> anytime to post public questions or replies!</p>
                </div>
              </div>
            </div>
          )}

          {/* Account Privacy & Danger Zone Card */}
          <div className="bg-white border border-slate-100 rounded-2xl p-6 shadow-sm space-y-4">
            <h3 className="text-sm font-bold text-indigo-900 uppercase tracking-wider flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-rose-600" /> Account Settings
            </h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              Want to remove your presence? Deleting your account will permanently erase your user profile, active booking requests, and mentor details if any.
            </p>
            <button
              onClick={() => {
                setConfirmInput('');
                setShowDeleteConfirm(true);
              }}
              className="w-full py-2.5 px-4 bg-slate-50 hover:bg-rose-50 text-slate-700 hover:text-rose-700 border border-slate-200 hover:border-rose-200 font-bold rounded-xl text-xs transition-all flex items-center justify-center gap-1.5"
            >
              <Trash2 className="w-3.5 h-3.5" /> Delete My Data & Profile
            </button>
          </div>
        </div>

        {/* Right 2/3 Panel - Booking List */}
        <div className="space-y-6 lg:col-span-2">
          <div className="bg-white border border-slate-100 rounded-2xl p-6 shadow-sm">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-lg font-bold text-slate-900 font-display">
                {currentUserProfile?.role === 'alumni' ? 'Incoming Booking Requests' : 'My Session Bookings'}
              </h3>
              <button 
                onClick={fetchBookings}
                className="p-1.5 hover:bg-slate-50 text-slate-400 hover:text-indigo-600 rounded-lg transition-colors border border-slate-100"
                title="Refresh requests"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>

            {loading ? (
              <div className="py-12 text-center text-sm text-slate-400">
                <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-slate-400" />
                Retrieving booking records...
              </div>
            ) : error ? (
              <div className="p-4 bg-red-50 text-red-600 rounded-xl text-xs border border-red-100">
                {error}
              </div>
            ) : bookings.length === 0 ? (
              <div className="py-16 text-center border-2 border-dashed border-slate-100 rounded-2xl">
                <p className="text-slate-400 font-semibold">No booking requests found.</p>
                <p className="text-xs text-slate-400 mt-1">
                  {currentUserProfile?.role === 'student' 
                    ? 'Submit your first mentorship request from the Mentor Directory!' 
                    : 'Incoming session proposals from students will appear here.'}
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {bookings.map((booking) => (
                  <div 
                    key={booking.id} 
                    className="border border-slate-100 rounded-xl p-5 hover:border-slate-200 transition-all flex flex-col md:flex-row justify-between md:items-center gap-4 bg-slate-50/50"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center gap-2">
                        {getStatusBadge(booking.status)}
                        <span className="text-[11px] text-slate-400 font-medium">
                          {booking.createdAt ? new Date(booking.createdAt.seconds * 1000).toLocaleDateString() : 'Just now'}
                        </span>
                      </div>

                      <h4 className="text-base font-bold text-slate-800">
                        {currentUserProfile?.role === 'student' ? (
                          <>Session with <span className="text-indigo-600">{booking.mentorName}</span></>
                        ) : (
                          <>Request from <span className="text-indigo-600">{booking.studentName}</span></>
                        )}
                      </h4>

                      <div className="space-y-1 text-xs text-slate-600">
                        <p className="flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5 text-slate-400" />
                          Slot: <strong>{booking.dateTime}</strong>
                        </p>
                        <p className="flex items-start gap-1.5">
                          <MessageSquare className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                          <span>Focus Topic: <span className="text-slate-700 italic">"{booking.topic}"</span></span>
                        </p>
                        {currentUserProfile?.role === 'alumni' && (
                          <p className="text-[10px] text-slate-400">
                            Student Email: <a href={`mailto:${booking.studentEmail}`} className="underline hover:text-indigo-600">{booking.studentEmail}</a>
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Actions panel depending on status and role */}
                    <div className="shrink-0 flex items-center gap-2">
                      {currentUserProfile?.role === 'alumni' && booking.status === 'pending' && (
                        <>
                          <button
                            onClick={() => handleUpdateStatus(booking.id, 'approved')}
                            className="p-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold flex items-center gap-1 transition-colors"
                          >
                            <Check className="w-3.5 h-3.5" /> Accept
                          </button>
                          <button
                            onClick={() => handleUpdateStatus(booking.id, 'rejected')}
                            className="p-1.5 bg-rose-50 hover:bg-rose-100 text-rose-600 rounded-lg text-xs font-bold flex items-center gap-1 transition-colors"
                          >
                            <X className="w-3.5 h-3.5" /> Decline
                          </button>
                        </>
                      )}

                      {currentUserProfile?.role === 'alumni' && booking.status === 'approved' && (
                        <button
                          onClick={() => handleUpdateStatus(booking.id, 'completed')}
                          className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold flex items-center gap-1 transition-colors"
                        >
                          <CheckCircle className="w-3.5 h-3.5" /> Complete Session
                        </button>
                      )}

                      {currentUserProfile?.role === 'student' && booking.status === 'pending' && (
                        <button
                          onClick={() => handleUpdateStatus(booking.id, 'rejected')}
                          className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-600 hover:text-red-600 rounded-lg text-xs font-bold transition-all"
                        >
                          Cancel Booking
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Edit Mentor Profile Modal Dialog */}
      <AnimatePresence>
        {isEditingMentor && (
          <div className="fixed inset-0 z-50 overflow-y-auto flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm" id="edit-mentor-profile-modal">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white w-full max-w-lg rounded-2xl shadow-2xl border border-slate-100 overflow-hidden"
            >
              <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4 bg-slate-50">
                <h3 className="text-base font-bold text-slate-900 font-display">Edit Mentor Information</h3>
                <button 
                  onClick={() => setIsEditingMentor(false)}
                  className="p-1.5 hover:bg-slate-200 rounded-lg text-slate-400 hover:text-slate-600"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSaveMentorProfile} className="p-6 space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="edit-mentor-domain" className="block text-xs font-bold uppercase text-slate-500 tracking-wider mb-1.5">Focus Domain</label>
                    <select
                      id="edit-mentor-domain"
                      required
                      value={domain}
                      onChange={(e) => setDomain(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 bg-white"
                    >
                      <option value="Software Engineering">Software Engineering</option>
                      <option value="Data Science">Data Science</option>
                      <option value="Product Management">Product Management</option>
                      <option value="Finance & Banking">Finance & Banking</option>
                      <option value="Consulting">Consulting</option>
                      <option value="Marketing">Marketing</option>
                      <option value="Entrepreneurship">Entrepreneurship</option>
                      <option value="Healthcare & Bio">Healthcare & Bio</option>
                      <option value="Design & UX">Design & UX</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="edit-mentor-experience" className="block text-xs font-bold uppercase text-slate-500 tracking-wider mb-1.5">Years of Experience</label>
                    <input
                      id="edit-mentor-experience"
                      type="number"
                      required
                      min="0"
                      max="60"
                      value={experience}
                      onChange={(e) => setExperience(Math.max(0, parseInt(e.target.value) || 0))}
                      className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="edit-mentor-bio" className="block text-xs font-bold uppercase text-slate-500 tracking-wider mb-1.5">Profile Bio</label>
                  <textarea
                    id="edit-mentor-bio"
                    rows={4}
                    required
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    className="w-full px-4 py-3 rounded-xl border border-slate-200 text-sm focus:outline-none"
                  />
                </div>

                {/* Edit slots */}
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-500 tracking-wider mb-1.5">Weekly Availability Slots</label>
                  <div className="flex gap-2 mb-3">
                    <input
                      type="text"
                      value={newSlot}
                      onChange={(e) => setNewSlot(e.target.value)}
                      placeholder="e.g. Tuesdays 10:00 AM - 11:30 AM"
                      className="flex-1 px-4 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                      onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), handleAddSlot())}
                    />
                    <button
                      type="button"
                      onClick={handleAddSlot}
                      className="px-3.5 py-2 bg-slate-900 text-white font-medium rounded-xl text-xs flex items-center gap-1 shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add
                    </button>
                  </div>

                  {availability.length === 0 ? (
                    <p className="text-xs text-amber-600 font-semibold mb-2">You must provide at least one slot.</p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto p-1.5 bg-slate-50 border border-slate-100 rounded-xl">
                      {availability.map((slot, index) => (
                        <div key={index} className="flex items-center gap-2 bg-white border border-slate-200 px-2.5 py-1 rounded-lg text-[10px] font-medium text-slate-700">
                          <span>{slot}</span>
                          <button
                            type="button"
                            onClick={() => handleRemoveSlot(index)}
                            className="text-red-500 hover:text-red-700"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex gap-3 justify-end pt-4 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setIsEditingMentor(false)}
                    className="px-4 py-2 text-slate-600 hover:text-slate-800 hover:bg-slate-100 font-semibold rounded-xl text-xs transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingMentor || availability.length === 0}
                    className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 text-white font-bold rounded-xl text-xs transition-colors flex items-center gap-1.5"
                    id="save-mentor-profile-btn"
                  >
                    {isSavingMentor ? (
                      <span className="inline-block animate-spin border-2 border-white border-t-transparent rounded-full w-4 h-4"></span>
                    ) : (
                      'Save Changes'
                    )}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Delete Account Data Confirmation Modal */}
      <AnimatePresence>
        {showDeleteConfirm && (
          <div className="fixed inset-0 z-50 overflow-y-auto flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm" id="delete-data-modal">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white w-full max-w-md rounded-2xl shadow-2xl border border-slate-100 overflow-hidden"
            >
              <div className="flex items-center justify-between border-b border-rose-50 px-6 py-4 bg-rose-50/50">
                <div className="flex items-center gap-2 text-rose-800">
                  <AlertTriangle className="w-5 h-5 text-rose-600" />
                  <h3 className="text-base font-bold font-display">Confirm Permanent Deletion</h3>
                </div>
                <button 
                  onClick={() => setShowDeleteConfirm(false)}
                  className="p-1.5 hover:bg-rose-100 rounded-lg text-slate-400 hover:text-slate-600 transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 space-y-4">
                <div className="p-3 bg-amber-50 border border-amber-100 rounded-xl text-xs text-amber-800 space-y-1">
                  <p className="font-bold">This is a highly destructive action:</p>
                  <ul className="list-disc list-inside space-y-0.5">
                    <li>Your account profile will be deleted forever</li>
                    {currentUserProfile?.role === 'alumni' && <li>Your mentor listing & slots will be removed</li>}
                    <li>All your session bookings will be cleared</li>
                  </ul>
                </div>

                <div className="space-y-2">
                  <label htmlFor="delete-confirm-text" className="block text-xs font-bold uppercase text-slate-500 tracking-wider">
                    To proceed, type <span className="text-rose-600 font-extrabold select-none">DELETE</span> below:
                  </label>
                  <input
                    id="delete-confirm-text"
                    type="text"
                    value={confirmInput}
                    onChange={(e) => setConfirmInput(e.target.value)}
                    placeholder="Type DELETE"
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500 uppercase font-bold tracking-widest text-center text-slate-800"
                  />
                </div>

                <div className="flex gap-3 justify-end pt-4 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setShowDeleteConfirm(false)}
                    className="px-4 py-2 text-slate-600 hover:text-slate-800 hover:bg-slate-100 font-semibold rounded-xl text-xs transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleDeleteAllData}
                    disabled={confirmInput !== 'DELETE' || isDeletingData}
                    className="px-5 py-2.5 bg-rose-600 hover:bg-rose-700 disabled:bg-rose-300 text-white font-bold rounded-xl text-xs transition-colors flex items-center justify-center gap-1.5"
                    id="confirm-delete-data-btn"
                  >
                    {isDeletingData ? (
                      <span className="inline-block animate-spin border-2 border-white border-t-transparent rounded-full w-4 h-4"></span>
                    ) : (
                      'Permanently Delete'
                    )}
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
