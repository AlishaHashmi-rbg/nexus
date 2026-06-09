const mongoose = require('mongoose');

const meetingSchema = new mongoose.Schema({
  title: {
    type: String,
    required: [true, 'Meeting title is required'],
    trim: true,
    maxlength: 200
  },
  description: { type: String, maxlength: 1000 },
  organizer: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  attendees: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }],
  startTime: {
    type: Date,
    required: [true, 'Start time is required']
  },
  endTime: {
    type: Date,
    required: [true, 'End time is required']
  },
  status: {
    type: String,
    enum: ['pending', 'accepted', 'rejected', 'cancelled', 'completed'],
    default: 'pending'
  },
  meetingType: {
    type: String,
    enum: ['video', 'in-person', 'phone'],
    default: 'video'
  },
  location: { type: String }, // For in-person meetings
  roomId: { type: String },   // For video calls
  notes: { type: String, maxlength: 2000 },
  calendarEventId: { type: String }, // For calendar sync
}, { timestamps: true });

// Index for conflict detection
meetingSchema.index({ organizer: 1, startTime: 1, endTime: 1 });
meetingSchema.index({ attendees: 1, startTime: 1, endTime: 1 });

module.exports = mongoose.model('Meeting', meetingSchema);
