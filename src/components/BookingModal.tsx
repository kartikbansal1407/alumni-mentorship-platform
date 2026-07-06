import React, { useState } from 'react';
import { MentorProfile } from '../types';
import { db, auth, handleFirestoreError, OperationType } from '../lib/firebase';
import { collection, doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { X, Calendar, MessageSquare, AlertCircle, Check } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface BookingModalProps {
  mentor: MentorProfile;
  onClose: () => void;
  onSuccess: () => void;
}

export default function BookingModal({ mentor, onClose, onSuccess }: BookingModalProps) {
  const [selectedSlot, setSelectedSlot] = useState(mentor.availability[0] || '');
  const [topic, setTopic] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const currentUser = auth.currentUser;
    if (!currentUser) {
      setError('You must be signed in to book a session.');
      return;
    }

    if (!selectedSlot) {
      setError('Please select an availability slot.');
      return;
    }

    if (!topic.trim()) {
      setError('Please provide a topic or questions to discuss.');
      return;
    }

    setIsSubmitting(true);
    setError(null);

    const bookingId = `book_${Math.random().toString(36).substring(2, 15)}`;
    const path = `bookings/${bookingId}`;

    try {
      const bookingData = {
        id: bookingId,
        mentorId: mentor.id,
        mentorName: mentor.name,
        studentId: currentUser.uid,
        studentName: currentUser.displayName || 'Anonymous Student',
        studentEmail: currentUser.email || '',
        topic: topic.trim(),
        dateTime: selectedSlot,
        status: 'pending' as const,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      };

      await setDoc(doc(db, 'bookings', bookingId), bookingData);
      onSuccess();
    } catch (err: any) {
      console.error('Failed to create booking', err);
      setError(err.message || 'Failed to submit booking request. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm" id="booking-modal-overlay">
      <motion.div 
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="relative bg-white w-full max-w-lg rounded-2xl shadow-2xl border border-slate-100 overflow-hidden"
        id="booking-modal-content"
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4 bg-slate-50">
          <div>
            <h3 className="text-lg font-bold text-slate-900 font-display">Book Mentorship Session</h3>
            <p className="text-xs text-slate-500">Request a meeting with {mentor.name}</p>
          </div>
          <button 
            onClick={onClose}
            className="p-1.5 hover:bg-slate-200 rounded-lg text-slate-400 hover:text-slate-600 transition-colors"
            id="close-booking-modal-btn"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-6">
          {error && (
            <div className="p-3.5 bg-red-50 text-red-600 rounded-xl text-xs border border-red-100 font-mono flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="p-4 bg-indigo-50/50 border border-indigo-100 rounded-xl">
            <h4 className="text-xs font-bold uppercase tracking-wider text-indigo-700">Mentor Focus</h4>
            <p className="text-sm font-semibold text-slate-800 mt-1">{mentor.domain}</p>
            <p className="text-xs text-slate-500 mt-1 line-clamp-2">{mentor.bio}</p>
          </div>

          {/* Availability selection */}
          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-2 flex items-center gap-1.5">
              <Calendar className="w-4 h-4 text-slate-500" />
              Select Available Session Slot
            </label>
            {mentor.availability.length === 0 ? (
              <p className="text-sm text-amber-600">This mentor has no listed availability currently.</p>
            ) : (
              <div className="grid grid-cols-1 gap-2.5 max-h-40 overflow-y-auto">
                {mentor.availability.map((slot, index) => (
                  <button
                    key={index}
                    type="button"
                    onClick={() => setSelectedSlot(slot)}
                    className={`flex items-center justify-between p-3 rounded-xl border text-left text-sm transition-all ${
                      selectedSlot === slot
                        ? 'border-indigo-600 bg-indigo-50/30 font-semibold text-indigo-700'
                        : 'border-slate-200 hover:border-slate-300 bg-slate-50 hover:bg-slate-100/50 text-slate-600'
                    }`}
                  >
                    <span>{slot}</span>
                    {selectedSlot === slot && <Check className="w-4 h-4 text-indigo-600 shrink-0" />}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Topic */}
          <div>
            <label htmlFor="topic-input" className="block text-sm font-semibold text-slate-700 mb-2 flex items-center gap-1.5">
              <MessageSquare className="w-4 h-4 text-slate-500" />
              What would you like to discuss?
            </label>
            <textarea
              id="topic-input"
              rows={4}
              required
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="Detail your goals for this session, questions you want to ask, or any background about yourself..."
              className="w-full px-4 py-3 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-colors"
            />
          </div>

          <div className="flex gap-3 justify-end border-t border-slate-100 pt-5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-slate-600 hover:text-slate-800 hover:bg-slate-100 font-medium rounded-xl text-sm transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || mentor.availability.length === 0}
              className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 text-white font-semibold rounded-xl text-sm shadow-md shadow-indigo-100 transition-colors flex items-center gap-1.5"
              id="submit-booking-request-btn"
            >
              {isSubmitting ? (
                <span className="inline-block animate-spin border-2 border-white border-t-transparent rounded-full w-4 h-4"></span>
              ) : (
                'Request Session'
              )}
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
}
