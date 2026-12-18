import React, { useEffect, useRef, useState } from 'react';
import { call, socket } from '../net';

const rtcConfig = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }] };

export default function VoiceChat({ enabled, toast }) {
  const [active, setActive] = useState(false);
  const [status, setStatus] = useState('Voice chat off');
  const [muted, setMuted] = useState(false);
  const [remoteStreams, setRemoteStreams] = useState({});
  const peers = useRef(new Map());
  const pendingCandidates = useRef(new Map());
  const localStream = useRef(null);
  const activeRef = useRef(false);

  useEffect(() => { activeRef.current = active; }, [active]);

  const closeAll = () => {
    peers.current.forEach((pc) => pc.close());
    peers.current.clear();
    pendingCandidates.current.clear();
    if (localStream.current) localStream.current.getTracks().forEach((track) => track.stop());
    localStream.current = null;
    setRemoteStreams({});
  };

  const createPeer = (peerId, initiator) => {
    if (!peerId || peerId === socket.id || peers.current.has(peerId) || !localStream.current) return peers.current.get(peerId);
    const pc = new RTCPeerConnection(rtcConfig);
    peers.current.set(peerId, pc);
    localStream.current.getTracks().forEach((track) => pc.addTrack(track, localStream.current));
    pc.onicecandidate = (event) => {
      if (event.candidate) socket.emit('voice:signal', { target: peerId, signal: { candidate: event.candidate } });
    };
    pc.ontrack = (event) => {
      const stream = event.streams && event.streams[0];
      if (stream) setRemoteStreams((old) => ({ ...old, [peerId]: stream }));
    };
    pc.onconnectionstatechange = () => {
      if (['failed', 'closed', 'disconnected'].includes(pc.connectionState)) {
        pc.close(); peers.current.delete(peerId);
        setRemoteStreams((old) => { const next = { ...old }; delete next[peerId]; return next; });
      }
    };
    if (initiator) pc.createOffer().then((offer) => pc.setLocalDescription(offer)).then(() => {
      socket.emit('voice:signal', { target: peerId, signal: { description: pc.localDescription } });
    }).catch(() => setStatus('Could not start call'));
    return pc;
  };

  useEffect(() => {
    if (!enabled) return undefined;
    const peerJoined = ({ peerId }) => { if (activeRef.current && peerId !== socket.id) createPeer(peerId, false); };
    const peerLeft = ({ peerId }) => {
      const pc = peers.current.get(peerId); if (pc) pc.close(); peers.current.delete(peerId);
      setRemoteStreams((old) => { const next = { ...old }; delete next[peerId]; return next; });
    };
    const signal = async ({ from, signal: data }) => {
      if (!activeRef.current || !from) return;
      const pc = createPeer(from, false);
      if (!pc) return;
      try {
        if (data.description) {
          await pc.setRemoteDescription(data.description);
          const queued = pendingCandidates.current.get(from) || [];
          pendingCandidates.current.delete(from);
          for (const candidate of queued) await pc.addIceCandidate(candidate);
          if (data.description.type === 'offer') {
            const answer = await pc.createAnswer(); await pc.setLocalDescription(answer);
            socket.emit('voice:signal', { target: from, signal: { description: pc.localDescription } });
          }
        } else if (data.candidate) {
          if (pc.remoteDescription) await pc.addIceCandidate(data.candidate);
          else pendingCandidates.current.set(from, [...(pendingCandidates.current.get(from) || []), data.candidate]);
        }
      } catch { setStatus('Voice connection interrupted'); }
    };
    socket.on('voice:peer-joined', peerJoined);
    socket.on('voice:peer-left', peerLeft);
    socket.on('voice:signal', signal);
    return () => {
      socket.off('voice:peer-joined', peerJoined); socket.off('voice:peer-left', peerLeft); socket.off('voice:signal', signal);
    };
  }, [enabled]);

  useEffect(() => () => { socket.emit('voice:leave'); closeAll(); }, []);

  const start = async () => {
    if (active) {
      socket.emit('voice:leave'); closeAll(); setActive(false); setMuted(false); setStatus('Voice chat off'); return;
    }
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('Microphone is not available in this browser');
      setStatus('Requesting microphone…');
      localStream.current = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true }, video: false });
      const result = await call('voice:join');
      setActive(true); activeRef.current = true; setStatus('Microphone on');
      (result.peers || []).forEach((peerId) => createPeer(peerId, true));
    } catch (e) {
      closeAll(); setActive(false); activeRef.current = false; setStatus('Voice chat off');
      toast(e.name === 'NotAllowedError' ? 'Please allow microphone access in Chrome.' : e.message || 'Could not start voice chat');
    }
  };

  const toggleMute = () => {
    const next = !muted; setMuted(next);
    localStream.current?.getAudioTracks().forEach((track) => { track.enabled = !next; });
    setStatus(next ? 'Microphone muted' : 'Microphone on');
  };

  if (!enabled) return null;
  return <div className="voice-chat-control">
    <button type="button" className={`icon-btn voice-toggle ${active ? 'voice-active' : ''}`} onClick={start} title={active ? 'Leave voice chat' : 'Join voice chat'} aria-label={active ? 'Leave voice chat' : 'Join voice chat'}>{active ? '🎤' : '🎙️'}</button>
    {active && <button type="button" className="icon-btn voice-mute" onClick={toggleMute} title={muted ? 'Unmute microphone' : 'Mute microphone'}>{muted ? '🔇' : '🔊'}</button>}
    <span className="voice-status" aria-live="polite">{status}{active && Object.keys(remoteStreams).length > 0 ? ` · ${Object.keys(remoteStreams).length} connected` : ''}</span>
    {Object.entries(remoteStreams).map(([id, stream]) => <audio key={id} autoPlay playsInline ref={(el) => { if (el && el.srcObject !== stream) el.srcObject = stream; }} />)}
  </div>;
}
