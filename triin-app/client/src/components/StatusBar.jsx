import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Plus, X, ChevronLeft, ChevronRight, Trash2,
  Image as ImageIcon, Video, Music, Type,
} from 'lucide-react';
import { api } from '../api/client';

const COLORS = ['#a855f7', '#ec4899', '#8b5cf6', '#db2777', '#6366f1', '#111827'];
const AUTO_ADVANCE_MS = 7000; // 7 seconds for text & image stories

export default function StatusBar({ user, socket, mode }) {
  const [stories, setStories] = useState([]);
  const [activeUserId, setActiveUserId] = useState(null);
  const [slideIdx, setSlideIdx] = useState(0);
  const [progress, setProgress] = useState(0);

  const [creating, setCreating] = useState(false);
  const [type, setType] = useState('text');
  const [text, setText] = useState('');
  const [mediaUrl, setMediaUrl] = useState('');
  const [bgColor, setBgColor] = useState(COLORS[0]);
  const [posting, setPosting] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const currentUserId = String(user?.id || user?._id || '');

  // Load active 24h stories
  useEffect(() => {
    if (mode !== 'vibein') return;
    api.get(`/status?mode=${mode}`)
      .then(({ data }) => {
        const normalized = (Array.isArray(data) ? data : []).map((s) => ({
          ...s,
          id: String(s.id || s._id),
          userId: String(s.userId),
        }));
        setStories(normalized);
      })
      .catch((err) => console.error('Failed to load stories:', err));
  }, [mode]);

  // Listen for live new_status & delete_status
  useEffect(() => {
    if (!socket || mode !== 'vibein') return;

    const handleNew = (story) => {
      if (story.mode !== mode) return;
      const normalized = {
        ...story,
        id: String(story.id || story._id),
        userId: String(story.userId),
      };
      setStories((prev) => {
        if (prev.some((s) => s.id === normalized.id)) return prev;
        return [...prev, normalized];
      });
    };

    const handleDelete = ({ id }) => {
      const targetId = String(id);
      setStories((prev) => prev.filter((s) => s.id !== targetId));
    };

    socket.on('new_status', handleNew);
    socket.on('delete_status', handleDelete);
    return () => {
      socket.off('new_status', handleNew);
      socket.off('delete_status', handleDelete);
    };
  }, [socket, mode]);

  // Group stories by normalized userId (fixes duplicate rings)
  const groupedStories = useMemo(() => {
    const map = new Map();
    const seenIds = new Set();

    for (const s of stories) {
      if (seenIds.has(s.id)) continue;
      seenIds.add(s.id);

      const uid = String(s.userId);
      if (!map.has(uid)) {
        map.set(uid, {
          userId: uid,
          name: s.name,
          initials: s.initials,
          items: [],
        });
      }
      map.get(uid).items.push(s);
    }

    const groups = Array.from(map.values());
    groups.sort((a, b) => (a.userId === currentUserId ? -1 : b.userId === currentUserId ? 1 : 0));
    return groups;
  }, [stories, currentUserId]);

  const activeGroup = useMemo(
    () => groupedStories.find((g) => g.userId === activeUserId) || null,
    [groupedStories, activeUserId]
  );

  // Keep slideIdx valid if a story is deleted while viewing
  useEffect(() => {
    if (!activeUserId) return;
    if (!activeGroup || activeGroup.items.length === 0) {
      setActiveUserId(null);
      setSlideIdx(0);
      return;
    }
    if (slideIdx >= activeGroup.items.length) {
      setSlideIdx(activeGroup.items.length - 1);
    }
  }, [activeGroup, activeUserId, slideIdx]);

  const currentStory = activeGroup?.items[slideIdx] || null;

  const nextSlide = useCallback(() => {
    if (!activeGroup) return;
    if (slideIdx < activeGroup.items.length - 1) {
      setSlideIdx((i) => i + 1);
      setProgress(0);
    } else {
      // Move to the next user's story ring, or close
      const groupIdx = groupedStories.findIndex((g) => g.userId === activeGroup.userId);
      if (groupIdx >= 0 && groupIdx < groupedStories.length - 1) {
        setActiveUserId(groupedStories[groupIdx + 1].userId);
        setSlideIdx(0);
        setProgress(0);
      } else {
        setActiveUserId(null);
        setSlideIdx(0);
        setProgress(0);
      }
    }
  }, [activeGroup, slideIdx, groupedStories]);

  const prevSlide = useCallback(() => {
    if (!activeGroup) return;
    if (slideIdx > 0) {
      setSlideIdx((i) => i - 1);
      setProgress(0);
    } else {
      const groupIdx = groupedStories.findIndex((g) => g.userId === activeGroup.userId);
      if (groupIdx > 0) {
        const prevGroup = groupedStories[groupIdx - 1];
        setActiveUserId(prevGroup.userId);
        setSlideIdx(prevGroup.items.length - 1);
        setProgress(0);
      }
    }
  }, [activeGroup, slideIdx, groupedStories]);

  // 7-second auto-advance for text & image stories
  useEffect(() => {
    if (!currentStory) return;
    setProgress(0);

    // Pause auto-advance for video/audio so media can finish
    if (currentStory.type === 'video' || currentStory.type === 'audio') {
      return;
    }

    const startTime = Date.now();
    const tick = setInterval(() => {
      const elapsed = Date.now() - startTime;
      const pct = Math.min(100, (elapsed / AUTO_ADVANCE_MS) * 100);
      setProgress(pct);
      if (elapsed >= AUTO_ADVANCE_MS) {
        clearInterval(tick);
        nextSlide();
      }
    }, 50);

    return () => clearInterval(tick);
  }, [currentStory?.id, currentStory?.type, nextSlide]);

  if (mode !== 'vibein') return null;

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 15 * 1024 * 1024) {
      alert('Please choose a file under 15 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onloadend = () => setMediaUrl(reader.result);
    reader.readAsDataURL(file);
  };

  const handlePost = async (e) => {
    e.preventDefault();
    if (type === 'text' && !text.trim()) return;
    if (type !== 'text' && !mediaUrl) return;
    setPosting(true);
    try {
      const { data } = await api.post('/status', { type, text: text.trim(), mediaUrl, bgColor, mode });
      const normalized = { ...data, id: String(data.id || data._id), userId: String(data.userId) };
      setStories((prev) => (prev.some((s) => s.id === normalized.id) ? prev : [...prev, normalized]));
      setText('');
      setMediaUrl('');
      setType('text');
      setCreating(false);
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to post story');
    } finally {
      setPosting(false);
    }
  };

  const handleDeleteStory = async () => {
    if (!currentStory || deleting) return;
    setDeleting(true);
    try {
      await api.delete(`/status/${currentStory.id}`);
      setStories((prev) => prev.filter((s) => s.id !== currentStory.id));
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to delete story');
    } finally {
      setDeleting(false);
    }
  };

  const openGroup = (group) => {
    setActiveUserId(group.userId);
    setSlideIdx(0);
    setProgress(0);
  };

  const isOwner = currentStory && String(currentStory.userId) === currentUserId;

  return (
    <>
      {/* Horizontal Grouped Stories Bar */}
      <div style={{
        display: 'flex', alignItems: 'center', gap: 16, padding: '10px 4px 14px',
        marginBottom: 10, borderBottom: '1px solid var(--border)', overflowX: 'auto',
      }}>
        <button onClick={() => setCreating(true)} style={storyBtnStyle}>
          <div style={{
            width: 56, height: 56, borderRadius: '50%',
            border: '2px dashed #ec4899', display: 'grid', placeItems: 'center',
            background: 'rgba(236, 72, 153, 0.12)', color: '#ec4899',
          }}>
            <Plus size={22} />
          </div>
          <span style={{ fontSize: 11, fontWeight: 600 }}>Your Story</span>
        </button>

        {groupedStories.map((group) => (
          <button key={group.userId} onClick={() => openGroup(group)} style={storyBtnStyle}>
            <div style={{
              width: 58, height: 58, borderRadius: '50%', padding: 3, position: 'relative',
              background: 'linear-gradient(135deg, #ec4899, #a855f7)',
              display: 'grid', placeItems: 'center',
            }}>
              <div style={{
                width: '100%', height: '100%', borderRadius: '50%',
                background: group.items[group.items.length - 1]?.bgColor || '#a855f7',
                color: '#fff', display: 'grid', placeItems: 'center',
                fontWeight: 800, fontSize: 15, border: '2px solid var(--bg-panel)',
              }}>
                {group.initials}
              </div>
              {group.items.length > 1 && (
                <span style={{
                  position: 'absolute', bottom: -2, right: -2,
                  background: '#ec4899', color: '#fff', fontSize: 10, fontWeight: 800,
                  width: 18, height: 18, borderRadius: '50%', display: 'grid', placeItems: 'center',
                  border: '2px solid var(--bg-panel)',
                }}>
                  {group.items.length}
                </span>
              )}
            </div>
            <span style={{ fontSize: 11, maxWidth: 64, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {group.userId === currentUserId ? 'You' : group.name}
            </span>
          </button>
        ))}
      </div>

      {/* Create Story Modal */}
      {creating && (
        <div style={overlayStyle}>
          <form onSubmit={handlePost} style={{
            width: 360, borderRadius: 18, padding: 20, background: bgColor, color: '#fff',
            display: 'flex', flexDirection: 'column', gap: 14, position: 'relative',
          }}>
            <button type="button" onClick={() => setCreating(false)} style={closeBtnStyle}>
              <X size={18} />
            </button>
            <div style={{ fontWeight: 800, fontSize: 16 }}>Add to Your Story</div>

            <div style={{ display: 'flex', gap: 8 }}>
              {[
                { id: 'text', label: 'Text', icon: <Type size={14} /> },
                { id: 'image', label: 'Photo', icon: <ImageIcon size={14} /> },
                { id: 'video', label: 'Video', icon: <Video size={14} /> },
                { id: 'audio', label: 'Audio', icon: <Music size={14} /> },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => { setType(tab.id); setMediaUrl(''); }}
                  style={{
                    flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5,
                    padding: '7px 6px', borderRadius: 8, border: 'none', cursor: 'pointer', fontSize: 12, fontWeight: 700,
                    background: type === tab.id ? '#fff' : 'rgba(0,0,0,0.25)',
                    color: type === tab.id ? '#111827' : '#fff',
                  }}
                >
                  {tab.icon} {tab.label}
                </button>
              ))}
            </div>

            {type !== 'text' && (
              <label style={{
                display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6,
                padding: 14, borderRadius: 10, border: '1px dashed rgba(255,255,255,0.6)',
                background: 'rgba(0,0,0,0.2)', cursor: 'pointer', fontSize: 13,
              }}>
                <span>{mediaUrl ? 'File selected (click to change)' : `Choose ${type} file`}</span>
                <input
                  type="file"
                  accept={type === 'image' ? 'image/*' : type === 'video' ? 'video/*' : 'audio/*'}
                  onChange={handleFileChange}
                  style={{ display: 'none' }}
                />
              </label>
            )}

            <textarea
              rows={type === 'text' ? 4 : 2}
              maxLength={220}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={type === 'text' ? "What's your vibe right now?" : 'Add a caption (optional)...'}
              style={{
                width: '100%', border: 'none', borderRadius: 10, padding: 12,
                background: 'rgba(0,0,0,0.2)', color: '#fff', fontSize: 15,
                outline: 'none', resize: 'none',
              }}
            />

            <div style={{ display: 'flex', gap: 8 }}>
              {COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setBgColor(c)}
                  style={{
                    width: 24, height: 24, borderRadius: '50%', background: c, cursor: 'pointer',
                    border: bgColor === c ? '2px solid #fff' : '1px solid rgba(255,255,255,0.4)',
                  }}
                />
              ))}
            </div>

            <button type="submit" disabled={posting} style={{
              padding: '10px', borderRadius: 10, border: 'none',
              background: '#fff', color: '#111827', fontWeight: 800, cursor: 'pointer',
            }}>
              {posting ? 'Posting...' : 'Share Story (24h)'}
            </button>
          </form>
        </div>
      )}

      {/* Full-Screen Story Viewer Modal */}
      {activeGroup && currentStory && (
        <div style={overlayStyle} onClick={() => setActiveUserId(null)}>
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: 360, height: 560, borderRadius: 20, padding: 18,
              background: currentStory.bgColor || '#a855f7', color: '#fff',
              display: 'flex', flexDirection: 'column', justifyContent: 'space-between',
              position: 'relative', textAlign: 'center', overflow: 'hidden',
            }}
          >
            {/* Header + Animated Segmented Progress Bars */}
            <div style={{ position: 'relative', zIndex: 3 }}>
              <div style={{ display: 'flex', gap: 4, marginBottom: 12 }}>
                {activeGroup.items.map((item, idx) => {
                  let widthPct = '0%';
                  if (idx < slideIdx) widthPct = '100%';
                  else if (idx === slideIdx) {
                    widthPct = currentStory.type === 'video' || currentStory.type === 'audio' ? '100%' : `${progress}%`;
                  }
                  return (
                    <div key={item.id} style={{
                      flex: 1, height: 3, borderRadius: 2, overflow: 'hidden',
                      background: 'rgba(255,255,255,0.3)',
                    }}>
                      <div style={{
                        width: widthPct, height: '100%', background: '#fff',
                        transition: idx === slideIdx ? 'width 50ms linear' : 'none',
                      }} />
                    </div>
                  );
                })}
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <div style={{
                    width: 32, height: 32, borderRadius: '50%', background: 'rgba(255,255,255,0.25)',
                    display: 'grid', placeItems: 'center', fontWeight: 700, fontSize: 12,
                  }}>
                    {activeGroup.initials}
                  </div>
                  <strong style={{ fontSize: 14 }}>
                    {activeGroup.userId === currentUserId ? 'You' : activeGroup.name}
                  </strong>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  {isOwner && (
                    <button
                      onClick={handleDeleteStory}
                      disabled={deleting}
                      title="Delete story"
                      style={{
                        background: 'rgba(0,0,0,0.25)', border: 'none', color: '#fff',
                        borderRadius: 8, padding: 6, display: 'grid', placeItems: 'center', cursor: 'pointer',
                      }}
                    >
                      <Trash2 size={16} />
                    </button>
                  )}
                  <button
                    onClick={() => setActiveUserId(null)}
                    title="Close"
                    style={{ background: 'transparent', border: 'none', color: '#fff', cursor: 'pointer', padding: 4 }}
                  >
                    <X size={20} />
                  </button>
                </div>
              </div>
            </div>

            {/* Invisible Tap Zones for Left/Right Navigation */}
            <div
              onClick={prevSlide}
              style={{ position: 'absolute', top: 70, bottom: 50, left: 0, width: '35%', zIndex: 1, cursor: 'pointer' }}
            />
            <div
              onClick={nextSlide}
              style={{ position: 'absolute', top: 70, bottom: 50, right: 0, width: '35%', zIndex: 1, cursor: 'pointer' }}
            />

            {/* Story Content */}
            <div style={{
              flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center',
              alignItems: 'center', gap: 12, padding: '12px 0', overflow: 'hidden', position: 'relative', zIndex: 2,
            }}>
              {currentStory.type === 'image' && currentStory.mediaUrl && (
                <img src={currentStory.mediaUrl} alt="Story" style={{ maxWidth: '100%', maxHeight: 340, borderRadius: 12, objectFit: 'contain' }} />
              )}
              {currentStory.type === 'video' && currentStory.mediaUrl && (
                <video src={currentStory.mediaUrl} controls autoPlay onEnded={nextSlide} style={{ maxWidth: '100%', maxHeight: 340, borderRadius: 12 }} />
              )}
              {currentStory.type === 'audio' && currentStory.mediaUrl && (
                <audio src={currentStory.mediaUrl} controls autoPlay onEnded={nextSlide} style={{ width: '100%' }} />
              )}
              {currentStory.text && (
                <div style={{ fontSize: currentStory.type === 'text' ? 22 : 15, fontWeight: 700, lineHeight: 1.4, wordBreak: 'break-word' }}>
                  {currentStory.text}
                </div>
              )}
            </div>

            {/* Visible Prev / Next Arrows */}
            {(slideIdx > 0 || groupedStories.findIndex((g) => g.userId === activeGroup.userId) > 0) && (
              <button onClick={prevSlide} style={{ ...navBtnStyle, left: 10 }}>
                <ChevronLeft size={20} />
              </button>
            )}
            <button onClick={nextSlide} style={{ ...navBtnStyle, right: 10 }}>
              <ChevronRight size={20} />
            </button>

            <div style={{ fontSize: 11, opacity: 0.85, position: 'relative', zIndex: 3 }}>
              {slideIdx + 1} / {activeGroup.items.length} • Posted {new Date(currentStory.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

const storyBtnStyle = {
  display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6,
  background: 'transparent', border: 'none', color: 'var(--text-main)', cursor: 'pointer', flexShrink: 0,
};

const overlayStyle = {
  position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.75)',
  display: 'grid', placeItems: 'center', zIndex: 1000,
};

const closeBtnStyle = {
  position: 'absolute', top: 14, right: 14,
  background: 'transparent', border: 'none', color: '#fff', cursor: 'pointer',
};

const navBtnStyle = {
  position: 'absolute', top: '50%', transform: 'translateY(-50%)',
  width: 34, height: 34, borderRadius: '50%', border: 'none',
  background: 'rgba(0,0,0,0.35)', color: '#fff', display: 'grid', placeItems: 'center', cursor: 'pointer',
  zIndex: 3,
};
