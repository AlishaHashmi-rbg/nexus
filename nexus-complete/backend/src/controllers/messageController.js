const { Message, Conversation } = require('../models/Message');
const mongoose = require('mongoose');

exports.getConversations = async (req, res) => {
  try {
    const conversations = await Conversation.find({ participants: req.user.id })
      .populate('participants', 'name email avatarUrl isOnline role')
      .populate({ path: 'lastMessage', populate: { path: 'sender', select: 'name' } })
      .sort({ lastMessageAt: -1 });

    res.json({ success: true, data: conversations });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.getOrCreateConversation = async (req, res) => {
  try {
    const { userId } = req.params;

    let convo = await Conversation.findOne({
      participants: { $all: [req.user.id, userId], $size: 2 }
    }).populate('participants', 'name email avatarUrl isOnline role');

    if (!convo) {
      convo = await Conversation.create({ participants: [req.user.id, userId] });
      await convo.populate('participants', 'name email avatarUrl isOnline role');
    }

    res.json({ success: true, data: convo });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.getMessages = async (req, res) => {
  try {
    const { conversationId } = req.params;
    const { page = 1, limit = 50 } = req.query;

    const convo = await Conversation.findOne({
      _id: conversationId,
      participants: req.user.id
    });
    if (!convo) return res.status(403).json({ success: false, message: 'Access denied' });

    const messages = await Message.find({ conversation: conversationId })
      .populate('sender', 'name avatarUrl')
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(parseInt(limit));

    // Mark as read
    await Message.updateMany(
      { conversation: conversationId, sender: { $ne: req.user.id }, isRead: false },
      { isRead: true, readAt: new Date() }
    );

    res.json({ success: true, data: messages.reverse() });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.sendMessage = async (req, res) => {
  try {
    const { conversationId, content } = req.body;

    const convo = await Conversation.findOne({
      _id: conversationId,
      participants: req.user.id
    });
    if (!convo) return res.status(403).json({ success: false, message: 'Access denied' });

    const message = await Message.create({
      conversation: conversationId,
      sender: req.user.id,
      content
    });

    await message.populate('sender', 'name avatarUrl');

    convo.lastMessage = message._id;
    convo.lastMessageAt = new Date();
    await convo.save();

    res.status(201).json({ success: true, data: message });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
