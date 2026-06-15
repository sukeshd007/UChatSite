// src/pages/ChatPage.jsx
// Messages + media are saved to IndexedDB on arrival → full offline access.
// Media (images, video) are fetched once, stored as blobs, served locally.

import { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowLeft, Phone, Video, Send, Image, Smile,
  Check, CheckCheck, Loader2, Download, WifiOff
} from 'lucide-react';
import { formatDistanceToNow, format, isToday, isYesterday } from 'date-fns';
import { useAuth } from '../contexts/AuthContext';
import {
  subscribeToMessages, sendMessage, markChatRead,
  getUserByUid, addReaction, deleteMessage
} from '../firebase/firestoreService';
import { uploadChatMedia } from '../firebase/storageService';
import {
  saveMessage, saveMessages, getMessages,
  saveUser, getCachedUser,
  saveMediaBlob, getOrFetchMedia,
  addToOutbox, getOutbox, removeFromOutbox
} from '../utils/localDB';
import Avatar from '../components/common/Avatar';
import CallModal from '../components/calls/CallModal';
import toast from 'react-hot-toast';
import EmojiPicker from 'emoji-picker-react';

// Convert Firestore-style msg to a plain object safe for IndexedDB
function normalizeMsg(msg) {
  return {
    ...msg,
    createdAt: msg.createdAt?.seconds
      ? { seconds: msg.createdAt.seconds, nanoseconds: msg.createdAt.nanoseconds || 0 }
      : { seconds: Math.floor(Date.now() / 1000), nanoseconds: 0 },
  };
}

// ── Media bubble with local-cache awareness ───────────────────────────────────
function CachedMedia({ url, type, style = {} }) {
  const [src, setSrc] = useState(url);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let revoked = null;
    setLoading(true);
    getOrFetchMedia(url).then(resolved => {
      if (resolved !== url) revoked = resolved; // blob: URL
      setSrc(resolved);
      setLoading(false);
    }).catch(() => { setSrc(url); setLoading(false); });
    return () => { if (revoked) URL.revokeObjectURL(revoked); };
  }, [url]);

  if (loading) return (
    <div style={{ ...style, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--surface-3)', borderRadius: 14 }}>
      <Loader2 size={20} className="animate-spin" style={{ color: 'var(--text-tertiary)' }} />
    </div>
  );

  if (type === 'video')
    return <video src={src} controls playsInline style={{ ...style, borderRadius: 14, display: 'block' }} />;
  return <img src={src} alt="" style={{ ...style, borderRadius: 14, objectFit: 'cover', display: 'block' }} />;
}

