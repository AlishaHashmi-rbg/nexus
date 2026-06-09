const mongoose = require('mongoose');

const collaborationSchema = new mongoose.Schema({
  investor: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  entrepreneur: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  message: {
    type: String,
    required: [true, 'Message is required'],
    maxlength: 2000
  },
  status: {
    type: String,
    enum: ['pending', 'accepted', 'rejected'],
    default: 'pending'
  },
  proposedInvestment: { type: String },
  proposedEquity: { type: String },
  notes: { type: String, maxlength: 1000 },
  respondedAt: { type: Date },
  responseNote: { type: String }
}, { timestamps: true });

module.exports = mongoose.model('Collaboration', collaborationSchema);
