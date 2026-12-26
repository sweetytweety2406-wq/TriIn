import React, { useState, useEffect, useRef } from 'react';
import {
  Hash, Lock, Send, Users, Settings, LogOut, Shield, Plus, Pencil, Trash2, Check, X, Phone, Video,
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

useEffect(() => {
  if (mode !== 'vibein') return;
  api.get('/users/conversations')
    .then(({ data }) => {
      setConversations(data || []);
      if (data?.length > 0 && !activeConvo) setActiveConvo(data[0]);
    })
    .catch((err) => console.error('Failed to load conversations:', err));
}, [mode]);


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

// Search friends by @username (debounced-ish simple effect)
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
  } catch (err) {
    console.error('Failed to open DM:', err);
    alert(err.response?.data?.message || 'Failed to open DM');
  }
};


  

  // Keep a ref of the active channel ID so socket listeners always see the latest value
  useEffect(() => {
    activeChannelIdRef.current = activeChannel?.id || null;
  }, [activeChannel?.id]);

  const activeMode = MODES[mode];

  // 1. Load workspaces for the active mode from MongoDB
  // 1. Load workspaces for the active mode from MongoDB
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
    socketRef.current.emit(
      'edit_message',
      {
        messageId,
        channelId: activeChannel.id,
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
    socketRef.current?.emit(
      'delete_message',
      {
        messageId,
        workspaceId: activeWs.id,
        channelId: activeChannel.id,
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
}, [messages, activeChannel]);

  return (
    <div style={{ display: 'flex', height: '100vh', width: '100vw', background: 'var(--bg-app)', color: 'var(--text-main)' }}>
      {/* Workspace Rail */}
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


      {/* Channel Sidebar */}
         {/* Channel Sidebar */}
      <aside style={{
        width: 248, background: 'var(--bg-sidebar)', color: 'var(--text-sidebar)',
        display: 'flex', flexDirection: 'column', borderRight: '1px solid var(--border)',
      }}>
        <div style={{ padding: '16px', borderBottom: '1px solid rgba(255,255,255,0.1)' }}>
          <div style={{ fontWeight: 800, fontSize: 17 }}>{activeMode.brand}</div>
          <div style={{ fontSize: 12, opacity: 0.85, marginTop: 2 }}>
  {mode === 'vibein' ? 'Direct Messages' : (activeWs ? activeWs.name : 'No workspace yet')}
</div>
<span>{mode === 'vibein' ? 'CHATS' : 'CHANNELS'}</span>
{mode !== 'vibein' && activeWs && (
  <Plus size={14} style={{ cursor: 'pointer' }} onClick={handleCreateChannel} />
)}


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
                      <button
                        key={u.id}
                        type="button"
                        onClick={() => handleStartDM(u.id)}
                        style={{
                          width: '100%',
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'flex-start',
                          padding: '8px 10px',
                          borderRadius: 8,
                          border: 'none',
                          background: 'transparent',
                          color: '#fff',
                          cursor: 'pointer',
                          textAlign: 'left',
                        }}
                      >
                        <strong style={{ fontSize: 13 }}>{u.name}</strong>
                        <span style={{ fontSize: 11, color: '#e879f9' }}>@{u.username}</span>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>
          )}

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0 8px 6px', fontSize: 11, fontWeight: 700, opacity: 0.7 }}>
            <span>{mode === 'vibein' ? 'CHATS' : 'CHANNELS'}</span>
            {mode !== 'vibein' && activeWs && (
              <Plus size={14} style={{ cursor: 'pointer' }} onClick={handleCreateChannel} />
            )}
          </div>

            {mode === 'vibein' ? (
            conversations.map((c) => {
              const active = activeTab === 'chat' && activeConvo?.id === c.id;
              return (
                <button
                  key={c.id}
                  onClick={() => { setActiveConvo(c); setActiveTab('chat'); }}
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
          ) : (
            channels.map((ch) => {
              const active = activeTab === 'chat' && activeChannel?.id === ch.id;
              return (
                <button
                  key={ch.id}
                  onClick={() => { setActiveChannel(ch); setActiveTab('chat'); }}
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
              <button onClick={() => setActiveTab('members')} style={navBtn(activeTab === 'members')}>
                <Users size={14} /> Members & Roles
              </button>
              <button onClick={() => setActiveTab('settings')} style={navBtn(activeTab === 'settings')}>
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


      {/* Main Content */}
      <main style={{ flex: 1, display: 'flex', flexDirection: 'column', background: 'var(--bg-panel)', minWidth: 0 }}>
        {/* Top Bar with Call Buttons & 3-Mode Switcher */}
        <header style={{
          height: 62, padding: '0 22px', borderBottom: '1px solid var(--border)',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        }}>
        
       <div>
            <div style={{ fontWeight: 700, fontSize: 16 }}>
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

          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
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
                      padding: '6px 12px', borderRadius: 99, border: 'none',
                      background: isCurrent ? m.accent : 'transparent',
                      color: isCurrent ? '#fff' : 'var(--text-muted)',
                      fontSize: 12, fontWeight: 700, cursor: 'pointer',
                    }}
                  >
                    <Icon size={14} /> {m.brand}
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
                Search a friend by @username on the left to start chatting.
              </p>
            </div>
          </div>
        )}

        {/* Chat View */}
        {((mode === 'vibein' && activeConvo) || (mode !== 'vibein' && activeWs)) && activeTab === 'chat' && (
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', padding: '16px 22px', overflow: 'hidden' }}>
            <ModeWidget mode={mode} />
            <StatusBar user={user} socket={socketRef.current} mode={mode} />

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



  // VibeIn: WhatsApp / Instagram style left-right bubbles
  // VibeIn: WhatsApp-style left/right bubbles + Hover floating emoji picker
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
        {/* Avatar */}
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

        {/* Message Column */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: isMine ? 'flex-end' : 'flex-start',
            maxWidth: '72%',
            position: 'relative',
          }}
        >
          {/* Floating WhatsApp-style Emoji Bar (only on hover) */}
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

          {/* Extra Emoji Picker Popup when "+" is clicked */}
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
                border: '1px solid rgba(168, 85, 247, 0.45)',
                boxShadow: '0 8px 24px rgba(0,0,0,0.55)',
                zIndex: 25,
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
                    borderRadius: 6,
                  }}
                >
                  {emoji}
                </button>
              ))}
            </div>
          )}

          {/* Name + Time + Edit/Delete */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              marginBottom: 4,
              padding: '0 4px',
            }}
          >
            <strong style={{ fontSize: 12, color: isMine ? '#f472b6' : '#e879f9' }}>
              {isMine ? 'You' : msg.name}
            </strong>
            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
              {msg.time} {msg.edited && '(edited)'}
            </span>

            {!isEditing && isHovered && (isMine || canDelete) && (
              <div style={{ display: 'inline-flex', gap: 4 }}>
                {isMine && (
                  <button
                    title="Edit message"
                    onClick={() => {
                      setEditingId(msg.id);
                      setEditDraft(msg.text);
                    }}
                    style={iconActionBtn}
                  >
                    <Pencil size={12} />
                  </button>
                )}
                {canDelete && (
                  <button
                    title="Delete message"
                    onClick={() => handleDeleteMessage(msg.id)}
                    style={{ ...iconActionBtn, color: '#ef4444' }}
                  >
                    <Trash2 size={12} />
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Bubble or Edit Input */}
          {isEditing ? (
            <div style={{ display: 'flex', gap: 6, width: '100%', minWidth: 220 }}>
              <input
                value={editDraft}
                onChange={(e) => setEditDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleSaveEdit(msg.id);
                  if (e.key === 'Escape') setEditingId(null);
                }}
                autoFocus
                style={{
                  flex: 1,
                  padding: '8px 12px',
                  borderRadius: 10,
                  border: '1px solid #ec4899',
                  background: 'var(--bg-app)',
                  color: 'var(--text-main)',
                  fontSize: 14,
                  outline: 'none',
                }}
              />
              <button onClick={() => handleSaveEdit(msg.id)} style={{ ...iconActionBtn, color: '#22c55e' }} title="Save">
                <Check size={16} />
              </button>
              <button onClick={() => setEditingId(null)} style={iconActionBtn} title="Cancel">
                <X size={16} />
              </button>
            </div>
          ) : (
            <div
              style={{
                padding: '10px 14px',
                borderRadius: isMine ? '18px 18px 4px 18px' : '18px 18px 18px 4px',
                background: isMine
                  ? 'linear-gradient(135deg, #ec4899, #a855f7)'
                  : 'rgba(139, 92, 246, 0.14)',
                border: isMine ? 'none' : '1px solid rgba(168, 85, 247, 0.35)',
                color: '#fff',
                fontSize: 14,
                lineHeight: 1.45,
                wordBreak: 'break-word',
                boxShadow: isMine ? '0 4px 14px rgba(236, 72, 153, 0.25)' : 'none',
              }}
            >
              {msg.text}
            </div>
          )}

          {/* Show ONLY active reactions (clean WhatsApp badge style) */}
          {!isEditing && activeReactions.length > 0 && (
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: 5,
                marginTop: -6,
                padding: '0 6px',
                justifyContent: isMine ? 'flex-end' : 'flex-start',
                position: 'relative',
                zIndex: 2,
              }}
            >
              {activeReactions.map((r) => {
                const count = r.users.length;
                const iReacted = r.users.includes(user.id);
                return (
                  <button
                    key={r.emoji}
                    onClick={() => handleToggleReaction(msg.id, r.emoji)}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                      padding: '2px 7px',
                      borderRadius: 99,
                      fontSize: 12,
                      cursor: 'pointer',
                      border: iReacted ? '1px solid #ec4899' : '1px solid rgba(168, 85, 247, 0.45)',
                      background: '#1a1228',
                      color: '#fff',
                      boxShadow: '0 2px 6px rgba(0,0,0,0.35)',
                    }}
                  >
                    <span>{r.emoji}</span>
                    {count > 1 && <span style={{ fontSize: 11 }}>{count}</span>}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    );
  }


  // Default layout for StudyIn / WorkIn (unchanged)
  return (
    <div key={msg.id} style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
      <div
        style={{
          width: 36,
          height: 36,
          borderRadius: 10,
          background: 'var(--primary)',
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

      <div style={{ flex: 1 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 2 }}>
          <strong style={{ fontSize: 14 }}>{msg.name}</strong>
          <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
            {msg.time} {msg.edited && '(edited)'}
          </span>

          {!isEditing && (isMine || canDelete) && (
            <div style={{ display: 'inline-flex', gap: 6, marginLeft: 'auto' }}>
              {isMine && (
                <button
                  title="Edit message"
                  onClick={() => {
                    setEditingId(msg.id);
                    setEditDraft(msg.text);
                  }}
                  style={iconActionBtn}
                >
                  <Pencil size={13} />
                </button>
              )}
              {canDelete && (
                <button
                  title="Delete message"
                  onClick={() => handleDeleteMessage(msg.id)}
                  style={{ ...iconActionBtn, color: '#ef4444' }}
                >
                  <Trash2 size={13} />
                </button>
              )}
            </div>
          )}
        </div>

        {isEditing ? (
          <div style={{ display: 'flex', gap: 6, marginTop: 4 }}>
            <input
              value={editDraft}
              onChange={(e) => setEditDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleSaveEdit(msg.id);
                if (e.key === 'Escape') setEditingId(null);
              }}
              autoFocus
              style={{
                flex: 1,
                padding: '6px 10px',
                borderRadius: 6,
                border: '1px solid var(--primary)',
                background: 'var(--bg-app)',
                color: 'var(--text-main)',
                fontSize: 14,
                outline: 'none',
              }}
            />
            <button onClick={() => handleSaveEdit(msg.id)} style={{ ...iconActionBtn, color: '#22c55e' }} title="Save">
              <Check size={16} />
            </button>
            <button onClick={() => setEditingId(null)} style={iconActionBtn} title="Cancel">
              <X size={16} />
            </button>
          </div>
        ) : (
          <p style={{ fontSize: 14, lineHeight: 1.5 }}>{msg.text}</p>
        )}
      </div>
    </div>
  );
})}
<div ref={messagesEndRef} />

            </div>

            {typingUser && (
              <div style={{ fontSize: 12, color: 'var(--text-muted)', fontStyle: 'italic', marginTop: 4 }}>
                {typingUser} is typing...
              </div>
            )}

            <form onSubmit={handleSend} style={{
              marginTop: 8, display: 'flex', gap: 10, padding: '8px 12px',
              borderRadius: 'var(--radius)', border: '1px solid var(--border)', background: 'var(--bg-app)',
            }}>
              <input
                value={draft}
                onChange={(e) => {
                  setDraft(e.target.value);
                  if (!socketRef.current || !activeChannel?.id) return;
                  socketRef.current.emit('typing_start', { channelId: activeChannel.id });
                  clearTimeout(typingTimeoutRef.current);
                  typingTimeoutRef.current = setTimeout(() => {
                    socketRef.current?.emit('typing_stop', { channelId: activeChannel.id });
                  }, 1200);
                }}
                placeholder={`Message #${activeChannel?.name || 'channel'}...`}
                style={{ flex: 1, border: 'none', background: 'transparent', outline: 'none', color: 'var(--text-main)', fontSize: 14 }}
              />
              <button type="submit" style={{
                background: 'var(--primary)', color: '#fff', border: 'none', borderRadius: 8,
                padding: '8px 14px', fontWeight: 600, fontSize: 13,
                display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer',
              }}>
                <Send size={14} /> Send
              </button>
            </form>
          </div>
        )}

        {/* Members View */}
        {activeWs && activeTab === 'members' && (
          <div style={{ padding: 24, overflowY: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border)', textAlign: 'left', color: 'var(--text-muted)' }}>
                  <th style={{ padding: '10px 8px' }}>Member</th>
                  <th style={{ padding: '10px 8px' }}>Status</th>
                  <th style={{ padding: '10px 8px' }}>Role</th>
                </tr>
              </thead>
              <tbody>
                {members.map((m) => (
                  <tr key={m.id} style={{ borderBottom: '1px solid var(--border)' }}>
                    <td style={{ padding: '12px 8px' }}>
                      <strong>{m.name}</strong>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{m.email}</div>
                    </td>
                    <td style={{ padding: '12px 8px', textTransform: 'capitalize' }}>● {m.status}</td>
                    <td style={{ padding: '12px 8px' }}>
                      <span style={{ padding: '3px 10px', borderRadius: 99, background: 'var(--primary-soft)', color: 'var(--primary)', fontWeight: 600, fontSize: 12 }}>
                        {m.role}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Settings View */}
        {activeWs && activeTab === 'settings' && (
          <div style={{ padding: 24, maxWidth: 520, display: 'grid', gap: 16 }}>
            <div style={{ padding: 18, borderRadius: 'var(--radius)', border: '1px solid var(--border)', background: 'var(--bg-app)' }}>
              <h3 style={{ fontSize: 15, marginBottom: 6 }}>Invite Code</h3>
              <p style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 12 }}>
                Share this code so teammates can join {activeWs.name}.
              </p>
              <input
                readOnly
                value={activeWs.inviteCode}
                style={{ width: '100%', padding: '10px 12px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-panel)', color: 'var(--text-main)', fontWeight: 700 }}
              />
              <button
                onClick={handleJoinWorkspace}
                style={{
                  marginTop: 12, background: 'transparent', color: 'var(--primary)',
                  border: '1px solid var(--primary)', borderRadius: 8,
                  padding: '8px 14px', fontWeight: 600, fontSize: 13, cursor: 'pointer',
                }}
              >
                Join Another Workspace with Code
              </button>
            </div>
          </div>
        )}
      </main>

      {callState && (
        <CallModal
          socket={socketRef.current}
          channelId={activeChannel?.id}
          mode={callState.mode}
          incomingCall={callState.incomingCall}
          onClose={() => setCallState(null)}
        />
      )}
    </div>
  );
}

const navBtn = (active) => ({
  width: '100%', display: 'flex', alignItems: 'center', gap: 8,
  padding: '8px 10px', borderRadius: 8, border: 'none', marginBottom: 2,
  background: active ? 'rgba(255,255,255,0.18)' : 'transparent',
  color: 'inherit', fontSize: 14, cursor: 'pointer', textAlign: 'left',
});

const iconActionBtn = {
  background: 'transparent',
  border: 'none',
  color: 'var(--text-muted)',
  cursor: 'pointer',
  padding: 2,
  display: 'inline-flex',
  alignItems: 'center',
};
