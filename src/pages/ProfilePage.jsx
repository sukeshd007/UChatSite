// src/pages/ProfilePage.jsx
import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Settings, Grid, Play, UserPlus, UserCheck, MessageCircle, Phone, MoreHorizontal, Link as LinkIcon, MapPin } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { getUserByUsername, getUserPosts, getReels, followUser, unfollowUser, isFollowing, getOrCreateChat } from '../firebase/firestoreService';
import Avatar from '../components/common/Avatar';
import PostCard from '../components/posts/PostCard';
import toast from 'react-hot-toast';

const TABS = ['posts', 'reels'];

export default function ProfilePage() {
  const { username } = useParams();
  const { userProfile, uid } = useAuth();
  const navigate = useNavigate();
  const [profile, setProfile] = useState(null);
  const [posts, setPosts] = useState([]);
  const [reels, setReels] = useState([]);
  const [tab, setTab] = useState('posts');
  const [loading, setLoading] = useState(true);
  const [following, setFollowing] = useState(false);
  const [followLoading, setFollowLoading] = useState(false);

  const targetUsername = username || userProfile?.username;
  const isOwnProfile = userProfile?.username === targetUsername;

  useEffect(() => {
    if (!targetUsername) return;
    loadProfile();
  }, [targetUsername]);

  const loadProfile = async () => {
    setLoading(true);
    try {
      const p = await getUserByUsername(targetUsername);
      if (!p) { navigate('/'); return; }
      setProfile(p);
      
      const [postsResult, reelsResult] = await Promise.all([
        getUserPosts(p.id, null, 12),
        Promise.resolve({ reels: [] }) // load reels separately
      ]);
      setPosts(postsResult.posts);

      if (uid && !isOwnProfile) {
        const f = await isFollowing(uid, p.id);
        setFollowing(f);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleFollow = async () => {
    if (!uid || followLoading) return;
    setFollowLoading(true);
    try {
      if (following) { await unfollowUser(uid, profile.id); setFollowing(false); }
      else { await followUser(uid, profile.id); setFollowing(true); }
    } catch { toast.error('Action failed'); }
    finally { setFollowLoading(false); }
  };

  const handleMessage = async () => {
    const chatId = await getOrCreateChat(uid, profile.id);
    navigate(`/messages/${chatId}`);
  };

  if (loading || !profile) return <ProfileSkeleton />;

  return (
    <div style={{ maxWidth: 935, margin: '0 auto', padding: '0 0 80px' }}>
      {/* Cover */}
      <div style={{
        height: 180, background: profile.coverPhoto
          ? `url(${profile.coverPhoto}) center/cover`
          : 'linear-gradient(135deg, #7C3AED 0%, #2563EB 100%)',
        position: 'relative'
      }}>
        {isOwnProfile && (
          <Link
            to="/edit-profile"
            style={{
              position: 'absolute', top: 12, right: 12,
              width: 36, height: 36, borderRadius: 10,
              background: 'rgba(0,0,0,0.4)', backdropFilter: 'blur(8px)',
              display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'white'
            }}
          >
            <Settings size={18} />
          </Link>
        )}
      </div>

      {/* Profile info */}
      <div style={{ padding: '0 20px 16px', borderBottom: '1px solid var(--border-subtle)' }}>
        {/* Avatar row */}
        <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: -40, marginBottom: 16 }}>
          <div style={{ border: '4px solid var(--bg-primary)', borderRadius: '50%', background: 'var(--bg-primary)' }}>
            <Avatar src={profile.profilePhoto} name={profile.displayName} size={96} verified={profile.verified} />
          </div>
          {/* Action buttons */}
          <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end', marginBottom: 4 }}>
            {isOwnProfile ? (
              <Link
                to="/edit-profile"
                style={{
                  padding: '8px 20px', borderRadius: 10,
                  border: '1px solid var(--border-default)',
                  fontSize: 14, fontWeight: 600, color: 'var(--text-primary)',
                  background: 'transparent', display: 'flex', alignItems: 'center', gap: 6
                }}
              >
                Edit profile
              </Link>
            ) : (
              <>
                <button
                  onClick={handleFollow}
                  disabled={followLoading}
                  style={{
                    padding: '8px 20px', borderRadius: 10, fontSize: 14, fontWeight: 700,
                    background: following ? 'transparent' : 'var(--brand-gradient)',
                    border: following ? '1px solid var(--border-default)' : 'none',
                    color: following ? 'var(--text-primary)' : 'white',
                    opacity: followLoading ? 0.7 : 1,
                    display: 'flex', alignItems: 'center', gap: 6
                  }}
                >
                  {following ? <><UserCheck size={16} /> Following</> : <><UserPlus size={16} /> Follow</>}
                </button>
                <button
                  onClick={handleMessage}
                  style={{
                    padding: '8px 12px', borderRadius: 10, fontSize: 14, fontWeight: 600,
                    border: '1px solid var(--border-default)',
                    color: 'var(--text-primary)', background: 'transparent',
                    display: 'flex', alignItems: 'center', gap: 6
                  }}
                >
                  <MessageCircle size={16} /> Message
                </button>
              </>
            )}
          </div>
        </div>

        {/* Name + bio */}
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 2 }}>
            <h1 style={{ fontSize: 20, fontWeight: 800 }}>{profile.displayName}</h1>
            {profile.verified && (
              <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 18, height: 18, borderRadius: '50%', background: 'var(--verified-color)', fontSize: 10, color: 'white', fontWeight: 700 }}>✓</span>
            )}
            {profile.role === 'admin' && (
              <span style={{ fontSize: 10, padding: '2px 8px', borderRadius: 10, background: 'rgba(245, 158, 11, 0.15)', color: 'var(--warning-color)', fontWeight: 600 }}>ADMIN</span>
            )}
          </div>
          <p style={{ fontSize: 14, color: 'var(--text-secondary)', marginBottom: 10 }}>@{profile.username}</p>
          {profile.bio && <p style={{ fontSize: 14, lineHeight: 1.6, marginBottom: 8, whiteSpace: 'pre-wrap' }}>{profile.bio}</p>}
          {profile.website && (
            <a href={profile.website} target="_blank" rel="noopener noreferrer" style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 13, color: 'var(--brand-secondary)', fontWeight: 500 }}>
              <LinkIcon size={13} />
              {profile.website.replace(/^https?:\/\//, '')}
            </a>
          )}
        </div>

        {/* Stats */}
        <div style={{ display: 'flex', gap: 32, marginTop: 16 }}>
          {[
            { label: 'Posts', value: profile.postsCount || 0 },
            { label: 'Followers', value: profile.followersCount || 0 },
            { label: 'Following', value: profile.followingCount || 0 }
          ].map(stat => (
            <div key={stat.label} style={{ textAlign: 'center' }}>
              <div style={{ fontSize: 18, fontWeight: 800 }}>{stat.value.toLocaleString()}</div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{stat.label}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', borderBottom: '1px solid var(--border-subtle)' }}>
        {TABS.map(t => (
          <button
            key={t}
            onClick={() => setTab(t)}
            style={{
              flex: 1, padding: '12px 0',
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
              fontSize: 13, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em',
              color: tab === t ? 'var(--text-primary)' : 'var(--text-tertiary)',
              borderBottom: tab === t ? '2px solid var(--text-primary)' : '2px solid transparent',
              transition: 'all 0.2s', marginBottom: -1
            }}
          >
            {t === 'posts' ? <Grid size={16} /> : <Play size={16} />}
            {t}
          </button>
        ))}
      </div>

      {/* Content grid */}
      <div style={{ padding: '4px 0' }}>
        {tab === 'posts' && (
          posts.length === 0 ? (
            <EmptyState icon="📷" title="No posts yet" subtitle={isOwnProfile ? 'Share your first photo or video.' : 'No posts shared yet.'} />
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 3 }}>
              {posts.map(post => (
                <GridPost key={post.id} post={post} />
              ))}
            </div>
          )
        )}
        {tab === 'reels' && (
          <EmptyState icon="🎬" title="No reels yet" subtitle={isOwnProfile ? 'Share your first reel.' : 'No reels shared yet.'} />
        )}
      </div>
    </div>
  );
}

