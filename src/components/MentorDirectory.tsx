import React, { useState, useEffect } from 'react';
import { db, auth, handleFirestoreError, OperationType } from '../lib/firebase';
import { collection, query, getDocs, orderBy } from 'firebase/firestore';
import { MentorProfile, AppUser } from '../types';
import BookingModal from './BookingModal';
import { Search, Filter, BookOpen, GraduationCap, Briefcase, Calendar, Check, AlertCircle, RefreshCw } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface MentorDirectoryProps {
  currentUserProfile: AppUser | null;
}

export default function MentorDirectory({ currentUserProfile }: MentorDirectoryProps) {
  const [mentors, setMentors] = useState<MentorProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  
  // Filtering & Searching state
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDomain, setSelectedDomain] = useState('All');
  
  // Booking state
  const [bookingMentor, setBookingMentor] = useState<MentorProfile | null>(null);
  const [bookingSuccess, setBookingSuccess] = useState(false);

  const fetchMentors = async () => {
    setLoading(true);
    setError(null);
    const mentorsPath = 'mentors';
    try {
      const q = query(collection(db, 'mentors'), orderBy('createdAt', 'desc'));
      const querySnapshot = await getDocs(q);
      const mentorsList: MentorProfile[] = [];
      querySnapshot.forEach((doc) => {
        mentorsList.push({ id: doc.id, ...doc.data() } as MentorProfile);
      });
      setMentors(mentorsList);
    } catch (err) {
      console.error('Failed to fetch mentors', err);
      // Fallback or display secure error structure
      try {
        handleFirestoreError(err, OperationType.LIST, mentorsPath);
      } catch (firestoreErr: any) {
        setError('Unable to load mentor profiles. Please log in first or verify your connection.');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMentors();
  }, []);

  // Filter mentors based on queries
  const filteredMentors = mentors.filter((mentor) => {
    const matchesSearch = 
      mentor.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      mentor.bio.toLowerCase().includes(searchQuery.toLowerCase()) ||
      mentor.domain.toLowerCase().includes(searchQuery.toLowerCase());
      
    const matchesDomain = selectedDomain === 'All' || mentor.domain === selectedDomain;
    
    return matchesSearch && matchesDomain;
  });

  const domainsList = ['All', ...Array.from(new Set(mentors.map((m) => m.domain)))];

  const handleBookingSuccess = () => {
    setBookingMentor(null);
    setBookingSuccess(true);
    setTimeout(() => setBookingSuccess(false), 5000); // Clear after 5s
  };

  return (
    <div className="space-y-8" id="mentor-directory">
      {/* Directory Header Banner */}
      <div className="bg-gradient-to-r from-slate-900 to-slate-800 text-white rounded-2xl p-8 md:p-10 shadow-lg relative overflow-hidden">
        <div className="absolute top-0 right-0 p-4 opacity-5 pointer-events-none">
          <BookOpen className="w-64 h-64" />
        </div>
        <div className="relative z-10 max-w-xl">
          <h2 className="text-3xl font-extrabold tracking-tight font-display">Alumni Mentor Directory</h2>
          <p className="mt-3 text-slate-300 text-base leading-relaxed">
            Connect with seasoned alumni who have walked your path. Book individual sessions to talk career guidance, interviewing tips, and industry advice.
          </p>
        </div>
      </div>

      {/* Success Alert */}
      <AnimatePresence>
        {bookingSuccess && (
          <motion.div 
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="p-4 bg-emerald-50 border border-emerald-100 text-emerald-800 rounded-xl flex items-center gap-3 shadow-sm"
          >
            <div className="p-1 bg-emerald-100 text-emerald-700 rounded-lg">
              <Check className="w-5 h-5" />
            </div>
            <div>
              <p className="font-semibold text-sm">Booking Request Sent Successfully!</p>
              <p className="text-xs text-emerald-600 mt-0.5">The mentor will receive your request. Monitor statuses on your Dashboard.</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Search and Filter Panels */}
      <div className="bg-white rounded-xl border border-slate-100 p-5 shadow-sm flex flex-col md:flex-row gap-4 items-center justify-between">
        <div className="relative w-full md:max-w-sm">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text"
            placeholder="Search by name, expertise, keyword..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
          />
        </div>

        <div className="flex gap-2.5 items-center w-full md:w-auto overflow-x-auto py-1">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1 shrink-0">
            <Filter className="w-3.5 h-3.5" /> Domain:
          </span>
          {domainsList.map((domain) => (
            <button
              key={domain}
              onClick={() => setSelectedDomain(domain)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all shrink-0 ${
                selectedDomain === domain
                  ? 'bg-indigo-600 text-white font-semibold'
                  : 'bg-slate-50 text-slate-600 hover:bg-slate-100 border border-slate-100'
              }`}
            >
              {domain}
            </button>
          ))}
        </div>
      </div>

      {/* Main Mentor Grid */}
      {loading ? (
        <div className="py-20 text-center">
          <RefreshCw className="w-8 h-8 text-indigo-600 animate-spin mx-auto mb-3" />
          <p className="text-sm text-slate-500 font-medium">Loading mentor directory...</p>
        </div>
      ) : error ? (
        <div className="py-12 px-6 text-center border-2 border-dashed border-slate-100 rounded-2xl bg-white">
          <AlertCircle className="w-10 h-10 text-red-500 mx-auto mb-3" />
          <h3 className="text-base font-bold text-slate-900 font-display">Something went wrong</h3>
          <p className="text-sm text-slate-500 mt-1 max-w-sm mx-auto">{error}</p>
          <button
            onClick={fetchMentors}
            className="mt-4 px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-lg transition-colors"
          >
            Retry Loading
          </button>
        </div>
      ) : filteredMentors.length === 0 ? (
        <div className="py-16 text-center border-2 border-dashed border-slate-100 rounded-2xl bg-white">
          <p className="text-slate-400 font-medium">No mentors found matching your search parameters.</p>
          <p className="text-xs text-slate-400 mt-1">Try resetting filters or adjusting search queries.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredMentors.map((mentor) => (
            <motion.div
              layout
              key={mentor.id}
              className="bg-white border border-slate-100 rounded-2xl shadow-sm hover:shadow-md transition-shadow p-6 flex flex-col justify-between"
              id={`mentor-card-${mentor.id}`}
            >
              <div>
                {/* Header */}
                <div className="flex items-start justify-between mb-4">
                  <div>
                    <h3 className="text-lg font-bold text-slate-900 font-display">{mentor.name}</h3>
                    <span className="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-semibold bg-indigo-50 text-indigo-700 mt-1.5 border border-indigo-100/50">
                      {mentor.domain}
                    </span>
                  </div>
                  <div className="flex flex-col items-end">
                    <span className="text-xs text-slate-400">Experience</span>
                    <span className="text-sm font-bold text-slate-700">{mentor.experience} {mentor.experience === 1 ? 'year' : 'years'}</span>
                  </div>
                </div>

                {/* Bio */}
                <p className="text-slate-600 text-sm leading-relaxed mb-5 line-clamp-3">
                  {mentor.bio}
                </p>

                {/* Availability Preview */}
                <div className="border-t border-slate-50 pt-4 mb-6">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">
                    <Calendar className="w-3.5 h-3.5" />
                    Available Slots
                  </div>
                  <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                    {mentor.availability.slice(0, 3).map((slot, i) => (
                      <span key={i} className="text-[11px] font-medium bg-slate-50 border border-slate-100 text-slate-600 px-2.5 py-1 rounded-md">
                        {slot}
                      </span>
                    ))}
                    {mentor.availability.length > 3 && (
                      <span className="text-[11px] font-bold text-indigo-600 px-2.5 py-1">
                        +{mentor.availability.length - 3} more
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Action Button */}
              {currentUserProfile?.role === 'alumni' && currentUserProfile?.id === mentor.id ? (
                <div className="w-full text-center py-2 bg-slate-50 text-slate-500 text-xs font-medium rounded-xl border border-slate-100">
                  This is your public mentor profile
                </div>
              ) : (
                <button
                  onClick={() => setBookingMentor(mentor)}
                  disabled={!auth.currentUser}
                  className="w-full py-2.5 bg-slate-900 hover:bg-slate-800 disabled:bg-slate-100 disabled:text-slate-400 text-white font-bold text-sm rounded-xl transition-all shadow-sm flex items-center justify-center gap-1.5"
                  id={`book-mentor-${mentor.id}`}
                >
                  <Briefcase className="w-4 h-4" />
                  {auth.currentUser ? 'Request Mentorship' : 'Login to Request'}
                </button>
              )}
            </motion.div>
          ))}
        </div>
      )}

      {/* Booking Modal render */}
      <AnimatePresence>
        {bookingMentor && (
          <BookingModal
            mentor={bookingMentor}
            onClose={() => setBookingMentor(null)}
            onSuccess={handleBookingSuccess}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
