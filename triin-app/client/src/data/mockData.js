export const WORKSPACES = {
  studyin: [
    { id: 'ws-s1', name: 'Math 101', short: 'M1', role: 'Owner', inviteCode: 'STUDY-MATH-101' },
    { id: 'ws-s2', name: 'Bio Lab', short: 'BL', role: 'Member', inviteCode: 'STUDY-BIO-202' },
  ],
  workin: [
    { id: 'ws-w1', name: 'Core Engineering', short: 'CE', role: 'Owner', inviteCode: 'WORK-CORE-9X2' },
    { id: 'ws-w2', name: 'Product Design', short: 'PD', role: 'Admin', inviteCode: 'WORK-DSGN-4M8' },
  ],
  vibein: [
    { id: 'ws-v1', name: 'Gaming Lounge', short: 'GL', role: 'Owner', inviteCode: 'VIBE-GAME-777' },
    { id: 'ws-v2', name: 'Music Jam', short: 'MJ', role: 'Member', inviteCode: 'VIBE-JAM-333' },
  ],
};

export const CHANNELS_BY_WS = {
  'ws-s1': [
    { id: 'c-s1', name: 'general', isPrivate: false, unread: 0, desc: 'Class announcements & reminders' },
    { id: 'c-s2', name: 'math-group-lab', isPrivate: false, unread: 2, desc: 'Calculus & linear algebra study group' },
    { id: 'c-s3', name: 'assignments', isPrivate: true, unread: 1, desc: 'Shared solutions & deadlines' },
  ],
  'ws-s2': [
    { id: 'c-s4', name: 'lab-reports', isPrivate: false, unread: 0, desc: 'Weekly lab notes' },
  ],
  'ws-w1': [
    { id: 'c-w1', name: 'general', isPrivate: false, unread: 0, desc: 'Company-wide engineering updates' },
    { id: 'c-w2', name: 'backend-api', isPrivate: false, unread: 3, desc: 'Node.js, Express, MongoDB & Socket.IO' },
    { id: 'c-w3', name: 'releases', isPrivate: true, unread: 0, desc: 'Private release coordination' },
  ],
  'ws-w2': [
    { id: 'c-w4', name: 'design-system', isPrivate: false, unread: 1, desc: 'UI tokens & components' },
  ],
  'ws-v1': [
    { id: 'c-v1', name: 'gaming-lounge', isPrivate: false, unread: 4, desc: 'Chilling, gaming & real-time chat' },
    { id: 'c-v2', name: 'watch-party', isPrivate: true, unread: 0, desc: 'Weekend movie night room' },
  ],
  'ws-v2': [
    { id: 'c-v3', name: 'lofi-beats', isPrivate: false, unread: 0, desc: 'Share playlists & tracks' },
  ],
};

export const INITIAL_MESSAGES = {
  'c-s2': [
    { id: 'm1', name: 'Arjun Kumar', initials: 'AK', role: 'Member', time: '10:15 AM', text: 'Did anyone get the derivative limit on problem 3?' },
    { id: 'm2', name: 'Priya Nair', initials: 'PN', role: 'Member', time: '10:18 AM', text: 'Yes! I uploaded the step-by-step breakdown. Let’s review during the Pomodoro break!' },
  ],
  'c-w2': [
    { id: 'm3', name: 'Arjun Kumar', initials: 'AK', role: 'Admin', time: '10:42 AM', text: 'Verified Socket.IO room isolation and JWT handshake middleware across all workspace channels.' },
    { id: 'm4', name: 'Sweety M', initials: 'SM', role: 'Owner', time: '10:45 AM', text: 'Looks super clean! Multi-tab socket persistence is working smoothly.' },
  ],
  'c-v1': [
    { id: 'm5', name: 'Arjun Kumar', initials: 'AK', role: 'Admin', time: '10:15 AM', text: 'Who’s up for a quick 10-minute game session before sprint review?' },
    { id: 'm6', name: 'Priya Nair', initials: 'PN', role: 'Member', time: '10:17 AM', text: 'Count me in! Joining the voice lounge now.' },
  ],
};