const GridPost = ({ post }) => {
  const [hovered, setHovered] = useState(false);
  const url = post.mediaUrls?.[0] || post.mediaUrl;

  return (
    <Link
      to={`/post/${post.id}`}
      style={{ position: 'relative', aspectRatio: '1/1', overflow: 'hidden', display: 'block', background: 'var(--surface-2)' }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      {url ? (
        post.mediaType === 'video' ? (
          <video src={url} style={{ width: '100%', height: '100%', objectFit: 'cover' }} muted />
        ) : (
          <img src={url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} loading="lazy" />
        )
      ) : (
        <div style={{ width: '100%', height: '100%', background: 'var(--surface-3)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 24 }}>📷</div>
      )}
      {hovered && (
        <div style={{
          position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.45)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 20
        }}>
          <span style={{ color: 'white', fontSize: 13, fontWeight: 700 }}>❤️ {post.likesCount || 0}</span>
          <span style={{ color: 'white', fontSize: 13, fontWeight: 700 }}>💬 {post.commentsCount || 0}</span>
        </div>
      )}
      {post.mediaUrls?.length > 1 && (
        <div style={{ position: 'absolute', top: 8, right: 8, background: 'rgba(0,0,0,0.5)', borderRadius: 4, padding: '2px 5px', fontSize: 11, color: 'white' }}>
          {post.mediaUrls.length}⊞
        </div>
      )}
    </Link>
  );
};

const EmptyState = ({ icon, title, subtitle }) => (
  <div style={{ textAlign: 'center', padding: '60px 24px', color: 'var(--text-secondary)' }}>
    <div style={{ fontSize: 48, marginBottom: 16 }}>{icon}</div>
    <h3 style={{ fontSize: 18, fontWeight: 600, marginBottom: 8, color: 'var(--text-primary)' }}>{title}</h3>
    <p style={{ fontSize: 14 }}>{subtitle}</p>
  </div>
);

const ProfileSkeleton = () => (
  <div style={{ maxWidth: 935, margin: '0 auto' }}>
    <div style={{ height: 180, background: 'linear-gradient(90deg, var(--surface-2) 25%, var(--surface-3) 50%, var(--surface-2) 75%)', backgroundSize: '200% 100%', animation: 'shimmer 1.5s infinite' }} />
    <div style={{ padding: '0 20px 20px' }}>
      <div style={{ marginTop: -40, marginBottom: 20, width: 96, height: 96, borderRadius: '50%', background: 'var(--surface-2)', animation: 'shimmer 1.5s infinite' }} />
      <div style={{ height: 18, width: 160, borderRadius: 4, background: 'var(--surface-2)', marginBottom: 8, animation: 'shimmer 1.5s infinite' }} />
      <div style={{ height: 13, width: 100, borderRadius: 4, background: 'var(--surface-2)', animation: 'shimmer 1.5s infinite' }} />
    </div>
    <style>{`@keyframes shimmer { from { background-position: -200% 0; } to { background-position: 200% 0; } }`}</style>
  </div>
);
