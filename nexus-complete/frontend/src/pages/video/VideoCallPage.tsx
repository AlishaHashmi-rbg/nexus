import React, { useEffect, useRef, useState, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Mic, MicOff, Video, VideoOff, Monitor, PhoneOff,
  MessageSquare, Send, X, Users
} from 'lucide-react';
import { useSocket } from '../../hooks/useSocket';
import { useAuth } from '../../context/AuthContext';

interface ChatMsg { userName: string; message: string; timestamp: Date; self: boolean; }
interface Peer { socketId: string; userId: string; userName: string; stream?: MediaStream; }

export const VideoCallPage: React.FC = () => {
  const { roomId } = useParams<{ roomId: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { socket, emit, on, isConnected } = useSocket();

  const localVideoRef = useRef<HTMLVideoElement>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const peerConnections = useRef<Map<string, RTCPeerConnection>>(new Map());
  const remoteVideosRef = useRef<Map<string, HTMLVideoElement>>(new Map());

  const [peers, setPeers] = useState<Peer[]>([]);
  const [isAudioOn, setIsAudioOn] = useState(true);
  const [isVideoOn, setIsVideoOn] = useState(true);
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [chatMessages, setChatMessages] = useState<ChatMsg[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [isJoined, setIsJoined] = useState(false);
  const [error, setError] = useState('');

  const ICE_SERVERS = {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' }
    ]
  };

  const createPeerConnection = useCallback((targetSocketId: string, targetUserId: string, targetUserName: string) => {
    const pc = new RTCPeerConnection(ICE_SERVERS);

    // Add local tracks
    localStreamRef.current?.getTracks().forEach(track => {
      pc.addTrack(track, localStreamRef.current!);
    });

    // ICE candidate
    pc.onicecandidate = (e) => {
      if (e.candidate) {
        emit('video:ice-candidate', { targetSocketId, candidate: e.candidate });
      }
    };

    // Remote stream
    pc.ontrack = (e) => {
      const [stream] = e.streams;
      const videoEl = remoteVideosRef.current.get(targetSocketId);
      if (videoEl) videoEl.srcObject = stream;
      setPeers(prev => prev.map(p => p.socketId === targetSocketId ? { ...p, stream } : p));
    };

    peerConnections.current.set(targetSocketId, pc);
    return pc;
  }, [emit]);

  const joinRoom = useCallback(async () => {
    if (!roomId) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      localStreamRef.current = stream;
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = stream;
      }
      emit('video:join-room', { roomId });
      setIsJoined(true);
    } catch (err) {
      setError('Camera/microphone access denied. Please allow permissions and retry.');
    }
  }, [roomId, emit]);

  useEffect(() => {
    if (!isConnected || !roomId) return;

    const cleanups: (() => void)[] = [];

    cleanups.push(on('video:existing-participants', (participants: any) => {
      // Will receive offers from existing participants
    }) as () => void);

    cleanups.push(on('video:user-joined', async ({ socketId, userId, userName }: any) => {
      setPeers(prev => [...prev.filter(p => p.socketId !== socketId), { socketId, userId, userName }]);

      const pc = createPeerConnection(socketId, userId, userName);
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      emit('video:offer', { targetSocketId: socketId, offer, roomId });
    }) as () => void);

    cleanups.push(on('video:offer', async ({ offer, fromSocketId, fromUserId, fromUserName }: any) => {
      const pc = createPeerConnection(fromSocketId, fromUserId, fromUserName);
      setPeers(prev => [...prev.filter(p => p.socketId !== fromSocketId), { socketId: fromSocketId, userId: fromUserId, userName: fromUserName }]);

      await pc.setRemoteDescription(new RTCSessionDescription(offer));
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      emit('video:answer', { targetSocketId: fromSocketId, answer });
    }) as () => void);

    cleanups.push(on('video:answer', async ({ answer, fromSocketId }: any) => {
      const pc = peerConnections.current.get(fromSocketId);
      if (pc) await pc.setRemoteDescription(new RTCSessionDescription(answer));
    }) as () => void);

    cleanups.push(on('video:ice-candidate', async ({ candidate, fromSocketId }: any) => {
      const pc = peerConnections.current.get(fromSocketId);
      if (pc) await pc.addIceCandidate(new RTCIceCandidate(candidate));
    }) as () => void);

    cleanups.push(on('video:user-left', ({ socketId }: any) => {
      const pc = peerConnections.current.get(socketId);
      if (pc) { pc.close(); peerConnections.current.delete(socketId); }
      setPeers(prev => prev.filter(p => p.socketId !== socketId));
    }) as () => void);

    cleanups.push(on('video:in-call-message', ({ userName, message, timestamp }: any) => {
      setChatMessages(prev => [...prev, { userName, message, timestamp: new Date(timestamp), self: false }]);
    }) as () => void);

    joinRoom();

    return () => {
      cleanups.forEach(c => c());
      emit('video:leave-room', { roomId });
      localStreamRef.current?.getTracks().forEach(t => t.stop());
      peerConnections.current.forEach(pc => pc.close());
      peerConnections.current.clear();
    };
  }, [isConnected, roomId]);

  const toggleAudio = () => {
    const track = localStreamRef.current?.getAudioTracks()[0];
    if (track) {
      track.enabled = !track.enabled;
      setIsAudioOn(track.enabled);
      emit('video:toggle-audio', { roomId, enabled: track.enabled });
    }
  };

  const toggleVideo = () => {
    const track = localStreamRef.current?.getVideoTracks()[0];
    if (track) {
      track.enabled = !track.enabled;
      setIsVideoOn(track.enabled);
      emit('video:toggle-video', { roomId, enabled: track.enabled });
    }
  };

  const toggleScreenShare = async () => {
    if (!isScreenSharing) {
      try {
        const screenStream = await (navigator.mediaDevices as any).getDisplayMedia({ video: true });
        const screenTrack = screenStream.getVideoTracks()[0];

        // Replace video track in all peer connections
        peerConnections.current.forEach(pc => {
          const sender = pc.getSenders().find(s => s.track?.kind === 'video');
          if (sender) sender.replaceTrack(screenTrack);
        });

        if (localVideoRef.current) localVideoRef.current.srcObject = screenStream;
        screenTrack.onended = toggleScreenShare;
        setIsScreenSharing(true);
        emit('video:screen-share', { roomId, sharing: true });
      } catch {}
    } else {
      const videoTrack = localStreamRef.current?.getVideoTracks()[0];
      if (videoTrack) {
        peerConnections.current.forEach(pc => {
          const sender = pc.getSenders().find(s => s.track?.kind === 'video');
          if (sender) sender.replaceTrack(videoTrack);
        });
      }
      if (localVideoRef.current) localVideoRef.current.srcObject = localStreamRef.current;
      setIsScreenSharing(false);
      emit('video:screen-share', { roomId, sharing: false });
    }
  };

  const sendChatMessage = () => {
    if (!chatInput.trim()) return;
    emit('video:in-call-message', { roomId, message: chatInput });
    setChatMessages(prev => [...prev, {
      userName: user?.name || 'You',
      message: chatInput,
      timestamp: new Date(),
      self: true
    }]);
    setChatInput('');
  };

  const endCall = () => {
    emit('video:leave-room', { roomId });
    localStreamRef.current?.getTracks().forEach(t => t.stop());
    navigate(-1);
  };

  if (error) {
    return (
      <div className="flex items-center justify-center h-screen bg-gray-900 text-white">
        <div className="text-center p-8 bg-gray-800 rounded-2xl max-w-md">
          <VideoOff size={48} className="mx-auto mb-4 text-red-400" />
          <p className="text-lg mb-4">{error}</p>
          <button onClick={() => navigate(-1)} className="bg-primary-600 text-white px-6 py-2 rounded-xl">
            Go Back
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="h-screen bg-gray-900 flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between px-6 py-3 bg-gray-800 border-b border-gray-700">
        <div className="flex items-center gap-3">
          <div className="w-2 h-2 bg-green-400 rounded-full animate-pulse" />
          <span className="text-white font-medium">Room: {roomId?.slice(0, 8)}...</span>
          <span className="text-gray-400 text-sm flex items-center gap-1">
            <Users size={14} /> {peers.length + 1} participant{peers.length !== 0 ? 's' : ''}
          </span>
        </div>
        <button onClick={() => setIsChatOpen(v => !v)} className="text-gray-400 hover:text-white transition">
          <MessageSquare size={20} />
        </button>
      </div>

      {/* Video Grid */}
      <div className="flex-1 flex gap-2 p-4 overflow-hidden">
        {/* Main video area */}
        <div className={`flex-1 grid ${peers.length === 0 ? 'grid-cols-1' : peers.length === 1 ? 'grid-cols-2' : 'grid-cols-2'} gap-2`}>
          {/* Local video */}
          <div className="relative bg-gray-800 rounded-xl overflow-hidden">
            <video
              ref={localVideoRef}
              autoPlay
              muted
              playsInline
              className="w-full h-full object-cover"
            />
            <div className="absolute bottom-3 left-3 bg-black/50 text-white text-xs px-2 py-1 rounded-lg">
              {user?.name} (You)
            </div>
            {!isVideoOn && (
              <div className="absolute inset-0 flex items-center justify-center bg-gray-800">
                <VideoOff className="text-gray-400" size={40} />
              </div>
            )}
          </div>

          {/* Remote videos */}
          {peers.map(peer => (
            <div key={peer.socketId} className="relative bg-gray-800 rounded-xl overflow-hidden">
              <video
                autoPlay
                playsInline
                ref={el => { if (el) remoteVideosRef.current.set(peer.socketId, el); }}
                className="w-full h-full object-cover"
              />
              <div className="absolute bottom-3 left-3 bg-black/50 text-white text-xs px-2 py-1 rounded-lg">
                {peer.userName}
              </div>
            </div>
          ))}
        </div>

        {/* Chat sidebar */}
        {isChatOpen && (
          <div className="w-72 bg-gray-800 rounded-xl flex flex-col">
            <div className="flex items-center justify-between p-3 border-b border-gray-700">
              <span className="text-white font-medium text-sm">In-Call Chat</span>
              <button onClick={() => setIsChatOpen(false)} className="text-gray-400 hover:text-white">
                <X size={16} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              {chatMessages.length === 0 && (
                <p className="text-gray-500 text-xs text-center mt-4">No messages yet...</p>
              )}
              {chatMessages.map((msg, i) => (
                <div key={i} className={`${msg.self ? 'text-right' : 'text-left'}`}>
                  <span className="text-gray-400 text-xs">{msg.userName}</span>
                  <div className={`inline-block mt-0.5 px-3 py-1.5 rounded-xl text-sm ${
                    msg.self ? 'bg-primary-600 text-white' : 'bg-gray-700 text-gray-100'
                  }`}>
                    {msg.message}
                  </div>
                </div>
              ))}
            </div>
            <div className="p-3 border-t border-gray-700 flex gap-2">
              <input
                value={chatInput}
                onChange={e => setChatInput(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && sendChatMessage()}
                placeholder="Type a message..."
                className="flex-1 bg-gray-700 text-white text-sm rounded-lg px-3 py-1.5 outline-none"
              />
              <button onClick={sendChatMessage} className="text-primary-400 hover:text-primary-300">
                <Send size={16} />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Controls */}
      <div className="flex items-center justify-center gap-4 p-4 bg-gray-800 border-t border-gray-700">
        <button
          onClick={toggleAudio}
          className={`w-12 h-12 rounded-full flex items-center justify-center transition ${
            isAudioOn ? 'bg-gray-700 hover:bg-gray-600 text-white' : 'bg-red-600 hover:bg-red-700 text-white'
          }`}
          title={isAudioOn ? 'Mute' : 'Unmute'}
        >
          {isAudioOn ? <Mic size={20} /> : <MicOff size={20} />}
        </button>

        <button
          onClick={toggleVideo}
          className={`w-12 h-12 rounded-full flex items-center justify-center transition ${
            isVideoOn ? 'bg-gray-700 hover:bg-gray-600 text-white' : 'bg-red-600 hover:bg-red-700 text-white'
          }`}
          title={isVideoOn ? 'Stop Video' : 'Start Video'}
        >
          {isVideoOn ? <Video size={20} /> : <VideoOff size={20} />}
        </button>

        <button
          onClick={toggleScreenShare}
          className={`w-12 h-12 rounded-full flex items-center justify-center transition ${
            isScreenSharing ? 'bg-primary-600 hover:bg-primary-700 text-white' : 'bg-gray-700 hover:bg-gray-600 text-white'
          }`}
          title={isScreenSharing ? 'Stop Sharing' : 'Share Screen'}
        >
          <Monitor size={20} />
        </button>

        <button
          onClick={endCall}
          className="w-14 h-12 rounded-full bg-red-600 hover:bg-red-700 text-white flex items-center justify-center transition"
          title="End Call"
        >
          <PhoneOff size={22} />
        </button>
      </div>
    </div>
  );
};
