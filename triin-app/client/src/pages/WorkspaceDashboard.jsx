import React, { useState, useEffect, useRef } from 'react';
import {
  Hash, Lock, Send, Users, Settings, LogOut, Shield, Plus, Pencil, Trash2, Check, X, Phone, Video, Menu, Mic, Smile, UserPlus, UserCheck, PlusCircle,
} from 'lucide-react';
import CallModal from '../components/CallModal';
import { MODES } from '../config/modes';
import ModeWidget from '../components/ModeWidget';
import { api, createSocket } from '../api/client';
import StatusBar from '../components/StatusBar';



export default function WorkspaceDashboard({ user, token, mode, onChangeMode, onLogout }) {
  const [wsList, setWsList] = useState([]);
  const [activeWs, setActiveWs] = useState(null);
  const [channels, setChannels] = useState([]);
  const [activeChannel, setActiveChannel] = useState(null);
  const [messagesMap, setMessagesMap] = useState({});
  const [draft, setDraft] = useState('');
  const [activeTab, setActiveTab] = useState('chat'); // 'chat' | 'members' | 'settings'
  const [loading, setLoading] = useState(false);
  const [members, setMembers] = useState([]);
  const [typingUser, setTypingUser] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const [editDraft, setEditDraft] = useState('');
  const [callState, setCallState] = useState(null); // { mode: 'audio'|'video', incomingCall: obj|null }

  const [hoveredMsgId, setHoveredMsgId] = useState(null);
  const [pickerMsgId, setPickerMsgId] = useState(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [vibeTab, setVibeTab] = useState('chats'); // 'chats' | 'requests' | 'followers'
const [isRecording, setIsRecording] = useState(false);
const [recordSeconds, setRecordSeconds] = useState(0);
const mediaRecorderRef = useRef(null);
const audioChunksRef = useRef([]);
const recordTimerRef = useRef(null);
const videoInputRef = useRef(null);
const storyInputRef = useRef(null);
  const [social, setSocial] = useState({
  counts: { friends: 0, followers: 0, following: 0, requests: 0 },
  friends: [],
  followers: [],
  requests: [],
});


const loadSocial = async () => {
  try {
    const { data } = await api.get('/users/social');
    setSocial(data);
  } catch (err) {
    console.error('Failed to load social data:', err);
  }
};
const [showInputEmoji, setShowInputEmoji] = useState(false);

useEffect(() => {
  if (mode === 'vibein') loadSocial();
}, [mode]);

const handleSendFriendRequest = async (targetUserId) => {
  try {
    await api.post('/users/friend-request', { targetUserId });
    alert('Friend request sent!');
    loadSocial();
  } catch (err) {
    alert(err.response?.data?.message || 'Could not send request');
  }
};

const handleRespondRequest = async (requestId, action) => {
  try {
    await api.post('/users/friend-request/respond', { requestId, action });
    loadSocial();
  } catch (err) {
    alert(err.response?.data?.message || 'Action failed');
  }
};

const handleToggleRecord = async () => {
  if (isRecording) {
    mediaRecorderRef.current?.stop();
    setIsRecording(false);
    clearInterval(recordTimerRef.current);
    return;
  }

  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const recorder = new MediaRecorder(stream);
    audioChunksRef.current = [];
    setRecordSeconds(0);

    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) audioChunksRef.current.push(e.data);
    };

    recorder.onstop = async () => {
      stream.getTracks().forEach((t) => t.stop());
      const blob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
      const formData = new FormData();
      formData.append('media', blob, 'voice-note.webm');

      try {
        const { data } = await api.post('/users/upload', formData, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
        // Emit via Socket.IO
        socketRef.current?.emit('send_dm', {
          conversationId: activeConvo.id,
          content: '🎤 Voice message',
          messageType: 'audio',
          mediaUrl: data.url,
        });
      } catch (err) {
        alert('Audio upload failed');
      }
    };

    mediaRecorderRef.current = recorder;
    recorder.start();
    setIsRecording(true);
    recordTimerRef.current = setInterval(() => setRecordSeconds((s) => s + 1), 1000);
  } catch (err) {
    alert('Microphone permission denied');
  }
};