export default function ChatPage() {
  const { chatId }              = useParams();
  const { uid, userProfile }    = useAuth();
  const navigate                = useNavigate();
  const [messages, setMessages] = useState([]);
  const [text, setText]         = useState('');
  const [sending, setSending]   = useState(false);
  const [otherUser, setOtherUser] = useState(null);
  const [showEmoji, setShowEmoji] = useState(false);
  const [showCall, setShowCall]   = useState(null);
  const [replyTo, setReplyTo]     = useState(null);
  const [isOffline, setIsOffline] = useState(!navigator.onLine);
  const bottomRef = useRef();
  const inputRef  = useRef();
  const fileRef   = useRef();

  // Track online status
  useEffect(() => {
    const on  = () => setIsOffline(false);
    const off = () => setIsOffline(true);
    window.addEventListener('online',  on);
    window.addEventListener('offline', off);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); };
  }, []);

  // Load other user — local cache first, then Firestore
  useEffect(() => {
    if (!uid || !chatId) return;
    const parts = chatId.split('_');
    if (parts.length !== 2) return;
    const otherId = parts.find(p => p !== uid);
    if (!otherId) return;

    getCachedUser(otherId).then(cached => { if (cached) setOtherUser(cached); });
    getUserByUid(otherId).then(user => {
      if (user) { setOtherUser(user); saveUser(user); }
    }).catch(() => {});
  }, [chatId, uid]);

  // Load messages — IndexedDB first (instant), then subscribe to Firestore
  useEffect(() => {
    if (!uid || !chatId) return;

    getMessages(chatId).then(local => {
      if (local.length) setMessages(local);
    });

    markChatRead(chatId, uid).catch(() => {});

    const unsub = subscribeToMessages(chatId, async (msgs) => {
      // Normalize + persist to IndexedDB
      const normalized = msgs.map(normalizeMsg);
      setMessages(normalized);
      await saveMessages(normalized);
      setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 100);
    });

    return unsub;
  }, [chatId, uid]);

  // Drain outbox when we come back online
  useEffect(() => {
    if (isOffline) return;
    (async () => {
      const queued = await getOutbox();
      for (const item of queued) {
        if (item.chatId !== chatId) continue;
        try {
          await sendMessage(chatId, uid, { text: item.text, type: 'text', replyTo: item.replyTo || null });
          await removeFromOutbox(item.tempId);
        } catch {}
      }
    })();
  }, [isOffline, chatId, uid]);

  const handleSend = async (e) => {
    e?.preventDefault();
    const msgText = text.trim();
    if (!msgText || !uid || sending) return;
    setText('');
    setSending(true);

    if (isOffline) {
      // Save to outbox for later delivery
      const tempMsg = {
        id: `temp_${Date.now()}`, tempId: `temp_${Date.now()}`,
        chatId, senderId: uid, text: msgText, type: 'text',
        createdAt: { seconds: Math.floor(Date.now() / 1000), nanoseconds: 0 },
        pending: true, replyTo: replyTo ? { id: replyTo.id, text: replyTo.text, senderId: replyTo.senderId } : null,
      };
      await addToOutbox(tempMsg);
      await saveMessage(tempMsg);
      setMessages(prev => [...prev, tempMsg]);
      setReplyTo(null);
      setSending(false);
      toast('Saved — will send when online', { icon: '📤' });
      return;
    }

    try {
      await sendMessage(chatId, uid, {
        text: msgText, type: 'text',
        replyTo: replyTo ? { id: replyTo.id, text: replyTo.text, senderId: replyTo.senderId } : null,
      });
      setReplyTo(null);
    } catch {
      toast.error('Failed to send message');
      setText(msgText);
    } finally {
      setSending(false);
      inputRef.current?.focus();
    }
  };

  const handleMediaSend = async (e) => {
    const file = e.target.files?.[0];
    if (!file || !uid) return;
    setSending(true);
    try {
      const result = await uploadChatMedia(file, uid);  // caches blob in IndexedDB automatically
      await sendMessage(chatId, uid, {
        text: null,
        type: file.type.startsWith('video/') ? 'video' : 'image',
        mediaUrl: result.url,
      });
    } catch (err) {
      toast.error(err.message || 'Failed to send media');
    } finally {
      setSending(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handleReaction = async (messageId, emoji) => {
    try { await addReaction(messageId, uid, emoji); }
    catch { toast.error('Reaction failed'); }
  };

  const handleDelete = async (msgId) => {
    try { await deleteMessage(msgId); }
    catch { toast.error('Delete failed'); }
  };

  const grouped = groupByDate(messages);
  const displayName = otherUser?.displayName || 'Chat';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100dvh', background: 'var(--bg-primary)' }}>

      {/* Offline banner */}
      {isOffline && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '6px 14px', background: 'var(--surface-3)', borderBottom: '1px solid var(--border-subtle)', fontSize: 12, color: 'var(--text-secondary)' }}>
          <WifiOff size={13} /> Offline — messages will be sent when reconnected
        </div>
      )}

      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', background: 'var(--nav-bg)', backdropFilter: 'blur(20px)', borderBottom: '1px solid var(--border-subtle)', flexShrink: 0, zIndex: 10 }}>
        <button onClick={() => navigate('/messages')} style={{ color: 'var(--text-primary)', display: 'flex', alignItems: 'center' }}>
          <ArrowLeft size={22} />
        </button>
        <Link to={`/profile/${otherUser?.username}`} style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1, textDecoration: 'none', color: 'inherit' }}>
          <Avatar src={otherUser?.profilePhoto} name={otherUser?.displayName} size={38} online={otherUser?.onlineStatus} verified={otherUser?.verified} />
          <div>
            <p style={{ fontSize: 15, fontWeight: 700 }}>{displayName}</p>
            <p style={{ fontSize: 12, color: otherUser?.onlineStatus ? 'var(--online-color)' : 'var(--text-tertiary)' }}>
              {otherUser?.onlineStatus ? 'Active now' : otherUser?.lastSeen?.seconds ? `Active ${formatDistanceToNow(new Date(otherUser.lastSeen.seconds * 1000), { addSuffix: true })}` : 'Offline'}
            </p>
          </div>
        </Link>
        <div style={{ display: 'flex', gap: 4 }}>
          <button onClick={() => setShowCall('voice')} style={{ width: 36, height: 36, borderRadius: 'var(--radius-md)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-secondary)' }}><Phone size={20} /></button>
          <button onClick={() => setShowCall('video')} style={{ width: 36, height: 36, borderRadius: 'var(--radius-md)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-secondary)' }}><Video size={20} /></button>
        </div>
      </div>

      {/* Messages */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '8px 12px', display: 'flex', flexDirection: 'column', gap: 2 }}>
        {Object.entries(grouped).map(([date, msgs]) => (
          <div key={date}>
            <div style={{ textAlign: 'center', padding: '16px 0 8px' }}>
              <span style={{ fontSize: 11, color: 'var(--text-tertiary)', background: 'var(--surface-2)', padding: '3px 10px', borderRadius: 'var(--radius-full)', fontWeight: 500 }}>{date}</span>
            </div>
            {msgs.map((msg, i) => (
              <MessageBubble
                key={msg.id}
                msg={msg}
                isMine={msg.senderId === uid}
                senderUser={msg.senderId === uid ? userProfile : otherUser}
                showAvatar={i === msgs.length - 1 || msgs[i + 1]?.senderId !== msg.senderId}
                onReact={(emoji) => handleReaction(msg.id, emoji)}
                onReply={() => setReplyTo(msg)}
                onDelete={() => handleDelete(msg.id)}
                canDelete={msg.senderId === uid}
              />
            ))}
          </div>
        ))}
        <div ref={bottomRef} />
      </div>

      {/* Reply bar */}
      <AnimatePresence>
        {replyTo && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}
            style={{ padding: '8px 12px', background: 'var(--surface-1)', borderTop: '1px solid var(--border-subtle)', display: 'flex', alignItems: 'center', gap: 8 }}>
            <div style={{ flex: 1, borderLeft: '3px solid var(--brand-primary)', paddingLeft: 8 }}>
              <span style={{ fontSize: 11, color: 'var(--brand-primary)', fontWeight: 600 }}>{replyTo.senderId === uid ? 'You' : otherUser?.displayName}</span>
              <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 1 }}>{replyTo.text?.slice(0, 80)}</p>
            </div>
            <button onClick={() => setReplyTo(null)} style={{ color: 'var(--text-tertiary)', fontSize: 18 }}>×</button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Input bar */}
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: 8, padding: '8px 12px', paddingBottom: 'calc(8px + env(safe-area-inset-bottom))', background: 'var(--nav-bg)', backdropFilter: 'blur(20px)', borderTop: '1px solid var(--border-subtle)', flexShrink: 0 }}>
        <button onClick={() => fileRef.current?.click()} style={{ width: 38, height: 38, borderRadius: 'var(--radius-md)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-secondary)', flexShrink: 0 }}>
          <Image size={20} />
        </button>
        <input ref={fileRef} type="file" accept="image/*,video/*" style={{ display: 'none' }} onChange={handleMediaSend} />

        <div style={{ flex: 1, position: 'relative' }}>
          <textarea
            ref={inputRef} value={text}
            onChange={e => setText(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(); } }}
            placeholder="Message…" rows={1}
            style={{ width: '100%', padding: '10px 42px 10px 14px', background: 'var(--input-bg)', border: '1px solid var(--input-border)', borderRadius: 20, color: 'var(--text-primary)', fontSize: 14, resize: 'none', maxHeight: 120, lineHeight: 1.5, scrollbarWidth: 'none' }}
            onInput={e => { e.target.style.height = 'auto'; e.target.style.height = Math.min(e.target.scrollHeight, 120) + 'px'; }}
          />
          <button onClick={() => setShowEmoji(s => !s)} style={{ position: 'absolute', right: 10, bottom: 8, color: 'var(--text-tertiary)', display: 'flex', alignItems: 'center' }}>
            <Smile size={20} />
          </button>
        </div>

        <button onClick={handleSend} disabled={!text.trim() || sending}
          style={{ width: 38, height: 38, borderRadius: '50%', flexShrink: 0, background: text.trim() ? 'var(--brand-gradient)' : 'var(--surface-3)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: text.trim() ? 'white' : 'var(--text-disabled)', transition: 'all 0.2s' }}>
          {sending ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
        </button>
      </div>

      {/* Emoji picker */}
      <AnimatePresence>
        {showEmoji && (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 20 }}
            style={{ position: 'fixed', bottom: 80, right: 12, zIndex: 100 }}>
            <EmojiPicker onEmojiClick={({ emoji }) => { setText(t => t + emoji); setShowEmoji(false); }} theme="dark" height={350} width={300} />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Call modal */}
      <AnimatePresence>
        {showCall && otherUser && (
          <CallModal callType={showCall} remoteUser={otherUser} chatId={chatId} onClose={() => setShowCall(null)} />
        )}
      </AnimatePresence>
    </div>
  );
}

