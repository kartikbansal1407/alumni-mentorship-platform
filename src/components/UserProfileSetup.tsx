import React, { useState } from 'react';
import { db, auth, handleFirestoreError, OperationType } from '../lib/firebase';
import { doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { UserRole } from '../types';
import { Sparkles, GraduationCap, Briefcase, Plus, Trash2, CheckCircle2 } from 'lucide-react';
import { motion } from 'motion/react';

interface UserProfileSetupProps {
  onComplete: (userProfile: any, mentorProfile?: any) => void;
}

export default function UserProfileSetup({ onComplete }: UserProfileSetupProps) {
  const [role, setRole] = useState<UserRole>('student');
  const [name, setName] = useState(auth.currentUser?.displayName || '');
  const [domain, setDomain] = useState('');
  const [experience, setExperience] = useState<number>(1);
  const [bio, setBio] = useState('');
  const [availability, setAvailability] = useState<string[]>(['Mondays 4:00 PM - 5:00 PM', 'Wednesdays 2:00 PM - 3:00 PM']);
  const [newSlot, setNewSlot] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const addSlot = () => {
    if (newSlot.trim() && !availability.includes(newSlot.trim())) {
      setAvailability([...availability, newSlot.trim()]);
      setNewSlot('');
    }
  };

  const removeSlot = (index: number) => {
    setAvailability(availability.filter((_, i) => i !== index));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Please enter your name.');
      return;
    }

    const currentUser = auth.currentUser;
    if (!currentUser) {
      setError('You must be signed in.');
      return;
    }

    setIsSubmitting(true);
    setError(null);

    const userPath = `users/${currentUser.uid}`;
    const mentorPath = `mentors/${currentUser.uid}`;

    try {
      const userPayload = {
        id: currentUser.uid,
        name: name.trim(),
        email: currentUser.email || '',
        role: role,
        createdAt: serverTimestamp()
      };

      // Create main user profile
      try {
        await setDoc(doc(db, 'users', currentUser.uid), userPayload);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, userPath);
      }

      let mentorPayload = null;
      if (role === 'alumni') {
        if (!domain.trim()) {
          setError('Please provide your professional domain.');
          setIsSubmitting(false);
          return;
        }

        mentorPayload = {
          id: currentUser.uid,
          userId: currentUser.uid,
          name: name.trim(),
          email: currentUser.email || '',
          domain: domain.trim(),
          experience: Number(experience),
          bio: bio.trim(),
          availability: availability,
          createdAt: serverTimestamp()
        };

        // Create mentor profile
        try {
          await setDoc(doc(db, 'mentors', currentUser.uid), mentorPayload);
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, mentorPath);
        }
      }

      onComplete(userPayload, mentorPayload);
    } catch (err: any) {
      console.error('Failed to save profile', err);
      setError(err.message || 'Failed to complete profile registration. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto my-12" id="user-profile-setup">
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-white rounded-2xl shadow-xl border border-slate-100 p-8 md:p-10 overflow-hidden"
      >
        <div className="text-center mb-10">
          <div className="inline-flex items-center justify-center p-3 bg-indigo-50 text-indigo-600 rounded-2xl mb-4">
            <Sparkles className="w-8 h-8" />
          </div>
          <h2 className="text-3xl font-bold tracking-tight text-slate-900 font-display">Complete Your Profile</h2>
          <p className="mt-2 text-slate-500">Welcome! Let's customize your account on the Alumni Mentorship Platform.</p>
        </div>

        {error && (
          <div className="mb-6 p-4 bg-red-50 text-red-600 rounded-xl text-sm border border-red-100 font-mono">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-8">
          {/* Role Choice */}
          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-3">I am registering as a:</label>
            <div className="grid grid-cols-2 gap-4">
              <button
                type="button"
                onClick={() => setRole('student')}
                className={`flex flex-col items-center justify-center p-5 rounded-2xl border-2 text-center transition-all ${
                  role === 'student'
                    ? 'border-indigo-600 bg-indigo-50/50 text-indigo-700'
                    : 'border-slate-100 bg-slate-50 text-slate-600 hover:border-slate-200 hover:bg-slate-100/50'
                }`}
                id="role-student-btn"
              >
                <GraduationCap className="w-8 h-8 mb-2" />
                <span className="font-bold text-base">Student</span>
                <span className="text-xs text-slate-500 mt-1">Looking for guidance and advice</span>
              </button>

              <button
                type="button"
                onClick={() => setRole('alumni')}
                className={`flex flex-col items-center justify-center p-5 rounded-2xl border-2 text-center transition-all ${
                  role === 'alumni'
                    ? 'border-indigo-600 bg-indigo-50/50 text-indigo-700'
                    : 'border-slate-100 bg-slate-50 text-slate-600 hover:border-slate-200 hover:bg-slate-100/50'
                }`}
                id="role-alumni-btn"
              >
                <Briefcase className="w-8 h-8 mb-2" />
                <span className="font-bold text-base">Alumni / Mentor</span>
                <span className="text-xs text-slate-500 mt-1">Willing to mentor and share knowledge</span>
              </button>
            </div>
          </div>

          {/* General Fields */}
          <div className="space-y-4">
            <div>
              <label htmlFor="full-name" className="block text-sm font-semibold text-slate-700 mb-1">Full Name</label>
              <input
                id="full-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-colors"
                placeholder="e.g. Jane Doe"
              />
            </div>
            <div>
              <label htmlFor="email-display" className="block text-sm font-semibold text-slate-700 mb-1">Email Address</label>
              <input
                id="email-display"
                type="email"
                disabled
                value={auth.currentUser?.email || ''}
                className="w-full px-4 py-3 rounded-xl bg-slate-50 border border-slate-200 text-slate-500"
              />
              <span className="text-xs text-slate-400 mt-1 block">Your email is managed securely via Google authentication.</span>
            </div>
          </div>

          {/* Mentor Fields (Conditional) */}
          {role === 'alumni' && (
            <motion.div 
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              className="space-y-6 pt-6 border-t border-slate-100"
            >
              <h3 className="text-lg font-bold text-slate-900 font-display flex items-center gap-2">
                <Briefcase className="w-5 h-5 text-indigo-600" />
                Mentor Professional Details
              </h3>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="mentor-domain" className="block text-sm font-semibold text-slate-700 mb-1">Professional Domain</label>
                  <select
                    id="mentor-domain"
                    required={role === 'alumni'}
                    value={domain}
                    onChange={(e) => setDomain(e.target.value)}
                    className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-colors"
                  >
                    <option value="">Select Domain</option>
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
                  <label htmlFor="mentor-experience" className="block text-sm font-semibold text-slate-700 mb-1">Years of Experience</label>
                  <input
                    id="mentor-experience"
                    type="number"
                    min="0"
                    max="60"
                    required={role === 'alumni'}
                    value={experience}
                    onChange={(e) => setExperience(Math.max(0, parseInt(e.target.value) || 0))}
                    className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-colors"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="mentor-bio" className="block text-sm font-semibold text-slate-700 mb-1">Professional Bio</label>
                <textarea
                  id="mentor-bio"
                  rows={4}
                  required={role === 'alumni'}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Tell students about your career path, achievements, and how you can help them..."
                  className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-colors"
                />
              </div>

              {/* Availability Slots */}
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">Your Weekly Availability Slots</label>
                <p className="text-xs text-slate-400 mb-3">Add specific slots when students can request to book sessions.</p>
                
                <div className="flex gap-2 mb-3">
                  <input
                    type="text"
                    value={newSlot}
                    onChange={(e) => setNewSlot(e.target.value)}
                    placeholder="e.g. Mondays 4:00 PM - 5:00 PM"
                    className="flex-1 px-4 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                    onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addSlot())}
                  />
                  <button
                    type="button"
                    onClick={addSlot}
                    className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white font-medium rounded-xl text-sm transition-colors flex items-center gap-1"
                  >
                    <Plus className="w-4 h-4" /> Add
                  </button>
                </div>

                {availability.length === 0 ? (
                  <p className="text-sm text-amber-600 font-medium">Please add at least one availability slot.</p>
                ) : (
                  <div className="flex flex-wrap gap-2 max-h-32 overflow-y-auto p-2 bg-slate-50 border border-slate-100 rounded-xl">
                    {availability.map((slot, index) => (
                      <div key={index} className="flex items-center gap-2 bg-white border border-slate-200 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-700">
                        <span>{slot}</span>
                        <button
                          type="button"
                          onClick={() => removeSlot(index)}
                          className="text-red-500 hover:text-red-700 p-0.5 hover:bg-red-50 rounded"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </motion.div>
          )}

          {/* Submit Button */}
          <button
            type="submit"
            disabled={isSubmitting || (role === 'alumni' && availability.length === 0)}
            className="w-full py-4 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 text-white font-semibold rounded-xl shadow-lg shadow-indigo-100 hover:shadow-xl transition-all flex items-center justify-center gap-2"
            id="submit-profile-btn"
          >
            {isSubmitting ? (
              <span className="inline-block animate-spin border-2 border-white border-t-transparent rounded-full w-5 h-5"></span>
            ) : (
              <>
                <CheckCircle2 className="w-5 h-5" />
                Complete Profile Setup
              </>
            )}
          </button>
        </form>
      </motion.div>
    </div>
  );
}