const handleVideoSelect = async (e) => {
  const file = e.target.files?.[0];
  if (!file || !activeConvo?.id) return;

  const formData = new FormData();
  formData.append('media', file);

  try {
    const { data } = await api.post('/users/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    socketRef.current?.emit('send_dm', {
      conversationId: activeConvo.id,
      content: '🎥 Video message',
      messageType: 'video',
      mediaUrl: data.url,
    });
  } catch (err) {
    alert('Video upload failed');
  } finally {
    e.target.value = '';
  }
};


  const QUICK_EMOJIS = ['👍', '❤️', '😂', '😮', '😢', '🙏'];
  const MORE_EMOJIS = ['🔥', '🎉', '😍', '👏', '💯', '🤩', '🥳', '😎', '🤔', '😭', '🤯', '✨'];

  const socketRef = useRef(null);
  const typingTimeoutRef = useRef(null);
  const activeChannelIdRef = useRef(null);
  const messagesEndRef = useRef(null);

  const [friendQuery, setFriendQuery] = useState('');
  const [friendResults, setFriendResults] = useState([]);
  const [searchingFriends, setSearchingFriends] = useState(false);

  const [conversations, setConversations] = useState([]);
  const [activeConvo, setActiveConvo] = useState(null);
  const activeConvoIdRef = useRef(null);

  useEffect(() => {
    activeConvoIdRef.current = activeConvo?.id || null;
  }, [activeConvo?.id]);

  // Load VibeIn 1-to-1 conversations
  useEffect(() => {
    if (mode !== 'vibein') return;
    api.get('/users/conversations')
      .then(({ data }) => {
        setConversations(data || []);
        if (data?.length > 0 && !activeConvo) setActiveConvo(data[0]);
      })
      .catch((err) => console.error('Failed to load conversations:', err));
  }, [mode]);

  // Load VibeIn DM messages
  useEffect(() => {
    if (mode !== 'vibein' || !activeConvo?.id) return;
    api.get(`/users/conversations/${activeConvo.id}/messages`)
      .then(({ data }) => {
        setMessagesMap((prev) => ({
          ...prev,
          [activeConvo.id]: data,
        }));
      })
      .catch((err) => console.error('Failed to load DM messages:', err));
  }, [mode, activeConvo?.id]);

  // Search friends by @username (VibeIn only)
  useEffect(() => {
    if (mode !== 'vibein') return;
    const q = friendQuery.trim();
    if (!q) {
      setFriendResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        setSearchingFriends(true);
        const res = await api.get(`/users/search?q=${encodeURIComponent(q)}`);
        setFriendResults(res.data || []);
      } catch (err) {
        console.error('Friend search failed:', err);
      } finally {
        setSearchingFriends(false);
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [friendQuery, mode]);

  // Open or create a 1-to-1 DM when clicking a friend
  const handleStartDM = async (targetUserId) => {
    try {
      const { data: convo } = await api.post('/users/dm', { targetUserId });
      setConversations((prev) =>
        prev.some((c) => c.id === convo.id) ? prev : [convo, ...prev]
      );
      setActiveConvo(convo);
      setActiveTab('chat');
      setFriendQuery('');
      setFriendResults([]);
      setSidebarOpen(false);
    } catch (err) {
      console.error('Failed to open DM:', err);
      alert(err.response?.data?.message || 'Failed to open DM');
    }
  };

      const [stories, setStories] = useState([]);
      const [activeStory, setActiveStory] = useState(null);

  const fetchStories = async () => {
    try {
      const { data } = await api.get('/users/stories');
      setStories(data.stories || []);
    } catch (err) {
      console.error('Failed to load stories:', err);
    }
  };

  const handleMarkStoryViewed = async (storyId) => {
    try {
      await api.post(`/users/stories/${storyId}/view`);
      setStories((prev) =>
        prev.map((s) => (s.id === storyId ? { ...s, seen: true } : s))
      );
    } catch (err) {
      console.error('View update failed:', err);
    }
  };

  const handleReactStory = async (storyId, emoji) => {
    try {
      const { data } = await api.post(`/users/stories/${storyId}/react`, { emoji });
      setStories((prev) =>
        prev.map((s) => (s.id === storyId ? { ...s, reactions: data.reactions } : s))
      );
    } catch (err) {
      console.error('Reaction failed:', err);
    }
  };



  const handleStoryFileSelect = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const formData = new FormData();
    formData.append('media', file);

    try {
      const { data: uploadData } = await api.post('/users/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      const mediaType = file.type.startsWith('video') ? 'video' : 'image';
      const { data } = await api.post('/users/stories', {
        type: mediaType,
        mediaUrl: uploadData.url,
        text: '',
      });

      setStories((prev) => [data.story, ...prev]);
    } catch (err) {
      console.error('Story upload failed:', err);
      alert(err.response?.data?.message || 'Could not post story');
    } finally {
      e.target.value = '';
    }
  };


useEffect(() => {
  if (mode === 'vibein' && activeTab === 'stories') {
    fetchStories();
  }
}, [mode, activeTab]);

  useEffect(() => {
    activeChannelIdRef.current = activeChannel?.id || null;
  }, [activeChannel?.id]);

  const activeMode = MODES[mode];

  // 1. Load workspaces for StudyIn / WorkIn only
  useEffect(() => {
    if (mode === 'vibein') {
      setWsList([]);
      setActiveWs(null);
      setChannels([]);
      setActiveChannel(null);
      setActiveTab('chat');
      return;
    }




    let cancelled = false;
    const loadWorkspaces = async () => {
      setLoading(true);
      try {
        const { data } = await api.get(`/workspaces?mode=${mode}`);
        if (cancelled) return;
        setWsList(data);
        if (data.length > 0) {
          setActiveWs(data[0]);
        } else {
          setActiveWs(null);
          setChannels([]);
          setActiveChannel(null);
        }
        setActiveTab('chat');
      } catch (err) {
        console.error('Failed to load workspaces:', err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    loadWorkspaces();
    return () => { cancelled = true; };
  }, [mode]);

  // Join/leave VibeIn DM room
  useEffect(() => {
    if (mode !== 'vibein' || !socketRef.current || !activeConvo?.id) return;
    socketRef.current.emit('join_dm', activeConvo.id);
    return () => {
      socketRef.current?.emit('leave_dm', activeConvo.id);
    };
  }, [mode, activeConvo?.id]);

  // 2. Load channels when active workspace changes
  useEffect(() => {
    if (!activeWs?.id) return;
    let cancelled = false;
    const loadChannels = async () => {
      try {
        const { data } = await api.get(`/workspaces/${activeWs.id}/channels`);
        if (cancelled) return;
        setChannels(data);
        setActiveChannel(data[0] || null);
      } catch (err) {
        console.error('Failed to load channels:', err);
      }
    };
    loadChannels();
    return () => { cancelled = true; };
  }, [activeWs?.id]);

  // 3. Load saved messages from MongoDB when active channel changes
  useEffect(() => {
    if (!activeWs?.id || !activeChannel?.id) return;
    let cancelled = false;
    const loadMessages = async () => {
      try {
        const { data } = await api.get(
          `/workspaces/${activeWs.id}/channels/${activeChannel.id}/messages`
        );
        if (cancelled) return;
        setMessagesMap((prev) => ({
          ...prev,
          [activeChannel.id]: data,
        }));
      } catch (err) {
        console.error('Failed to load messages:', err);
      }
    };
    loadMessages();
    return () => { cancelled = true; };
  }, [activeWs?.id, activeChannel?.id]);

  // 4. Connect Socket.IO once when logged in
  useEffect(() => {
    if (!token) return;
    const socket = createSocket(token);
    socketRef.current = socket;

    socket.on('new_message', (msg) => {
      setMessagesMap((prev) => ({
        ...prev,
        [msg.channelId]: [...(prev[msg.channelId] || []), msg],
      }));
    });

    socket.on('new_dm_message', (msg) => {
      setMessagesMap((prev) => ({
        ...prev,
        [msg.conversationId]: [...(prev[msg.conversationId] || []), msg],
      }));
    });

    socket.on('message_edited', ({ id, channelId, text, edited }) => {
      setMessagesMap((prev) => ({
        ...prev,
        [channelId]: (prev[channelId] || []).map((m) =>
          m.id === id ? { ...m, text, edited } : m
        ),
      }));
    });

    socket.on('message_deleted', ({ id, channelId }) => {
      setMessagesMap((prev) => ({
        ...prev,
        [channelId]: (prev[channelId] || []).filter((m) => m.id !== id),
      }));
    });

    socket.on('message_reacted', ({ id, channelId, reactions }) => {
      setMessagesMap((prev) => ({
        ...prev,
        [channelId]: (prev[channelId] || []).map((m) =>
          m.id === id ? { ...m, reactions } : m
        ),
      }));
    });

    socket.on('user_typing', ({ name, channelId }) => {
      if (channelId === activeChannelIdRef.current) setTypingUser(name);
    });

    socket.on('user_stop_typing', () => {
      setTypingUser(null);
    });

    socket.on('call:offer', (payload) => {
      setCallState({ mode: payload.mode, incomingCall: payload });
    });

    return () => {
      socket.disconnect();
    };
  }, [token]);

  // 5. Join/leave the active channel Socket.IO room
  useEffect(() => {
    if (!socketRef.current || !activeChannel?.id) return;
    socketRef.current.emit('join_channel', activeChannel.id);
    setTypingUser(null);
    return () => {
      socketRef.current?.emit('leave_channel', activeChannel.id);
    };
  }, [activeChannel?.id]);

  // 6. Load real members from MongoDB when active workspace changes
  useEffect(() => {
    if (!activeWs?.id) {
      setMembers([]);
      return;
    }
    api.get(`/workspaces/${activeWs.id}/members`)
      .then(({ data }) => setMembers(data))
      .catch((err) => console.error('Failed to load members:', err));
  }, [activeWs?.id]);

  // Create a new workspace in MongoDB
  const handleCreateWorkspace = async () => {
    const name = window.prompt(`New ${activeMode.brand} workspace name:`);
    if (!name?.trim()) return;
    try {
      const { data } = await api.post('/workspaces', { name: name.trim(), mode });
      setWsList((prev) => [...prev, data.workspace]);
      setActiveWs(data.workspace);
      setChannels([data.defaultChannel]);
      setActiveChannel(data.defaultChannel);
      setActiveTab('chat');
      setSidebarOpen(false);
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to create workspace');
    }
  };

  // Join an existing workspace with an invite code
  const handleJoinWorkspace = async () => {
    const inviteCode = window.prompt('Enter workspace invite code (e.g., WORK-A1B2C3):');
    if (!inviteCode?.trim()) return;
    try {
      const { data } = await api.post('/workspaces/join', { inviteCode: inviteCode.trim() });
      setWsList((prev) => (prev.some((w) => w.id === data.id) ? prev : [...prev, data]));
      setActiveWs(data);
      setActiveTab('chat');
      setSidebarOpen(false);
    } catch (err) {
      alert(err.response?.data?.message || 'Invalid invite code');
    }
  };

  // Create a new channel in the active workspace
  const handleCreateChannel = async () => {
    if (!activeWs) return;
    const name = window.prompt('New channel name (e.g., backend-api):');
    if (!name?.trim()) return;
    try {
      const { data } = await api.post(`/workspaces/${activeWs.id}/channels`, {
        name: name.trim(),
        desc: `Channel #${name.trim()}`,
      });
      setChannels((prev) => [...prev, data]);
      setActiveChannel(data);
      setActiveTab('chat');
      setSidebarOpen(false);
    } catch (err) {
      alert(err.response?.data?.message || 'Only Owners/Admins can create channels');
    }
  };

  // Send a live message via Socket.IO
  const handleSend = (e) => {
    e.preventDefault();
    if (!draft.trim() || !socketRef.current) return;

    if (mode === 'vibein' && activeConvo?.id) {
      socketRef.current.emit(
        'send_dm',
        { conversationId: activeConvo.id, content: draft.trim() },
        (ack) => {
          if (!ack?.ok) console.error('DM send failed:', ack?.error);
        }
      );
      setDraft('');
      return;
    }

    if (!activeWs || !activeChannel) return;
    socketRef.current.emit('typing_stop', { channelId: activeChannel.id });
    socketRef.current.emit(
      'send_message',
      {
        workspaceId: activeWs.id,
        channelId: activeChannel.id,
        content: draft.trim(),
      },
      (ack) => {
        if (!ack?.ok) console.error('Send failed:', ack?.error);
      }
    );
    setDraft('');
  };
const handleSaveEdit = (messageId) => {
  if (!editDraft.trim() || !socketRef.current) return;
  const targetRoomId = mode === 'vibein' ? activeConvo?.id : activeChannel?.id;
  if (!targetRoomId) return;

  socketRef.current.emit(
    'edit_message',
    {
      messageId,
      channelId: targetRoomId,
      content: editDraft.trim(),
    },
    (ack) => {
      if (ack?.ok) {
        setEditingId(null);
        setEditDraft('');
      } else {
        alert(ack?.error || 'Could not edit message');
      }
    }
  );
};

const handleDeleteMessage = (messageId) => {
  if (!window.confirm('Delete this message?')) return;
  const targetRoomId = mode === 'vibein' ? activeConvo?.id : activeChannel?.id;
  if (!targetRoomId) return;

  socketRef.current?.emit(
    'delete_message',
    {
      messageId,
      workspaceId: mode === 'vibein' ? null : activeWs?.id,
      channelId: targetRoomId,
    },
    (ack) => {
      if (!ack?.ok) alert(ack?.error || 'Could not delete message');
    }
  );
};


  const handleToggleReaction = (messageId, emoji) => {
    if (!socketRef.current || !activeChannel?.id) return;
    socketRef.current.emit('toggle_reaction', {
      messageId,
      channelId: activeChannel.id,
      emoji,
    });
  };

  const messages =
    mode === 'vibein'
      ? (activeConvo ? messagesMap[activeConvo.id] || [] : [])
      : (activeChannel ? messagesMap[activeChannel.id] || [] : []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, activeChannel, activeConvo]);

  return (
    <div style={{ display: 'flex', height: '100dvh', width: '100vw', background: 'var(--bg-app)', color: 'var(--text-main)' }}>
      {/* Mobile Backdrop */}
      <div
        className={`sidebar-backdrop ${sidebarOpen ? 'open' : ''}`}
        onClick={() => setSidebarOpen(false)}
      />

      {/* Mobile Drawer wrapping Workspace Rail + Sidebar */}
      <div className={`sidebar-drawer ${sidebarOpen ? 'open' : ''}`} style={{ display: 'flex', height: '100%' }}>
        {/* Workspace Rail */}
        <aside style={{
          width: 68, background: 'var(--bg-rail)', display: 'flex', flexDirection: 'column',
          alignItems: 'center', padding: '14px 0', gap: 10, borderRight: '1px solid var(--border)',
        }}>
          {mode !== 'vibein' && (
            <>
              {wsList.map((ws) => {
                const selected = ws.id === activeWs?.id;
                return (
                  <button
                    key={ws.id}
                    title={ws.name}
                    onClick={() => {
                      setActiveWs(ws);
                      setActiveTab('chat');
                      setSidebarOpen(false);
                    }}
                    style={{
                      width: 42, height: 42, borderRadius: selected ? 12 : 21, border: 'none',
                      background: selected ? 'var(--primary)' : 'rgba(255,255,255,0.12)',
                      color: '#fff', fontWeight: 700, cursor: 'pointer',
                    }}
                  >
                    {ws.short}
                  </button>
                );
              })}

              {/* Create Workspace Button */}
              <button
                title={`Create ${activeMode.brand} workspace`}
                onClick={handleCreateWorkspace}
                style={{
                  width: 42, height: 42, borderRadius: 21, border: '1px dashed rgba(255,255,255,0.35)',
                  background: 'transparent', color: '#fff', cursor: 'pointer',
                  display: 'grid', placeItems: 'center',
                }}
              >
                <Plus size={18} />
              </button>
            </>
          )}

          <div style={{ flex: 1 }} />
          <button title="Logout" onClick={onLogout} style={{
            width: 40, height: 40, borderRadius: 10, border: 'none',
            background: 'rgba(255,255,255,0.08)', color: '#fff', cursor: 'pointer',
            display: 'grid', placeItems: 'center',
          }}>
            <LogOut size={18} />
          </button>
        </aside>

        {/* Channel / VibeIn DM Sidebar */}
        <aside style={{
          width: 248, background: 'var(--bg-sidebar)', color: 'var(--text-sidebar)',
          display: 'flex', flexDirection: 'column', borderRight: '1px solid var(--border)',
        }}>
          <div style={{ padding: '16px', borderBottom: '1px solid rgba(255,255,255,0.1)' }}>
            <div style={{ fontWeight: 800, fontSize: 17 }}>{activeMode.brand}</div>
            <div style={{ fontSize: 12, opacity: 0.85, marginTop: 2 }}>
              {mode === 'vibein' ? 'Direct Messages' : (activeWs ? activeWs.name : 'No workspace yet')}
            </div>

            {activeWs && mode !== 'vibein' && (
              <div style={{
                display: 'inline-flex', alignItems: 'center', gap: 4, marginTop: 8,
                fontSize: 11, fontWeight: 600, padding: '2px 8px', borderRadius: 99,
                background: 'rgba(255,255,255,0.16)',
              }}>
                <Shield size={11} /> {activeWs.role}
              </div>
            )}
          </div>

                  <div style={{ flex: 1, padding: '12px 10px', overflowY: 'auto' }}>
            {/* Friends & Followers Stats Pill (VibeIn only) */}
            {mode === 'vibein' && (
              <div className="vibe-stats-pill">
                <span>{social.counts.friends} Friends</span>
                <span>•</span>
                <span>{social.counts.followers} Followers</span>
              </div>
            )}

            {/* @username Friend Search Bar (VibeIn only) */}
               {/* @username Friend Search Bar (VibeIn only) */}
            {mode === 'vibein' && (
              <div style={{ padding: '0 2px 12px', position: 'relative' }}>
                <input
                  type="text"
                  value={friendQuery}
                  onChange={(e) => setFriendQuery(e.target.value)}
                  placeholder="Search friends by @username..."
                  style={{
                    width: '100%',
                    padding: '8px 12px',
                    borderRadius: 10,
                    border: '1px solid rgba(168, 85, 247, 0.35)',
                    background: 'rgba(255, 255, 255, 0.06)',
                    color: '#fff',
                    fontSize: 13,
                    outline: 'none',
                    boxSizing: 'border-box',
                  }}
                />

                {friendQuery.trim() && (
                  <div
                    style={{
                      position: 'absolute',
                      top: 40,
                      left: 2,
                      right: 2,
                      background: '#1a1228',
                      border: '1px solid rgba(168, 85, 247, 0.45)',
                      borderRadius: 10,
                      padding: 6,
                      zIndex: 40,
                      maxHeight: 220,
                      overflowY: 'auto',
                      boxShadow: '0 8px 24px rgba(0,0,0,0.5)',
                    }}
                  >
                    {searchingFriends ? (
                      <div style={{ fontSize: 12, padding: 8, opacity: 0.7 }}>Searching...</div>
                    ) : friendResults.length === 0 ? (
                      <div style={{ fontSize: 12, padding: 8, opacity: 0.7 }}>No users found</div>
                    ) : (
                      friendResults.map((u) => (
                        <div
                          key={u.id}
                          style={{
                            width: '100%',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            padding: '6px 8px',
                            borderRadius: 8,
                            color: '#fff',
                          }}
                        >
                          <button
                            type="button"
                            onClick={() => handleStartDM(u.id)}
                            style={{
                              flex: 1,
                              display: 'flex',
                              flexDirection: 'column',
                              alignItems: 'flex-start',
                              border: 'none',
                              background: 'transparent',
                              color: '#fff',
                              cursor: 'pointer',
                              textAlign: 'left',
                              padding: 0,
                            }}
                          >
                            <strong style={{ fontSize: 13 }}>{u.name}</strong>
                            <span style={{ fontSize: 11, color: '#e879f9' }}>@{u.username}</span>
                          </button>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleSendFriendRequest(u.id);
                            }}
                            style={{
                              background: 'linear-gradient(135deg, #a855f7, #ec4899)',
                              border: 'none',
                              color: '#fff',
                              borderRadius: 8,
                              padding: '4px 10px',
                              fontSize: 11,
                              fontWeight: 700,
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              gap: 4,
                              flexShrink: 0,
                            }}
                          >
                            <UserPlus size={12} /> Add
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            )}

            {/* VibeIn Social Tabs */}
            {mode === 'vibein' && (
              <div className="vibe-tab-bar">
                <button
                  type="button"
                  className={`vibe-tab-btn ${vibeTab === 'chats' ? 'active' : ''}`}
                  onClick={() => setVibeTab('chats')}
                >
                  Chats
                </button>
                <button
                  type="button"
                  className={`vibe-tab-btn ${vibeTab === 'requests' ? 'active' : ''}`}
                  onClick={() => setVibeTab('requests')}
                >
                  Requests
                  {social.counts.requests > 0 && (
                    <span className="vibe-badge">{social.counts.requests}</span>
                  )}
                </button>
                <button
                  type="button"
                  className={`vibe-tab-btn ${vibeTab === 'followers' ? 'active' : ''}`}
                  onClick={() => setVibeTab('followers')}
                >
                  Followers ({social.counts.followers})
                </button>
                <button
  type="button"
                  className={`vibe-tab-btn ${vibeTab === 'stories' ? 'active' : ''}`}  onClick={() => {
    setVibeTab('stories');
    setActiveTab('stories');
    setSidebarOpen(false);
  }}
>
  Stories
</button>

              </div>
            )}
<div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0 8px 6px', fontSize: 11, fontWeight: 700, opacity: 0.7 }}>
  <span>
    {mode === 'vibein'
      ? vibeTab === 'chats'
        ? 'CHATS'
        : vibeTab === 'requests'
          ? 'FRIEND REQUESTS'
          : 'FOLLOWERS'
      : 'CHANNELS'}
  </span>
  {mode !== 'vibein' && activeWs && (
    <Plus size={14} style={{ cursor: 'pointer' }} onClick={handleCreateChannel} />
  )}
</div>

{mode === 'vibein' ? (
  vibeTab === 'chats' ? (
    conversations.length === 0 ? (
      <div style={{ fontSize: 12, opacity: 0.65, padding: '8px 10px' }}>
        No chats yet. Search a friend by @username above.
      </div>
    ) : (
      conversations.map((c) => {
        const active = activeTab === 'chat' && activeConvo?.id === c.id;
        return (
          <button
            key={c.id}
            onClick={() => { setActiveConvo(c); setActiveTab('chat'); setSidebarOpen(false); }}
            style={{
              width: '100%', display: 'flex', alignItems: 'center', gap: 8,
              padding: '8px 10px', borderRadius: 8, border: 'none', marginBottom: 2,
              background: active ? 'rgba(255,255,255,0.18)' : 'transparent',
              color: 'inherit', fontSize: 14, cursor: 'pointer', textAlign: 'left',
            }}
          >
            <span style={{ fontSize: 14 }}>💬</span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 600 }}>{c.friend?.name || 'Friend'}</div>
              {c.lastMessage && (
                <div style={{ fontSize: 11, opacity: 0.7, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {c.lastMessage}
                </div>
              )}
            </div>
          </button>
        );
      })
    )
  ) : vibeTab === 'requests' ? (
    social.requests.length === 0 ? (
      <div style={{ fontSize: 12, opacity: 0.65, padding: '8px 10px' }}>
        No pending requests.
      </div>
    ) : (
      social.requests.map((req) => (
        <div
          key={req.id || req._id}
          style={{
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            gap: 8, padding: '8px 10px', borderRadius: 10, marginBottom: 6,
            background: 'rgba(255,255,255,0.06)',
            border: '1px solid rgba(168, 85, 247, 0.25)',
          }}
        >
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 13, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {req.from?.name || req.name || 'User'}
            </div>
            {(req.from?.username || req.username) && (
              <div style={{ fontSize: 11, color: '#e879f9' }}>
                @{req.from?.username || req.username}
              </div>
            )}
          </div>
          <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
            <button
              type="button"
              onClick={() => handleRespondRequest(req.id || req._id, 'accept')}
              title="Accept"
              style={{
                background: '#22c55e', border: 'none', color: '#fff',
                borderRadius: 6, width: 26, height: 26, display: 'grid',
                placeItems: 'center', cursor: 'pointer',
              }}
            >
              <Check size={14} />
            </button>
            <button
              type="button"
              onClick={() => handleRespondRequest(req.id || req._id, 'reject')}
              title="Reject"
              style={{
                background: 'rgba(239, 68, 68, 0.2)', border: '1px solid rgba(239, 68, 68, 0.45)',
                color: '#f87171', borderRadius: 6, width: 26, height: 26, display: 'grid',
                placeItems: 'center', cursor: 'pointer',
              }}
            >
              <X size={14} />
            </button>
          </div>
        </div>
      ))
    )
  ) : social.followers.length === 0 ? (
    <div style={{ fontSize: 12, opacity: 0.65, padding: '8px 10px' }}>
      No followers yet.
    </div>
  ) : (
    social.followers.map((f) => (
      <div
        key={f.id || f._id}
        style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          gap: 8, padding: '8px 10px', borderRadius: 10, marginBottom: 6,
          background: 'rgba(255,255,255,0.05)',
        }}
      >
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 13, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {f.name || 'User'}
          </div>
          {f.username && (
            <div style={{ fontSize: 11, color: '#e879f9' }}>@{f.username}</div>
          )}
        </div>
        <button
          type="button"
          onClick={() => {
            handleStartDM(f.id || f._id);
            setVibeTab('chats');
          }}
          style={{
            background: 'rgba(168, 85, 247, 0.25)',
            border: '1px solid rgba(168, 85, 247, 0.45)',
            color: '#fff', borderRadius: 8, padding: '4px 10px',
            fontSize: 11, fontWeight: 600, cursor: 'pointer', flexShrink: 0,
          }}
        >
          Message
        </button>
      </div>
    ))
  )
) : (
  channels.map((ch) => {
    const active = activeTab === 'chat' && activeChannel?.id === ch.id;
    return (
      <button
        key={ch.id}
        onClick={() => { setActiveChannel(ch); setActiveTab('chat'); setSidebarOpen(false); }}
        style={{
          width: '100%', display: 'flex', alignItems: 'center', gap: 8,
          padding: '8px 10px', borderRadius: 8, border: 'none', marginBottom: 2,
          background: active ? 'rgba(255,255,255,0.18)' : 'transparent',
          color: 'inherit', fontSize: 14, cursor: 'pointer', textAlign: 'left',
        }}
      >
        {ch.isPrivate ? <Lock size={14} /> : <Hash size={14} />}
        <span style={{ flex: 1 }}>{ch.name}</span>
      </button>
    );
  })
)}


            {mode !== 'vibein' && activeWs && (
              <>
                <div style={{ marginTop: 20, padding: '0 8px 6px', fontSize: 11, fontWeight: 700, opacity: 0.7 }}>
                  WORKSPACE
                </div>
                <button onClick={() => { setActiveTab('members'); setSidebarOpen(false); }} style={navBtn(activeTab === 'members')}>
                  <Users size={14} /> Members & Roles
                </button>
                <button onClick={() => { setActiveTab('settings'); setSidebarOpen(false); }} style={navBtn(activeTab === 'settings')}>
                  <Settings size={14} /> Settings & Invites
                </button>
              </>
            )}
          </div>

          <div style={{ padding: '12px 14px', borderTop: '1px solid rgba(255,255,255,0.1)', fontSize: 13 }}>
            <div style={{ fontWeight: 700 }}>{user.name}</div>
            <div style={{ fontSize: 11, color: '#4ade80' }}>● Online</div>
          </div>
        </aside>
      </div>

      {/* Main Content */}
      <main style={{ flex: 1, display: 'flex', flexDirection: 'column', background: 'var(--bg-panel)', minWidth: 0 }}>
        {/* Top Bar with Hamburger, Call Buttons & 3-Mode Switcher */}
        <header className="chat-header" style={{
          height: 62, padding: '0 22px', borderBottom: '1px solid var(--border)',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', minWidth: 0 }}>
            <button
              type="button"
              className="mobile-menu-btn"
              onClick={() => setSidebarOpen((v) => !v)}
              style={{
                background: 'transparent',
                border: '1px solid var(--border)',
                color: 'var(--text-main)',
                borderRadius: 8,
                padding: 6,
                cursor: 'pointer',
                marginRight: 8,
              }}
              aria-label="Open menu"
            >
              <Menu size={18} />
            </button>

            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 700, fontSize: 16, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {mode === 'vibein' ? (
                  activeConvo ? activeConvo.friend?.name : activeMode.brand
                ) : (
                  <>
                    {!activeWs && activeMode.brand}
                    {activeWs && activeTab === 'chat' && activeChannel && `# ${activeChannel.name}`}
                    {activeWs && activeTab === 'members' && 'Members & Roles'}
                    {activeWs && activeTab === 'settings' && 'Workspace Settings & Invites'}
                  </>
                )}
              </div>
              {mode === 'vibein' && activeConvo?.friend?.username && (
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>@{activeConvo.friend.username}</div>
              )}
              {mode !== 'vibein' && activeWs && activeTab === 'chat' && activeChannel && (
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{activeChannel.desc}</div>
              )}
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
            {((mode === 'vibein' && activeConvo) || (mode !== 'vibein' && activeWs && activeChannel)) && activeTab === 'chat' && (
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  title="Start Audio Call"
                  onClick={() => setCallState({ mode: 'audio', incomingCall: null })}
                  style={{ ...iconActionBtn, padding: 8, borderRadius: 8, border: '1px solid var(--border)' }}
                >
                  <Phone size={15} />
                </button>
                <button
                  title="Start Video Call"
                  onClick={() => setCallState({ mode: 'video', incomingCall: null })}
                  style={{ ...iconActionBtn, padding: 8, borderRadius: 8, border: '1px solid var(--border)' }}
                >
                  <Video size={15} />
                </button>
              </div>
            )}

            {/* Live Mode Switcher */}
            <div style={{
              display: 'flex', gap: 4, padding: 4, borderRadius: 99,
              border: '1px solid var(--border)', background: 'var(--bg-app)',
            }}>
              {Object.values(MODES).map((m) => {
                const Icon = m.icon;
                const isCurrent = mode === m.id;
                return (
                  <button
                    key={m.id}
                    onClick={() => onChangeMode(m.id)}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 6,
                      padding: '6px 10px', borderRadius: 99, border: 'none',
                      background: isCurrent ? m.accent : 'transparent',
                      color: isCurrent ? '#fff' : 'var(--text-muted)',
                      fontSize: 12, fontWeight: 700, cursor: 'pointer',
                    }}
                  >
                    <Icon size={14} /> <span className="mode-switcher-label">{m.brand}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </header>

        {/* Empty State when no workspace exists yet (StudyIn / WorkIn only) */}
        {mode !== 'vibein' && !loading && !activeWs && (
          <div style={{ flex: 1, display: 'grid', placeItems: 'center', padding: 32, textAlign: 'center' }}>
            <div>
              <h2 style={{ fontSize: 22, fontWeight: 800, marginBottom: 8 }}>
                No {activeMode.brand} workspaces yet
              </h2>
              <p style={{ color: 'var(--text-muted)', fontSize: 14, marginBottom: 20 }}>
                Create your first workspace to start chatting in real time with MongoDB & Socket.IO.
              </p>
              <button
                onClick={handleCreateWorkspace}
                style={{
                  background: 'var(--primary)', color: '#fff', border: 'none', borderRadius: 10,
                  padding: '10px 20px', fontWeight: 700, fontSize: 14, cursor: 'pointer',
                }}
              >
                + Create {activeMode.brand} Workspace
              </button>
              <button
                onClick={handleJoinWorkspace}
                style={{
                  background: 'transparent', color: 'var(--primary)', border: '1px solid var(--primary)',
                  borderRadius: 10, padding: '10px 20px', fontWeight: 700, fontSize: 14,
                  cursor: 'pointer', marginLeft: 10,
                }}
              >
                Join with Invite Code
              </button>
            </div>
          </div>
        )}

        {/* VibeIn Empty State when no DM is selected */}
        {mode === 'vibein' && !activeConvo && (
          <div style={{ flex: 1, display: 'grid', placeItems: 'center', padding: 32, textAlign: 'center' }}>
            <div>
              <h2 style={{ fontSize: 22, fontWeight: 800, marginBottom: 8 }}>Your VibeIn DMs</h2>
              <p style={{ color: 'var(--text-muted)', fontSize: 14 }}>
                Tap the menu button on mobile and search a friend by @username to start chatting.
              </p>
            </div>
          </div>
        )}

        {/* Chat View */}
        {((mode === 'vibein' && activeConvo) || (mode !== 'vibein' && activeWs)) && activeTab === 'chat' && (
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', padding: '16px 22px', overflow: 'hidden' }}>
            <ModeWidget mode={mode} />

            <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 14 }}>
              {messages.length === 0 && (
                <div style={{ color: 'var(--text-muted)', fontSize: 14, marginTop: 16 }}>
                  {mode === 'vibein'
                    ? `No messages yet with ${activeConvo?.friend?.name}. Say hello!`
                    : `No messages yet in #${activeChannel?.name}. Say hello!`}
                </div>
              )}

              {messages.map((msg) => {
                const isMine = msg.senderId === user.id;
                const canDelete = isMine || ['Owner', 'Admin'].includes(activeWs?.role);
                const isEditing = editingId === msg.id;

                if (mode === 'vibein') {
                  const activeReactions = (msg.reactions || []).filter((r) => (r.users?.length || 0) > 0);
                  const isHovered = hoveredMsgId === msg.id || pickerMsgId === msg.id;

                  return (
                    <div
                      key={msg.id}
                      onMouseEnter={() => setHoveredMsgId(msg.id)}
                      onMouseLeave={() => {
                        setHoveredMsgId(null);
                        if (pickerMsgId === msg.id) setPickerMsgId(null);
                      }}
                      style={{
                        display: 'flex',
                        flexDirection: isMine ? 'row-reverse' : 'row',
                        alignItems: 'flex-end',
                        gap: 10,
                        width: '100%',
                        position: 'relative',
                        paddingTop: isHovered ? 2 : 0,
                      }}
                    >
                      <div
                        style={{
                          width: 34,
                          height: 34,
                          borderRadius: '50%',
                          background: isMine
                            ? 'linear-gradient(135deg, #ec4899, #a855f7)'
                            : 'rgba(139, 92, 246, 0.25)',
                          border: isMine ? 'none' : '1px solid rgba(168, 85, 247, 0.4)',
                          color: '#fff',
                          display: 'grid',
                          placeItems: 'center',
                          fontWeight: 700,
                          fontSize: 12,
                          flexShrink: 0,
                        }}
                      >
                        {msg.initials}
                      </div>

                      <div
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: isMine ? 'flex-end' : 'flex-start',
                          maxWidth: '75%',
                          position: 'relative',
                        }}
                      >
                        {!isEditing && isHovered && (
                          <div
                            style={{
                              position: 'absolute',
                              top: -34,
                              [isMine ? 'right' : 'left']: 0,
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                              padding: '4px 8px',
                              borderRadius: 99,
                              background: '#1f1630',
                              border: '1px solid rgba(168, 85, 247, 0.4)',
                              boxShadow: '0 6px 18px rgba(0, 0, 0, 0.45)',
                              zIndex: 20,
                            }}
                          >
                            {QUICK_EMOJIS.map((emoji) => (
                              <button
                                key={emoji}
                                type="button"
                                onClick={() => {
                                  handleToggleReaction(msg.id, emoji);
                                  setPickerMsgId(null);
                                }}
                                style={{
                                  background: 'transparent',
                                  border: 'none',
                                  fontSize: 16,
                                  cursor: 'pointer',
                                  padding: '2px 4px',
                                  borderRadius: 6,
                                  lineHeight: 1,
                                }}
                                title={`React ${emoji}`}
                              >
                                {emoji}
                              </button>
                            ))}
                            <button
                              type="button"
                              onClick={() => setPickerMsgId(pickerMsgId === msg.id ? null : msg.id)}
                              title="More emojis"
                              style={{
                                background: 'rgba(255,255,255,0.1)',
                                border: 'none',
                                color: '#fff',
                                width: 24,
                                height: 24,
                                borderRadius: '50%',
                                display: 'grid',
                                placeItems: 'center',
                                cursor: 'pointer',
                                fontSize: 14,
                                fontWeight: 700,
                              }}
                            >
                              +
                            </button>
                          </div>
                        )}

                        {pickerMsgId === msg.id && (
                          <div
                            style={{
                              position: 'absolute',
                              top: -110,
                              [isMine ? 'right' : 'left']: 0,
                              display: 'grid',
                              gridTemplateColumns: 'repeat(6, 1fr)',
                              gap: 4,
                              padding: 8,
                              borderRadius: 12,
                              background: '#1f1630',
                              border: '1px solid rgba(168, 85, 247, 0.4)',
                              boxShadow: '0 8px 24px rgba(0,0,0,0.5)',
                              zIndex: 30,
                            }}
                          >
                            {MORE_EMOJIS.map((emoji) => (
                              <button
                                key={emoji}
                                type="button"
                                onClick={() => {
                                  handleToggleReaction(msg.id, emoji);
                                  setPickerMsgId(null);
                                }}
                                style={{
                                  background: 'transparent',
                                  border: 'none',
                                  fontSize: 18,
                                  cursor: 'pointer',
                                  padding: 4,
                                }}
                              >
                                {emoji}
                              </button>
                            ))}
                          </div>
                        )}

                        <div
                          style={{
                            padding: '10px 14px',
                            borderRadius: isMine ? '18px 18px 4px 18px' : '18px 18px 18px 4px',
                            background: isMine
                              ? 'linear-gradient(135deg, #ec4899, #a855f7)'
                              : 'rgba(255, 255, 255, 0.08)',
                            color: '#fff',
                            fontSize: 14,
                            lineHeight: 1.45,
                            wordBreak: 'break-word',
                          }}
                        >
      {isEditing ? (
  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
    <input
      value={editDraft}
      onChange={(e) => setEditDraft(e.target.value)}
      autoFocus
      style={{
        padding: '4px 8px',
        borderRadius: 6,
        border: '1px solid rgba(255,255,255,0.35)',
        background: 'rgba(0,0,0,0.25)',
        color: '#fff',
        fontSize: 13,
        outline: 'none',
      }}
    />
    <button
      type="button"
      onClick={() => handleSaveEdit(msg.id)}
      style={{ background: '#22c55e', border: 'none', color: '#fff', borderRadius: 6, padding: '4px 6px', cursor: 'pointer', display: 'grid', placeItems: 'center' }}
      title="Save"
    >
      <Check size={13} />
    </button>
    <button
      type="button"
      onClick={() => { setEditingId(null); setEditDraft(''); }}
      style={{ background: 'rgba(255,255,255,0.18)', border: 'none', color: '#fff', borderRadius: 6, padding: '4px 6px', cursor: 'pointer', display: 'grid', placeItems: 'center' }}
      title="Cancel"
    >
      <X size={13} />
    </button>
  </div>
) : msg.messageType === 'audio' && msg.mediaUrl ? (
  <audio controls src={msg.mediaUrl} style={{ maxWidth: 220, height: 34 }} />
) : msg.messageType === 'video' && msg.mediaUrl ? (
  <video controls src={msg.mediaUrl} style={{ maxWidth: 240, borderRadius: 10 }} />
) : (
  <span>{msg.text}</span>
)}


                          <div style={{ fontSize: 10, opacity: 0.75, marginTop: 4, textAlign: isMine ? 'right' : 'left' }}>
                            {msg.time}
                            {msg.edited && ' (edited)'}
                          </div>
                        </div>

                        {activeReactions.length > 0 && (
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 4 }}>
                            {activeReactions.map((r) => (
                              <button
                                key={r.emoji}
                                type="button"
                                onClick={() => handleToggleReaction(msg.id, r.emoji)}
                                style={{
                                  background: 'rgba(168, 85, 247, 0.25)',
                                  border: '1px solid rgba(168, 85, 247, 0.5)',
                                  borderRadius: 99,
                                  padding: '2px 8px',
                                  fontSize: 12,
                                  color: '#fff',
                                  cursor: 'pointer',
                                }}
                              >
                                {r.emoji} {r.users.length}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                }

                // StudyIn / WorkIn Message Row
                return (
                  <div key={msg.id} style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
                    <div style={{
                      width: 38, height: 38, borderRadius: 10, background: 'var(--primary-soft)',
                      color: 'var(--primary)', display: 'grid', placeItems: 'center', fontWeight: 700, flexShrink: 0,
                    }}>
                      {msg.initials}
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span style={{ fontWeight: 700, fontSize: 14 }}>{msg.name}</span>
                        <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                          {msg.time} {msg.edited && '(edited)'}
                        </span>
                        <div style={{ marginLeft: 'auto', display: 'flex', gap: 4 }}>
                          {isMine && !isEditing && (
                            <button
                              onClick={() => { setEditingId(msg.id); setEditDraft(msg.text); }}
                              style={iconActionBtn}
                              title="Edit"
                            >
                              <Pencil size={13} />
                            </button>
                          )}
                          {canDelete && (
                            <button
                              onClick={() => handleDeleteMessage(msg.id)}
                              style={{ ...iconActionBtn, color: '#ef4444' }}
                              title="Delete"
                            >
                              <Trash2 size={13} />
                            </button>
                          )}
                        </div>
                      </div>

                      {isEditing ? (
                        <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                          <input
                            value={editDraft}
                            onChange={(e) => setEditDraft(e.target.value)}
                            style={{
                              flex: 1, padding: '6px 10px', borderRadius: 8,
                              border: '1px solid var(--border)', background: 'var(--bg-app)', color: 'var(--text-main)',
                            }}
                          />
                          <button onClick={() => handleSaveEdit(msg.id)} style={iconActionBtn} title="Save">
                            <Check size={15} />
                          </button>
                          <button onClick={() => { setEditingId(null); setEditDraft(''); }} style={iconActionBtn} title="Cancel">
                            <X size={15} />
                          </button>
                        </div>
                      ) : (
                        <div style={{ fontSize: 14, lineHeight: 1.5, marginTop: 2, wordBreak: 'break-word' }}>
                          {msg.text}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}

              <div ref={messagesEndRef} />
            </div>

            {typingUser && (
              <div style={{ fontSize: 12, color: 'var(--text-muted)', padding: '4px 0' }}>
                {typingUser} is typing...
              </div>
            )}

            {/* Message Input */}
                       {/* Message Input Bar */}
          <form
  onSubmit={handleSend}
  className={mode === 'vibein' ? 'vibe-input-bar' : ''}
  style={mode === 'vibein' ? {} : { display: 'flex', gap: 8, marginTop: 12 }}
>
  {mode === 'vibein' && (
    <>
      <button type="button" className="vibe-icon-btn" title="Attach file">
        <PlusCircle size={18} />
      </button>

      {/* Mic Button (Voice Note) */}
      <button
        type="button"
        className="vibe-icon-btn"
        onClick={handleToggleRecord}
        title={isRecording ? `Stop & Send (${recordSeconds}s)` : 'Record voice message'}
        style={isRecording ? { color: '#ef4444', background: 'rgba(239,68,68,0.18)' } : {}}
      >
        <Mic size={18} />
      </button>
      {mode === 'vibein' && isRecording && (
  <span
    style={{
      display: 'inline-flex',
      alignItems: 'center',
      gap: 6,
      padding: '4px 10px',
      borderRadius: 99,
      background: 'rgba(239, 68, 68, 0.18)',
      border: '1px solid rgba(239, 68, 68, 0.4)',
      color: '#f87171',
      fontSize: 12,
      fontWeight: 700,
      whiteSpace: 'nowrap',
      flexShrink: 0,
    }}
  >
    ● {Math.floor(recordSeconds / 60)}:{String(recordSeconds % 60).padStart(2, '0')}
  </span>
)}


      {/* Hidden Video File Input + Video Button */}
      <input
        ref={videoInputRef}
        type="file"
        accept="video/*"
        onChange={handleVideoSelect}
        style={{ display: 'none' }}
      />
      <button
        type="button"
        className="vibe-icon-btn"
        onClick={() => videoInputRef.current?.click()}
        title="Send video message"
      >
        <Video size={18} />
      </button>

<div style={{ position: 'relative' }}>
  <button
    type="button"
    className="vibe-icon-btn"
    title="Emoji"
    onClick={() => setShowInputEmoji((v) => !v)}
  >
    <Smile size={18} />
  </button>

  {showInputEmoji && (
    <div
      style={{
        position: 'absolute',
        bottom: 42,
        left: 0,
        display: 'grid',
        gridTemplateColumns: 'repeat(6, 1fr)',
        gap: 4,
        padding: 8,
        borderRadius: 12,
        background: '#1f1630',
        border: '1px solid rgba(168, 85, 247, 0.45)',
        boxShadow: '0 8px 24px rgba(0, 0, 0, 0.5)',
        zIndex: 50,
      }}
    >
      {['😀', '😂', '😍', '🔥', '👍', '❤️', '🎉', '😎', '🙏', '🥳', '😭', '✨'].map((emoji) => (
        <button
          key={emoji}
          type="button"
          onClick={() => {
            setDraft((prev) => prev + emoji);
            setShowInputEmoji(false);
          }}
          style={{
            background: 'transparent',
            border: 'none',
            fontSize: 18,
            cursor: 'pointer',
            padding: 4,
          }}
        >
          {emoji}
        </button>
      ))}
    </div>
  )}
</div>

    </>
  )}


              <input
                type="text"
                value={draft}
                onChange={(e) => {
                  setDraft(e.target.value);
                  if (mode !== 'vibein' && activeChannel?.id && socketRef.current) {
                    socketRef.current.emit('typing_start', { channelId: activeChannel.id });
                    clearTimeout(typingTimeoutRef.current);
                    typingTimeoutRef.current = setTimeout(() => {
                      socketRef.current?.emit('typing_stop', { channelId: activeChannel.id });
                    }, 1200);
                  }
                }}
                placeholder={
                  mode === 'vibein'
                    ? `Message ${activeConvo?.friend?.name || 'friend'}...`
                    : `Message #${activeChannel?.name || 'channel'}...`
                }
                style={{
                  flex: 1,
                  padding: mode === 'vibein' ? '8px 6px' : '12px 14px',
                  borderRadius: 12,
                  border: mode === 'vibein' ? 'none' : '1px solid var(--border)',
                  background: mode === 'vibein' ? 'transparent' : 'var(--bg-app)',
                  color: 'var(--text-main)',
                  fontSize: 14,
                  outline: 'none',
                }}
              />
              <button
                type="submit"
                className={mode === 'vibein' ? 'vibe-send-btn' : ''}
                style={mode === 'vibein' ? {} : {
                  padding: '0 18px', borderRadius: 12, border: 'none',
                  background: 'var(--primary)', color: '#fff', fontWeight: 700,
                  cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6,
                }}
              >
                <Send size={15} /> {mode === 'vibein' && <span>Send</span>}
              </button>
            </form>

          </div>
        )}

        {/* Stories Tab (VibeIn only) */}
        {mode === 'vibein' && activeTab === 'stories' && (
          <div style={{ padding: 24, overflowY: 'auto', flex: 1 }}>
            <div style={{ marginBottom: 20 }}>
              <h2 style={{ margin: 0, fontSize: 22 ,color: '#fff'}}>VibeIn Stories</h2>
              <p style={{ margin: '4px 0 0', fontSize: 13, opacity: 0.7 }}>
                Explore daily moments from your circle
              </p>
            </div>

            {/* Horizontal Story Circles */}
            <div style={{ display: 'flex', gap: 18, overflowX: 'auto', paddingBottom: 16 }}>
              <div style={{ textAlign: 'center', flexShrink: 0 }}>
                <div
                  onClick={() => storyInputRef.current?.click()}
                  style={{
                    width: 68, height: 68, borderRadius: '50%',
                    border: '2px dashed #e879f9', display: 'grid', placeItems: 'center',
                    cursor: 'pointer', background: 'rgba(168, 85, 247, 0.12)', marginBottom: 6,
                  }}
                >
                  <Plus size={22} color="#e879f9" />
                </div>
                <div style={{ fontSize: 12, fontWeight: 600 }}>Your Story</div>
              </div>

                {/* 👇 Paste it right here */}
              <input
                type="file"
                ref={storyInputRef}
                accept="image/*,video/*"
                style={{ display: 'none' }}
                onChange={handleStoryFileSelect}
              />

              {stories.map((s) => (
                <div key={s.id || s._id} style={{ textAlign: 'center', flexShrink: 0 }}>
                  <div

                   onClick={() => {
        setActiveStory(s);
        handleMarkStoryViewed(s.id || s._id);
      }}
                    style={{
                      width: 68, height: 68, borderRadius: '50%', padding: 3,
                      background: s.seen
                        ? 'rgba(255,255,255,0.2)'
                        : 'linear-gradient(135deg, #ec4899, #a855f7)',
                      marginBottom: 6, cursor: 'pointer',
                    }}
                  >
                    <div style={{
                      width: '100%', height: '100%', borderRadius: '50%',
                      background: '#1a1025', display: 'grid', placeItems: 'center',
                      fontWeight: 700, fontSize: 18, color: '#fff',
                    }}>
                      {s.user?.name?.[0]?.toUpperCase() || 'U'}
                    </div>
                  </div>
                  <div style={{ fontSize: 12, maxWidth: 72, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {s.user?.name || 'Friend'}
                  </div>
                </div>
              ))}
            </div>

            {/* Story Preview Cards Grid */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 16, marginTop: 12 }}>
              {stories.length === 0 ? (
                <div style={{ fontSize: 13, opacity: 0.65 }}>
                  No stories from your friends yet. Post yours with + Your Story!
                </div>
              ) : (
                stories.map((s) => (
                  <div
                    key={`card-${s.id || s._id}`}
                    style={{
                      borderRadius: 16, overflow: 'hidden', position: 'relative',
                      background: '#1f1630', border: '1px solid rgba(168, 85, 247, 0.35)',
                      minHeight: 280, display: 'flex', flexDirection: 'column', justifyContent: 'space-between',
                      padding: 14,
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 14 }}>{s.user?.name || 'Friend'}</div>
                      <div style={{
                        display: 'inline-block', marginTop: 6, fontSize: 11, fontWeight: 600,
                        padding: '3px 8px', borderRadius: 99, background: 'rgba(0,0,0,0.45)',
                      }}>
                        🔒 Friends Only
                      </div>
                    </div>

                     {/* Media Preview (Image / Video / Text) */}
                    <div
                      onClick={() => {
                        setActiveStory(s);
                        handleMarkStoryViewed(s.id || s._id);
                      }}
                      style={{
                        width: '100%',
                        height: 180,
                        borderRadius: 12,
                        overflow: 'hidden',
                        margin: '10px 0',
                        cursor: 'pointer',
                        background: s.bgColor || '#1f1630',
                        display: 'grid',
                        placeItems: 'center',
                      }}
                    >
                      {s.type === 'video' && s.mediaUrl ? (
                        <video
                          src={s.mediaUrl}
                          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                          muted
                        />
                      ) : s.type === 'image' && s.mediaUrl ? (
                        <img
                          src={s.mediaUrl}
                          alt="story"
                          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                        />
                      ) : (
                        <div style={{ color: '#fff', padding: 12, textAlign: 'center', fontWeight: 600 }}>
                          {s.text || 'Story'}
                        </div>
                      )}
                    </div>

                   <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 12, opacity: 0.85 }}>
  <span>👁️ {s.viewers?.length || 0}</span>
  <button
    type="button"
    onClick={() => handleReactStory(s.id, '❤️')}
    style={{ background: 'transparent', border: 'none', color: '#fff', cursor: 'pointer', fontSize: 12 }}
  >
    ❤️ {s.reactions?.length || 0}
  </button>
</div>

                  </div>
                ))
              )}
            </div>
          </div>
        )}



        {/* Members Tab (StudyIn / WorkIn only) */}
        {mode !== 'vibein' && activeWs && activeTab === 'members' && (
          <div style={{ padding: 24, overflowY: 'auto' }}>
            <h3 style={{ marginBottom: 14 }}>Members ({members.length})</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {members.map((m) => (
                <div key={m.id} style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                  padding: '12px 16px', borderRadius: 12, border: '1px solid var(--border)',
                  background: 'var(--bg-app)',
                }}>
                  <div>
                    <div style={{ fontWeight: 700 }}>{m.name}</div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{m.email}</div>
                  </div>
                  <span style={{
                    fontSize: 12, fontWeight: 700, padding: '4px 10px', borderRadius: 99,
                    background: 'var(--primary-soft)', color: 'var(--primary)',
                  }}>
                    {m.role}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Settings & Invites Tab (StudyIn / WorkIn only) */}
        {mode !== 'vibein' && activeWs && activeTab === 'settings' && (
          <div style={{ padding: 24, overflowY: 'auto' }}>
            <h3 style={{ marginBottom: 12 }}>Workspace Settings</h3>
            <div style={{
              padding: 18, borderRadius: 12, border: '1px solid var(--border)', background: 'var(--bg-app)',
              maxWidth: 460,
            }}>
              <div style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 6 }}>Invite Code</div>
              <div style={{ fontSize: 20, fontWeight: 800, letterSpacing: 1 }}>
                {activeWs.inviteCode || 'N/A'}
              </div>
              <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 8 }}>
                Share this code so teammates can join this workspace.
              </p>
            </div>
          </div>
        )}
      </main>

      {callState && (
        <CallModal
          socket={socketRef.current}
          channelId={mode === 'vibein' ? activeConvo?.id : activeChannel?.id}
          mode={callState.mode}
          incomingCall={callState.incomingCall}
          onClose={() => setCallState(null)}
        />
      )}


      {/* 👇 Paste right before the VERY LAST </div> of WorkspaceDashboard */}
      {activeStory && (
        <div
          onClick={() => setActiveStory(null)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.92)',
            zIndex: 9999,
            display: 'grid',
            placeItems: 'center',
            padding: 20,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              position: 'relative',
              width: '100%',
              maxWidth: 420,
              maxHeight: '85vh',
              borderRadius: 16,
              overflow: 'hidden',
              background: activeStory.bgColor || '#140c24',
              border: '1px solid rgba(168, 85, 247, 0.5)',
            }}
          >
            <div style={{
              position: 'absolute', top: 12, left: 12, right: 12,
              display: 'flex', justifyContent: 'space-between', alignItems: 'center', zIndex: 2,
            }}>
              <span style={{ color: '#fff', fontWeight: 700, textShadow: '0 2px 6px rgba(0,0,0,0.8)' }}>
                {activeStory.user?.name || 'Friend'}
              </span>
              <button
                type="button"
                onClick={() => setActiveStory(null)}
                style={{
                  background: 'rgba(0,0,0,0.65)', color: '#fff', border: 'none',
                  borderRadius: '50%', width: 32, height: 32, cursor: 'pointer', fontSize: 16,
                }}
              >
                ✕
              </button>
            </div>

            {activeStory.type === 'video' && activeStory.mediaUrl ? (
              <video
                src={activeStory.mediaUrl}
                controls
                autoPlay
                style={{ width: '100%', maxHeight: '75vh', display: 'block' }}
              />
            ) : activeStory.type === 'image' && activeStory.mediaUrl ? (
              <img
                src={activeStory.mediaUrl}
                alt="story"
                style={{ width: '100%', maxHeight: '75vh', objectFit: 'contain', display: 'block' }}
              />
            ) : (
              <div style={{ color: '#fff', padding: '120px 24px', textAlign: 'center', fontSize: 20, fontWeight: 700 }}>
                {activeStory.text || 'Story'}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}


  
const navBtn = (active) => ({
  width: '100%', display: 'flex', alignItems: 'center', gap: 8,
  padding: '8px 10px', borderRadius: 8, border: 'none', marginBottom: 2,
  background: active ? 'rgba(255,255,255,0.18)' : 'transparent',
  color: 'inherit', fontSize: 13, cursor: 'pointer', textAlign: 'left',
});

const iconActionBtn = {
  background: 'transparent', border: 'none', color: 'var(--text-muted)',
  cursor: 'pointer', padding: 4, borderRadius: 6, display: 'grid', placeItems: 'center',
};