// ── Message bubble ────────────────────────────────────────────────────────────
function MessageBubble({ msg, isMine, senderUser, showAvatar, onReact, onReply, onDelete, canDelete }) {
  const [showActions, setShowActions] = useState(false);
  const ts = msg.createdAt?.seconds ? format(new Date(msg.createdAt.seconds * 1000), 'h:mm a') : '';
  const reactions = Object.entries(msg.reactions || {});

  if (msg.deleted) return (
    <div style={{ display: 'flex', justifyContent: isMine ? 'flex-end' : 'flex-start', padding: '2px 0' }}>
      <span style={{ fontSize: 13, color: 'var(--text-tertiary)', fontStyle: 'italic', padding: '6px 12px', border: '1px solid var(--border-subtle)', borderRadius: 12 }}>Message deleted</span>
    </div>
  );

  return (
    <div
      style={{ display: 'flex', alignItems: 'flex-end', gap: 8, justifyContent: isMine ? 'flex-end' : 'flex-start', padding: '1px 0', flexDirection: isMine ? 'row-reverse' : 'row' }}
      onMouseEnter={() => setShowActions(true)}
      onMouseLeave={() => setShowActions(false)}
      onTouchStart={() => setShowActions(s => !s)}
    >
      {!isMine && (
        <div style={{ width: 28, flexShrink: 0, alignSelf: 'flex-end', marginBottom: 2 }}>
          {showAvatar && <Avatar src={senderUser?.profilePhoto} name={senderUser?.displayName} size={28} />}
        </div>
      )}

      <div style={{ maxWidth: '72%', minWidth: 0 }}>
        {msg.replyTo && (
          <div style={{ padding: '4px 10px', marginBottom: 4, background: isMine ? 'rgba(124,58,237,0.15)' : 'var(--surface-2)', borderRadius: '10px 10px 0 0', borderLeft: '3px solid var(--brand-primary)', fontSize: 12, color: 'var(--text-secondary)' }}>
            {msg.replyTo.text?.slice(0, 60)}
          </div>
        )}

        <div style={{ padding: msg.type === 'text' ? '9px 13px' : '4px', background: isMine ? 'var(--brand-gradient)' : 'var(--surface-2)', borderRadius: isMine ? '18px 18px 4px 18px' : '18px 18px 18px 4px', color: isMine ? 'white' : 'var(--text-primary)', wordBreak: 'break-word', lineHeight: 1.5 }}>
          {msg.type === 'text' && <span style={{ fontSize: 14 }}>{msg.text}</span>}
          {msg.pending && <span style={{ fontSize: 10, opacity: 0.6, marginLeft: 6 }}>⏳</span>}
          {(msg.type === 'image' || msg.type === 'video') && (
            <CachedMedia url={msg.mediaUrl} type={msg.type} style={{ maxWidth: '100%', maxHeight: 300 }} />
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 3, justifyContent: isMine ? 'flex-end' : 'flex-start', paddingLeft: isMine ? 0 : 4 }}>
          <span style={{ fontSize: 10, color: 'var(--text-disabled)' }}>{ts}</span>
          {isMine && !msg.pending && (
            msg.seenBy?.length > 1
              ? <CheckCheck size={12} style={{ color: 'var(--brand-secondary)' }} />
              : <Check size={12} style={{ color: 'var(--text-tertiary)' }} />
          )}
        </div>

        {reactions.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 4 }}>
            {Object.entries(reactions.reduce((acc, [, e]) => { acc[e] = (acc[e] || 0) + 1; return acc; }, {})).map(([e, c]) => (
              <span key={e} style={{ fontSize: 11, padding: '2px 6px', borderRadius: 10, background: 'var(--surface-3)', border: '1px solid var(--border-subtle)' }}>
                {e} {c > 1 && c}
              </span>
            ))}
          </div>
        )}
      </div>

      <AnimatePresence>
        {showActions && (
          <motion.div initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.8 }}
            style={{ display: 'flex', flexDirection: 'column', gap: 4, alignSelf: 'center' }}>
            {['❤️','😂','👍','😮'].map(e => (
              <button key={e} onClick={() => onReact(e)} style={{ fontSize: 14, lineHeight: 1, padding: 2 }}>{e}</button>
            ))}
            <button onClick={onReply} style={{ fontSize: 10, color: 'var(--text-tertiary)', padding: 2, fontWeight: 500 }}>Reply</button>
            {canDelete && <button onClick={onDelete} style={{ fontSize: 10, color: 'var(--error-color)', padding: 2, fontWeight: 500 }}>Delete</button>}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function groupByDate(messages) {
  return messages.reduce((groups, msg) => {
    const secs = msg.createdAt?.seconds;
    if (!secs) { (groups['Today'] = groups['Today'] || []).push(msg); return groups; }
    const d = new Date(secs * 1000);
    const label = isToday(d) ? 'Today' : isYesterday(d) ? 'Yesterday' : format(d, 'MMMM d, yyyy');
    (groups[label] = groups[label] || []).push(msg);
    return groups;
  }, {});
}
