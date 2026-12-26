import React, { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, Video, VideoOff, PhoneOff, Phone } from 'lucide-react';

const ICE_SERVERS = {
  iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
};

export default function CallModal({
  socket,
  channelId,
  mode,          // 'audio' | 'video'
  incomingCall,  // { from, name, offer, mode } | null
  onClose,
}) {
  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const remoteAudioRef = useRef(null);
  const pcRef = useRef(null);
  const localStreamRef = useRef(null);
  const pendingCandidatesRef = useRef([]);

  const [status, setStatus] = useState(
    incomingCall ? `Incoming ${incomingCall.mode} call from ${incomingCall.name}...` : 'Calling...'
  );
  const [answered, setAnswered] = useState(!incomingCall);
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(mode === 'video');

  const cleanup = () => {
    localStreamRef.current?.getTracks().forEach((t) => t.stop());
    pcRef.current?.close();
    pcRef.current = null;
    localStreamRef.current = null;
    pendingCandidatesRef.current = [];
  };

  const flushPendingCandidates = async (pc) => {
    while (pendingCandidatesRef.current.length > 0) {
      const candidate = pendingCandidatesRef.current.shift();
      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch (err) {
        console.error('[WebRTC] Queued ICE error:', err);
      }
    }
  };

  const createPeerConnection = () => {
    const pc = new RTCPeerConnection(ICE_SERVERS);

    pc.onicecandidate = (e) => {
      if (e.candidate && socket) {
        socket.emit('call:ice-candidate', { channelId, candidate: e.candidate });
      }
    };

    pc.ontrack = (e) => {
      const remoteStream = e.streams[0];
      console.log('[WebRTC] Received remote track:', e.track.kind, remoteStream);

      if (remoteVideoRef.current) {
        remoteVideoRef.current.srcObject = remoteStream;
        remoteVideoRef.current.play().catch(() => {});
      }

      if (remoteAudioRef.current) {
        remoteAudioRef.current.srcObject = remoteStream;
        remoteAudioRef.current.muted = false;
        remoteAudioRef.current.volume = 1.0;
        remoteAudioRef.current.play().catch((err) => {
          console.warn('[WebRTC] Audio autoplay blocked:', err);
        });
      }
    };

    pcRef.current = pc;
    return pc;
  };

  const getMedia = async (callMode) => {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: true,
      video: callMode === 'video',
    });
    localStreamRef.current = stream;
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = stream;
    }
    return stream;
  };

  // Start outgoing call
  useEffect(() => {
    if (incomingCall || !socket) return;
    let active = true;

    const startCall = async () => {
      try {
        const stream = await getMedia(mode);
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        const pc = createPeerConnection();
        stream.getTracks().forEach((track) => pc.addTrack(track, stream));

        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        socket.emit('call:offer', { channelId, offer, mode });
      } catch (err) {
        alert('Could not access mic/camera: ' + err.message);
        onClose();
      }
    };

    startCall();
    return () => {
      active = false;
      cleanup();
    };
  }, []);

  // Listen for WebRTC signaling events
  useEffect(() => {
    if (!socket) return;

    const onAnswer = async ({ answer }) => {
      if (pcRef.current) {
        await pcRef.current.setRemoteDescription(new RTCSessionDescription(answer));
        await flushPendingCandidates(pcRef.current);
        setStatus('Connected');
      }
    };

    const onIce = async ({ candidate }) => {
      if (!candidate) return;
      if (pcRef.current && pcRef.current.remoteDescription) {
        try {
          await pcRef.current.addIceCandidate(new RTCIceCandidate(candidate));
        } catch (err) {
          console.error('[WebRTC] ICE error:', err);
        }
      } else {
        // Save early candidates until pc and remoteDescription are ready
        pendingCandidatesRef.current.push(candidate);
      }
    };

    const onEnd = () => {
      cleanup();
      onClose();
    };

    socket.on('call:answer', onAnswer);
    socket.on('call:ice-candidate', onIce);
    socket.on('call:end', onEnd);

    return () => {
      socket.off('call:answer', onAnswer);
      socket.off('call:ice-candidate', onIce);
      socket.off('call:end', onEnd);
    };
  }, [socket]);

  const handleAccept = async () => {
    try {
      const stream = await getMedia(incomingCall.mode);
      const pc = createPeerConnection();
      stream.getTracks().forEach((track) => pc.addTrack(track, stream));

      await pc.setRemoteDescription(new RTCSessionDescription(incomingCall.offer));
      await flushPendingCandidates(pc);

      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      socket.emit('call:answer', { channelId, answer });

      setAnswered(true);
      setStatus('Connected');
    } catch (err) {
      alert('Could not join call: ' + err.message);
      handleEnd();
    }
  };

  const handleEnd = () => {
    socket?.emit('call:end', { channelId });
    cleanup();
    onClose();
  };

  const toggleMic = () => {
    const track = localStreamRef.current?.getAudioTracks()[0];
    if (track) {
      track.enabled = !track.enabled;
      setMicOn(track.enabled);
    }
  };

  const toggleCam = () => {
    const track = localStreamRef.current?.getVideoTracks()[0];
    if (track) {
      track.enabled = !track.enabled;
      setCamOn(track.enabled);
    }
  };

  return (
    <div style={{
      position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.75)',
      display: 'grid', placeItems: 'center', zIndex: 1000, padding: 20,
    }}>
      <div style={{
        width: '100%', maxWidth: 680, background: 'var(--bg-panel)',
        borderRadius: 16, padding: 20, border: '1px solid var(--border)',
        display: 'flex', flexDirection: 'column', gap: 14,
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <strong style={{ fontSize: 16 }}>TriIn Call</strong>
          <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>{status}</span>
        </div>

        {/* Dedicated audio output for reliable sound */}
        <audio ref={remoteAudioRef} autoPlay playsInline style={{ display: 'none' }} />

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <video ref={remoteVideoRef} autoPlay muted playsInline style={{
            width: '100%', height: 240, background: '#111', borderRadius: 10, objectFit: 'cover',
          }} />
          <video ref={localVideoRef} autoPlay muted playsInline style={{
            width: '100%', height: 240, background: '#222', borderRadius: 10, objectFit: 'cover',
          }} />
        </div>

        <div style={{ display: 'flex', justifyContent: 'center', gap: 12 }}>
          {!answered ? (
            <button onClick={handleAccept} style={callBtn('#22c55e')}>
              <Phone size={18} /> Accept
            </button>
          ) : (
            <>
              <button onClick={toggleMic} style={callBtn(micOn ? 'var(--primary)' : '#64748b')}>
                {micOn ? <Mic size={18} /> : <MicOff size={18} />}
              </button>
              {mode === 'video' && (
                <button onClick={toggleCam} style={callBtn(camOn ? 'var(--primary)' : '#64748b')}>
                  {camOn ? <Video size={18} /> : <VideoOff size={18} />}
                </button>
              )}
            </>
          )}
          <button onClick={handleEnd} style={callBtn('#ef4444')}>
            <PhoneOff size={18} /> End
          </button>
        </div>
      </div>
    </div>
  );
}

const callBtn = (bg) => ({
  background: bg, color: '#fff', border: 'none', borderRadius: 99,
  padding: '10px 18px', fontWeight: 700, cursor: 'pointer',
  display: 'inline-flex', alignItems: 'center', gap: 6,
});
