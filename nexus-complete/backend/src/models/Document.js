const mongoose = require('mongoose');

const signatureSchema = new mongoose.Schema({
  signedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  signatureData: { type: String, required: true }, // base64 signature image
  signedAt: { type: Date, default: Date.now },
  ipAddress: { type: String },
  userAgent: { type: String }
});

const versionSchema = new mongoose.Schema({
  version: { type: Number, required: true },
  fileUrl: { type: String, required: true },
  fileSize: { type: Number },
  uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  uploadedAt: { type: Date, default: Date.now },
  comment: { type: String }
});

const documentSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Document name is required'],
    trim: true,
    maxlength: 255
  },
  originalName: { type: String },
  mimeType: { type: String },
  fileSize: { type: Number },
  fileUrl: { type: String, required: true },
  fileKey: { type: String }, // S3 key or local path

  uploadedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },

  status: {
    type: String,
    enum: ['draft', 'pending_review', 'approved', 'rejected', 'signed'],
    default: 'draft'
  },

  documentType: {
    type: String,
    enum: ['pitch_deck', 'financial', 'legal', 'nda', 'term_sheet', 'business_plan', 'other'],
    default: 'other'
  },

  sharedWith: [{
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    permission: { type: String, enum: ['view', 'sign', 'edit'], default: 'view' },
    sharedAt: { type: Date, default: Date.now }
  }],

  signatures: [signatureSchema],
  versions: [versionSchema],
  currentVersion: { type: Number, default: 1 },

  tags: [{ type: String }],
  description: { type: String, maxlength: 1000 },
  isPublic: { type: Boolean, default: false },

}, { timestamps: true });

documentSchema.index({ uploadedBy: 1 });
documentSchema.index({ 'sharedWith.user': 1 });

module.exports = mongoose.model('Document', documentSchema);
