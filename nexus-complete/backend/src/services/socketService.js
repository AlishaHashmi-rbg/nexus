const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { Message, Conversation } = require('../models/Message');

const setupSocket = (io) => {
  // Authenticate socket connections
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth.token || socket.handshake.query.token;
      if (!token) return next(new Error('Authentication required'));

      const decoded = jwt.verify(token, process.env.JWT_ACCESS_SECRET || 'access_secret');
      const user = await User.findById(decoded.id);
      if (!user) return next(new Error('User not found'));

      socket.userId = user._id.toString();
      socket.userRole = user.role;
      socket.userName = user.name;
      next();
    } catch (err) {
      next(new Error('Invalid token'));
    }
  });

  // Track online users: userId -> socketId
  const onlineUsers = new Map();
  // Track video rooms: roomId -> Set of userIds
  const videoRooms = new Map();

  io.on('connection', async (socket) => {
    console.log(`🔌 User connected: ${socket.userName} (${socket.userId})`);

    onlineUsers.set(socket.userId, socket.id);

    // Update user online status
    await User.findByIdAndUpdate(socket.userId, { isOnline: true });

    // Broadcast online status
    socket.broadcast.emit('user:online', { userId: socket.userId });

    // ─── CHAT EVENTS ──────────────────────────────────────────────
    socket.on('chat:join', (conversationId) => {
      socket.join(`chat:${conversationId}`);
    });

    socket.on('chat:leave', (conversationId) => {
      socket.leave(`chat:${conversationId}`);
    });

    socket.on('chat:message', async ({ conversationId, content }) => {
      try {
        const convo = await Conversation.findOne({
          _id: conversationId,
          participants: socket.userId
        });
        if (!convo) return;

        const message = await Message.create({
          conversation: conversationId,
          sender: socket.userId,
          content
        });
        await message.populate('sender', 'name avatarUrl');

        convo.lastMessage = message._id;
        convo.lastMessageAt = new Date();
        await convo.save();

        // Broadcast to everyone in the conversation room
        io.to(`chat:${conversationId}`).emit('chat:message', message);
      } catch (err) {
        socket.emit('chat:error', { message: err.message });
      }
    });

    socket.on('chat:typing', ({ conversationId, isTyping }) => {
      socket.to(`chat:${conversationId}`).emit('chat:typing', {
        userId: socket.userId,
        userName: socket.userName,
        isTyping
      });
    });

    // ─── VIDEO CALL EVENTS (WebRTC Signaling) ─────────────────────
    socket.on('video:join-room', ({ roomId }) => {
      socket.join(`video:${roomId}`);

      if (!videoRooms.has(roomId)) videoRooms.set(roomId, new Set());
      videoRooms.get(roomId).add(socket.userId);

      // Notify others in the room
      socket.to(`video:${roomId}`).emit('video:user-joined', {
        userId: socket.userId,
        userName: socket.userName,
        socketId: socket.id
      });

      // Send existing participants to new joiner
      const participants = [...(videoRooms.get(roomId) || [])].filter(id => id !== socket.userId);
      socket.emit('video:existing-participants', participants);

      console.log(`🎥 ${socket.userName} joined video room ${roomId}`);
    });

    socket.on('video:offer', ({ targetSocketId, offer, roomId }) => {
      io.to(targetSocketId).emit('video:offer', {
        offer,
        fromSocketId: socket.id,
        fromUserId: socket.userId,
        fromUserName: socket.userName
      });
    });

    socket.on('video:answer', ({ targetSocketId, answer }) => {
      io.to(targetSocketId).emit('video:answer', {
        answer,
        fromSocketId: socket.id
      });
    });

    socket.on('video:ice-candidate', ({ targetSocketId, candidate }) => {
      io.to(targetSocketId).emit('video:ice-candidate', {
        candidate,
        fromSocketId: socket.id
      });
    });

    socket.on('video:leave-room', ({ roomId }) => {
      socket.leave(`video:${roomId}`);
      if (videoRooms.has(roomId)) {
        videoRooms.get(roomId).delete(socket.userId);
        if (videoRooms.get(roomId).size === 0) videoRooms.delete(roomId);
      }
      socket.to(`video:${roomId}`).emit('video:user-left', {
        userId: socket.userId,
        socketId: socket.id
      });
    });

    socket.on('video:toggle-audio', ({ roomId, enabled }) => {
      socket.to(`video:${roomId}`).emit('video:audio-toggled', {
        userId: socket.userId,
        enabled
      });
    });

    socket.on('video:toggle-video', ({ roomId, enabled }) => {
      socket.to(`video:${roomId}`).emit('video:video-toggled', {
        userId: socket.userId,
        enabled
      });
    });

    socket.on('video:screen-share', ({ roomId, sharing }) => {
      socket.to(`video:${roomId}`).emit('video:screen-sharing', {
        userId: socket.userId,
        sharing
      });
    });

    socket.on('video:in-call-message', ({ roomId, message }) => {
      socket.to(`video:${roomId}`).emit('video:in-call-message', {
        userId: socket.userId,
        userName: socket.userName,
        message,
        timestamp: new Date()
      });
    });

    // ─── NOTIFICATIONS ────────────────────────────────────────────
    socket.on('notification:send', ({ toUserId, notification }) => {
      const targetSocket = onlineUsers.get(toUserId);
      if (targetSocket) {
        io.to(targetSocket).emit('notification:receive', notification);
      }
    });

    // ─── DISCONNECT ───────────────────────────────────────────────
    socket.on('disconnect', async () => {
      console.log(`🔌 User disconnected: ${socket.userName}`);
      onlineUsers.delete(socket.userId);

      // Remove from all video rooms
      videoRooms.forEach((members, roomId) => {
        if (members.has(socket.userId)) {
          members.delete(socket.userId);
          socket.to(`video:${roomId}`).emit('video:user-left', {
            userId: socket.userId,
            socketId: socket.id
          });
        }
      });

      await User.findByIdAndUpdate(socket.userId, { isOnline: false });
      socket.broadcast.emit('user:offline', { userId: socket.userId });
    });
  });

  return io;
};

module.exports = setupSocket;
