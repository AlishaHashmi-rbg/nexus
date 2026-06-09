const Meeting = require('../models/Meeting');
const { v4: uuidv4 } = require('uuid');

// Check for scheduling conflicts
const hasConflict = async (userId, startTime, endTime, excludeId = null) => {
  const query = {
    $or: [{ organizer: userId }, { attendees: userId }],
    status: { $in: ['pending', 'accepted'] },
    $or: [
      { startTime: { $lt: endTime }, endTime: { $gt: startTime } }
    ]
  };
  if (excludeId) query._id = { $ne: excludeId };
  const conflict = await Meeting.findOne(query);
  return !!conflict;
};

// Schedule a meeting
exports.scheduleMeeting = async (req, res) => {
  try {
    const { title, description, attendeeIds, startTime, endTime, meetingType, location, notes } = req.body;

    const start = new Date(startTime);
    const end = new Date(endTime);

    if (end <= start) {
      return res.status(400).json({ success: false, message: 'End time must be after start time' });
    }
    if (start < new Date()) {
      return res.status(400).json({ success: false, message: 'Cannot schedule meetings in the past' });
    }

    // Conflict detection for organizer
    const conflict = await hasConflict(req.user.id, start, end);
    if (conflict) {
      return res.status(409).json({ success: false, message: 'You have a scheduling conflict at this time' });
    }

    const meeting = await Meeting.create({
      title,
      description,
      organizer: req.user.id,
      attendees: attendeeIds || [],
      startTime: start,
      endTime: end,
      meetingType: meetingType || 'video',
      location,
      notes,
      roomId: uuidv4()
    });

    await meeting.populate('organizer attendees', 'name email avatarUrl role');

    res.status(201).json({ success: true, message: 'Meeting scheduled successfully', data: meeting });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// Get my meetings
exports.getMyMeetings = async (req, res) => {
  try {
    const { status, upcoming } = req.query;
    const query = {
      $or: [{ organizer: req.user.id }, { attendees: req.user.id }]
    };

    if (status) query.status = status;
    if (upcoming === 'true') query.startTime = { $gte: new Date() };

    const meetings = await Meeting.find(query)
      .populate('organizer attendees', 'name email avatarUrl role')
      .sort({ startTime: 1 });

    res.json({ success: true, data: meetings });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// Get meeting by ID
exports.getMeetingById = async (req, res) => {
  try {
    const meeting = await Meeting.findById(req.params.id)
      .populate('organizer attendees', 'name email avatarUrl role');

    if (!meeting) {
      return res.status(404).json({ success: false, message: 'Meeting not found' });
    }

    const isParticipant =
      meeting.organizer._id.toString() === req.user.id ||
      meeting.attendees.some(a => a._id.toString() === req.user.id);

    if (!isParticipant) {
      return res.status(403).json({ success: false, message: 'Access denied' });
    }

    res.json({ success: true, data: meeting });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// Accept meeting
exports.acceptMeeting = async (req, res) => {
  try {
    const meeting = await Meeting.findById(req.params.id);
    if (!meeting) return res.status(404).json({ success: false, message: 'Meeting not found' });

    const isAttendee = meeting.attendees.some(a => a.toString() === req.user.id);
    if (!isAttendee) return res.status(403).json({ success: false, message: 'Not an attendee' });

    // Check conflict for attendee
    const conflict = await hasConflict(req.user.id, meeting.startTime, meeting.endTime, meeting._id);
    if (conflict) {
      return res.status(409).json({ success: false, message: 'You have a scheduling conflict at this time' });
    }

    meeting.status = 'accepted';
    await meeting.save();
    await meeting.populate('organizer attendees', 'name email avatarUrl role');

    res.json({ success: true, message: 'Meeting accepted', data: meeting });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// Reject meeting
exports.rejectMeeting = async (req, res) => {
  try {
    const meeting = await Meeting.findById(req.params.id);
    if (!meeting) return res.status(404).json({ success: false, message: 'Meeting not found' });

    meeting.status = 'rejected';
    await meeting.save();

    res.json({ success: true, message: 'Meeting rejected' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// Cancel meeting
exports.cancelMeeting = async (req, res) => {
  try {
    const meeting = await Meeting.findById(req.params.id);
    if (!meeting) return res.status(404).json({ success: false, message: 'Meeting not found' });

    if (meeting.organizer.toString() !== req.user.id) {
      return res.status(403).json({ success: false, message: 'Only the organizer can cancel' });
    }

    meeting.status = 'cancelled';
    await meeting.save();

    res.json({ success: true, message: 'Meeting cancelled' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// Update meeting
exports.updateMeeting = async (req, res) => {
  try {
    const meeting = await Meeting.findById(req.params.id);
    if (!meeting) return res.status(404).json({ success: false, message: 'Meeting not found' });

    if (meeting.organizer.toString() !== req.user.id) {
      return res.status(403).json({ success: false, message: 'Only the organizer can update' });
    }

    const allowed = ['title', 'description', 'startTime', 'endTime', 'location', 'notes', 'attendees'];
    allowed.forEach(f => { if (req.body[f] !== undefined) meeting[f] = req.body[f]; });

    await meeting.save();
    await meeting.populate('organizer attendees', 'name email avatarUrl role');

    res.json({ success: true, message: 'Meeting updated', data: meeting });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// Get calendar events (FullCalendar compatible format)
exports.getCalendarEvents = async (req, res) => {
  try {
    const { start, end } = req.query;
    const query = {
      $or: [{ organizer: req.user.id }, { attendees: req.user.id }],
      status: { $ne: 'cancelled' }
    };

    if (start) query.startTime = { $gte: new Date(start) };
    if (end) query.endTime = { ...(query.endTime || {}), $lte: new Date(end) };

    const meetings = await Meeting.find(query)
      .populate('organizer attendees', 'name email avatarUrl');

    // Convert to FullCalendar event format
    const events = meetings.map(m => ({
      id: m._id,
      title: m.title,
      start: m.startTime,
      end: m.endTime,
      extendedProps: {
        description: m.description,
        status: m.status,
        meetingType: m.meetingType,
        organizer: m.organizer,
        attendees: m.attendees,
        roomId: m.roomId,
        notes: m.notes
      },
      backgroundColor: m.status === 'accepted' ? '#22c55e' :
                       m.status === 'pending' ? '#f59e0b' :
                       m.status === 'rejected' ? '#ef4444' : '#6366f1',
      borderColor: 'transparent'
    }));

    res.json({ success: true, data: events });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
