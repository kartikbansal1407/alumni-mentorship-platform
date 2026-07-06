import React, { useState, useEffect } from 'react';
import { db, auth, handleFirestoreError, OperationType } from '../lib/firebase';
import { collection, doc, query, getDocs, setDoc, updateDoc, deleteDoc, orderBy, serverTimestamp, increment, arrayUnion, arrayRemove } from 'firebase/firestore';
import { DiscussionPost, DiscussionReply, AppUser } from '../types';
import { MessageSquare, Heart, Send, Plus, CornerDownRight, X, User, Tag, Clock, ChevronDown, ChevronUp, AlertCircle, RefreshCw } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface DiscussionForumProps {
  currentUserProfile: AppUser | null;
}

export default function DiscussionForum({ currentUserProfile }: DiscussionForumProps) {
  const [posts, setPosts] = useState<DiscussionPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Expanded post for viewing details and replying
  const [expandedPostId, setExpandedPostId] = useState<string | null>(null);
  const [replies, setReplies] = useState<{ [postId: string]: DiscussionReply[] }>({});
  const [replyLoading, setReplyLoading] = useState<string | null>(null);
  const [newReplyContent, setNewReplyContent] = useState('');

  // Dialog/Modal for creating a post
  const [isCreatingPost, setIsCreatingPost] = useState(false);
  const [newPostTitle, setNewPostTitle] = useState('');
  const [newPostContent, setNewPostContent] = useState('');
  const [newPostCategory, setNewPostCategory] = useState('Career Advice');
  const [postSubmitting, setPostSubmitting] = useState(false);

  // Filters
  const [activeCategory, setActiveCategory] = useState('All');
  const categories = ['All', 'Career Advice', 'Interview Prep', 'Industry Trends', 'General Guidance'];

  const fetchPosts = async () => {
    setLoading(true);
    setError(null);
    const path = 'discussions';
    try {
      const q = query(collection(db, 'discussions'), orderBy('createdAt', 'desc'));
      const querySnapshot = await getDocs(q);
      const postsList: DiscussionPost[] = [];
      querySnapshot.forEach((doc) => {
        const data = doc.data();
        postsList.push({
          id: doc.id,
          title: data.title,
          content: data.content,
          authorId: data.authorId,
          authorName: data.authorName,
          authorRole: data.authorRole,
          category: data.category,
          likesCount: data.likesCount || 0,
          likedBy: data.likedBy || [],
          repliesCount: data.repliesCount || 0,
          createdAt: data.createdAt
        } as DiscussionPost);
      });
      setPosts(postsList);
    } catch (err) {
      console.error('Failed to fetch discussion posts', err);
      try {
        handleFirestoreError(err, OperationType.LIST, path);
      } catch (firestoreErr) {
        setError('Unable to load forum discussions. Please sign in or try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPosts();
  }, []);

  const fetchReplies = async (postId: string) => {
    setReplyLoading(postId);
    const path = `discussions/${postId}/replies`;
    try {
      const q = query(collection(db, 'discussions', postId, 'replies'), orderBy('createdAt', 'asc'));
      const querySnapshot = await getDocs(q);
      const repliesList: DiscussionReply[] = [];
      querySnapshot.forEach((doc) => {
        repliesList.push({ id: doc.id, ...doc.data() } as DiscussionReply);
      });
      setReplies(prev => ({ ...prev, [postId]: repliesList }));
    } catch (err) {
      console.error('Failed to fetch replies', err);
      handleFirestoreError(err, OperationType.LIST, path);
    } finally {
      setReplyLoading(null);
    }
  };

  const handleToggleExpand = (postId: string) => {
    if (expandedPostId === postId) {
      setExpandedPostId(null);
    } else {
      setExpandedPostId(postId);
      fetchReplies(postId);
    }
  };

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    const currentUser = auth.currentUser;
    if (!currentUser || !currentUserProfile) {
      setError('You must be signed in with a complete profile to post.');
      return;
    }

    if (!newPostTitle.trim() || !newPostContent.trim()) {
      setError('Title and Content cannot be empty.');
      return;
    }

    setPostSubmitting(true);
    const postId = `post_${Math.random().toString(36).substring(2, 15)}`;
    const path = `discussions/${postId}`;

    try {
      const postPayload = {
        id: postId,
        title: newPostTitle.trim(),
        content: newPostContent.trim(),
        authorId: currentUser.uid,
        authorName: currentUserProfile.name,
        authorRole: currentUserProfile.role,
        category: newPostCategory,
        likesCount: 0,
        likedBy: [],
        repliesCount: 0,
        createdAt: serverTimestamp()
      };

      await setDoc(doc(db, 'discussions', postId), postPayload);
      
      // Reset & reload
      setNewPostTitle('');
      setNewPostContent('');
      setIsCreatingPost(false);
      fetchPosts();
    } catch (err) {
      console.error('Failed to create post', err);
      handleFirestoreError(err, OperationType.CREATE, path);
    } finally {
      setPostSubmitting(false);
    }
  };

  const handleLikePost = async (post: DiscussionPost) => {
    const currentUser = auth.currentUser;
    if (!currentUser) return;

    const isLiked = post.likedBy.includes(currentUser.uid);
    const path = `discussions/${post.id}`;

    const updatedLikedBy = isLiked
      ? post.likedBy.filter(uid => uid !== currentUser.uid)
      : [...post.likedBy, currentUser.uid];

    const updatedLikesCount = isLiked ? post.likesCount - 1 : post.likesCount + 1;

    try {
      await updateDoc(doc(db, 'discussions', post.id), {
        likedBy: isLiked ? arrayRemove(currentUser.uid) : arrayUnion(currentUser.uid),
        likesCount: increment(isLiked ? -1 : 1)
      });

      // Update local state smoothly
      setPosts(prev => prev.map(p => {
        if (p.id === post.id) {
          return { ...p, likedBy: updatedLikedBy, likesCount: updatedLikesCount };
        }
        return p;
      }));
    } catch (err) {
      console.error('Failed to update likes', err);
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const handleAddReply = async (postId: string) => {
    const currentUser = auth.currentUser;
    if (!currentUser || !currentUserProfile) return;

    if (!newReplyContent.trim()) return;

    const replyId = `rep_${Math.random().toString(36).substring(2, 15)}`;
    const replyPath = `discussions/${postId}/replies/${replyId}`;
    const postPath = `discussions/${postId}`;

    try {
      const replyPayload = {
        id: replyId,
        content: newReplyContent.trim(),
        authorId: currentUser.uid,
        authorName: currentUserProfile.name,
        authorRole: currentUserProfile.role,
        createdAt: serverTimestamp()
      };

      // Add reply to subcollection
      await setDoc(doc(db, 'discussions', postId, 'replies', replyId), replyPayload);

      // Increment repliesCount in the post document
      await updateDoc(doc(db, 'discussions', postId), {
        repliesCount: increment(1)
      });

      // Refresh replies list
      setNewReplyContent('');
      fetchReplies(postId);

      // Update replies count in local state
      setPosts(prev => prev.map(p => {
        if (p.id === postId) {
          return { ...p, repliesCount: p.repliesCount + 1 };
        }
        return p;
      }));
    } catch (err) {
      console.error('Failed to save reply', err);
      handleFirestoreError(err, OperationType.CREATE, replyPath);
    }
  };

  const filteredPosts = posts.filter(post => 
    activeCategory === 'All' || post.category === activeCategory
  );

  return (
    <div className="space-y-8" id="discussion-forum">
      {/* Forum Header Banner */}
      <div className="bg-gradient-to-r from-indigo-900 to-slate-900 text-white rounded-2xl p-8 shadow-lg flex justify-between items-center relative overflow-hidden">
        <div className="relative z-10 max-w-lg">
          <h2 className="text-3xl font-extrabold tracking-tight font-display">Discussion Board</h2>
          <p className="mt-2 text-indigo-200 text-sm leading-relaxed">
            Ask questions, share insights, discuss career paths, and exchange resources. Mentors and students contribute collaboratively here.
          </p>
        </div>
        <button
          onClick={() => setIsCreatingPost(true)}
          className="relative z-10 px-5 py-3 bg-white text-indigo-900 hover:bg-indigo-50 font-bold rounded-xl text-sm transition-colors flex items-center gap-2 shadow-sm shrink-0"
          id="new-post-btn"
        >
          <Plus className="w-5 h-5" /> Start Discussion
        </button>
      </div>

      {/* Forum Category Tabs */}
      <div className="flex gap-2 items-center overflow-x-auto py-1 border-b border-slate-200">
        {categories.map((cat) => (
          <button
            key={cat}
            onClick={() => setActiveCategory(cat)}
            className={`px-4 py-2 text-sm font-semibold transition-all shrink-0 border-b-2 -mb-0.5 ${
              activeCategory === cat
                ? 'border-indigo-600 text-indigo-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Main Discussions Feed */}
      {loading ? (
        <div className="py-20 text-center">
          <RefreshCw className="w-8 h-8 text-indigo-600 animate-spin mx-auto mb-3" />
          <p className="text-sm text-slate-500 font-medium">Loading forum board...</p>
        </div>
      ) : error ? (
        <div className="py-12 px-6 text-center border-2 border-dashed border-slate-100 rounded-2xl bg-white">
          <AlertCircle className="w-10 h-10 text-red-500 mx-auto mb-3" />
          <h3 className="text-base font-bold text-slate-900 font-display">Something went wrong</h3>
          <p className="text-sm text-slate-500 mt-1 max-w-sm mx-auto">{error}</p>
          <button
            onClick={fetchPosts}
            className="mt-4 px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-lg transition-colors"
          >
            Retry Loading
          </button>
        </div>
      ) : filteredPosts.length === 0 ? (
        <div className="py-16 text-center border-2 border-dashed border-slate-100 rounded-2xl bg-white">
          <p className="text-slate-400 font-medium">No discussion topics in this category yet.</p>
          <p className="text-xs text-slate-400 mt-1">Be the first to ask or share something!</p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredPosts.map((post) => {
            const isLiked = auth.currentUser && post.likedBy.includes(auth.currentUser.uid);
            const isExpanded = expandedPostId === post.id;
            
            return (
              <div 
                key={post.id} 
                className="bg-white border border-slate-100 rounded-xl p-5 md:p-6 shadow-sm hover:shadow-md transition-shadow"
                id={`post-${post.id}`}
              >
                {/* Topic Metadata & Category Tag */}
                <div className="flex items-center gap-2 mb-3">
                  <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold tracking-wider uppercase bg-slate-50 border border-slate-200 text-slate-600">
                    {post.category}
                  </span>
                  <span className="text-[11px] text-slate-400 flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    {post.createdAt ? new Date(post.createdAt.seconds * 1000).toLocaleDateString() : 'Just now'}
                  </span>
                </div>

                {/* Main Post Title and Body */}
                <h3 className="text-lg font-bold text-slate-900 font-display leading-tight">{post.title}</h3>
                <p className="text-slate-600 text-sm mt-2 whitespace-pre-wrap leading-relaxed">{post.content}</p>

                {/* Author Info Panel */}
                <div className="flex items-center justify-between border-t border-slate-50 pt-4 mt-5">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center border border-slate-200">
                      <User className="w-4 h-4 text-slate-500" />
                    </div>
                    <div>
                      <p className="text-xs font-bold text-slate-800">{post.authorName}</p>
                      <p className="text-[10px] text-indigo-600 font-semibold uppercase tracking-wider">{post.authorRole}</p>
                    </div>
                  </div>

                  {/* Actions (Like and Reply Toggle) */}
                  <div className="flex items-center gap-3">
                    {/* Like Action */}
                    <button
                      onClick={() => handleLikePost(post)}
                      disabled={!auth.currentUser}
                      className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                        isLiked 
                          ? 'bg-rose-50 text-rose-600 border border-rose-100' 
                          : 'hover:bg-slate-50 text-slate-500 border border-transparent'
                      }`}
                      id={`like-post-${post.id}`}
                    >
                      <Heart className={`w-4 h-4 ${isLiked ? 'fill-rose-500' : ''}`} />
                      <span>{post.likesCount}</span>
                    </button>

                    {/* Replies Toggle */}
                    <button
                      onClick={() => handleToggleExpand(post.id)}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border transition-all ${
                        isExpanded
                          ? 'bg-indigo-50 border-indigo-100 text-indigo-700'
                          : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                      id={`expand-replies-${post.id}`}
                    >
                      <MessageSquare className="w-4 h-4" />
                      <span>{post.repliesCount} {post.repliesCount === 1 ? 'Reply' : 'Replies'}</span>
                      {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>

                {/* Collapsible Replies Sub-Panel */}
                <AnimatePresence>
                  {isExpanded && (
                    <motion.div 
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      className="overflow-hidden border-t border-slate-100 mt-5 pt-5 space-y-4"
                    >
                      {replyLoading === post.id ? (
                        <div className="py-6 text-center text-xs text-slate-400">
                          <RefreshCw className="w-4 h-4 animate-spin mx-auto mb-1 text-slate-400" />
                          Loading replies...
                        </div>
                      ) : (
                        <div className="space-y-3 pl-3 md:pl-6 border-l-2 border-slate-100">
                          {/* Replies List */}
                          {(replies[post.id] || []).length === 0 ? (
                            <p className="text-xs text-slate-400 italic py-2">No replies yet. Join the discussion by adding a reply below.</p>
                          ) : (
                            (replies[post.id] || []).map((reply) => (
                              <div key={reply.id} className="bg-slate-50 border border-slate-100/50 rounded-xl p-3.5 text-sm">
                                <div className="flex items-center gap-2 mb-1.5">
                                  <span className="text-xs font-bold text-slate-800">{reply.authorName}</span>
                                  <span className="text-[9px] font-semibold bg-indigo-100 text-indigo-800 uppercase px-1.5 py-0.5 rounded-md">
                                    {reply.authorRole}
                                  </span>
                                  <span className="text-[10px] text-slate-400 ml-auto">
                                    {reply.createdAt ? new Date(reply.createdAt.seconds * 1000).toLocaleDateString() : 'Just now'}
                                  </span>
                                </div>
                                <p className="text-slate-600 text-xs leading-relaxed">{reply.content}</p>
                              </div>
                            ))
                          )}

                          {/* Post Reply Input Form */}
                          {auth.currentUser ? (
                            <div className="flex gap-2.5 items-end pt-3">
                              <div className="flex-1">
                                <textarea
                                  rows={1}
                                  value={newReplyContent}
                                  onChange={(e) => setNewReplyContent(e.target.value)}
                                  placeholder="Write a reply..."
                                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter' && !e.shiftKey) {
                                      e.preventDefault();
                                      handleAddReply(post.id);
                                    }
                                  }}
                                />
                              </div>
                              <button
                                onClick={() => handleAddReply(post.id)}
                                disabled={!newReplyContent.trim()}
                                className="p-2 bg-indigo-600 disabled:bg-indigo-300 hover:bg-indigo-700 text-white rounded-xl transition-colors"
                              >
                                <Send className="w-4 h-4" />
                              </button>
                            </div>
                          ) : (
                            <p className="text-[11px] text-slate-400 pt-2">Please login to write replies in discussions.</p>
                          )}
                        </div>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      )}

      {/* Start Discussion Dialog Modal */}
      <AnimatePresence>
        {isCreatingPost && (
          <div className="fixed inset-0 z-50 overflow-y-auto flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm" id="create-post-modal">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white w-full max-w-lg rounded-2xl shadow-2xl border border-slate-100 overflow-hidden"
            >
              <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4 bg-slate-50">
                <h3 className="text-base font-bold text-slate-900 font-display">Create a New Topic</h3>
                <button 
                  onClick={() => setIsCreatingPost(false)}
                  className="p-1.5 hover:bg-slate-200 rounded-lg text-slate-400 hover:text-slate-600"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleCreatePost} className="p-6 space-y-4">
                <div>
                  <label htmlFor="post-title" className="block text-xs font-bold uppercase text-slate-500 tracking-wider mb-1.5">Discussion Title</label>
                  <input
                    id="post-title"
                    type="text"
                    required
                    placeholder="What is your topic about? (Be concise and specific)"
                    value={newPostTitle}
                    onChange={(e) => setNewPostTitle(e.target.value)}
                    className="w-full px-4 py-3 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-colors"
                  />
                </div>

                <div>
                  <label htmlFor="post-category" className="block text-xs font-bold uppercase text-slate-500 tracking-wider mb-1.5">Category</label>
                  <select
                    id="post-category"
                    value={newPostCategory}
                    onChange={(e) => setNewPostCategory(e.target.value)}
                    className="w-full px-4 py-3 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-colors bg-white"
                  >
                    <option value="Career Advice">Career Advice</option>
                    <option value="Interview Prep">Interview Prep</option>
                    <option value="Industry Trends">Industry Trends</option>
                    <option value="General Guidance">General Guidance</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="post-content" className="block text-xs font-bold uppercase text-slate-500 tracking-wider mb-1.5">Message / Content</label>
                  <textarea
                    id="post-content"
                    rows={6}
                    required
                    placeholder="Write your detailed questions, ideas, or insights here..."
                    value={newPostContent}
                    onChange={(e) => setNewPostContent(e.target.value)}
                    className="w-full px-4 py-3 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-colors"
                  />
                </div>

                <div className="flex gap-3 justify-end pt-4 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setIsCreatingPost(false)}
                    className="px-4 py-2 text-slate-600 hover:text-slate-800 hover:bg-slate-100 font-semibold rounded-xl text-xs transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={postSubmitting}
                    className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 text-white font-bold rounded-xl text-xs shadow-md shadow-indigo-100 transition-colors flex items-center gap-1.5"
                    id="submit-new-post-btn"
                  >
                    {postSubmitting ? (
                      <span className="inline-block animate-spin border-2 border-white border-t-transparent rounded-full w-4 h-4"></span>
                    ) : (
                      'Publish Topic'
                    )}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
