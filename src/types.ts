export type UserRole = 'student' | 'alumni' | 'admin';

export interface AppUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  createdAt: any; // Firestore Timestamp
}

export interface MentorProfile {
  id: string; // Matches userId
  userId: string;
  name: string;
  email: string;
  domain: string;
  experience: number;
  bio: string;
  availability: string[];
  createdAt: any; // Firestore Timestamp
}

export type BookingStatus = 'pending' | 'approved' | 'rejected' | 'completed';

export interface Booking {
  id: string;
  mentorId: string;
  mentorName: string;
  studentId: string;
  studentName: string;
  studentEmail: string;
  topic: string;
  dateTime: string;
  status: BookingStatus;
  createdAt: any; // Firestore Timestamp
  updatedAt: any; // Firestore Timestamp
}

export interface DiscussionPost {
  id: string;
  title: string;
  content: string;
  authorId: string;
  authorName: string;
  authorRole: UserRole;
  category: string;
  likesCount: number;
  likedBy: string[]; // List of user IDs who liked
  repliesCount: number;
  createdAt: any; // Firestore Timestamp
}

export interface DiscussionReply {
  id: string;
  content: string;
  authorId: string;
  authorName: string;
  authorRole: UserRole;
  createdAt: any; // Firestore Timestamp
}
