const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Name is required'],
    trim: true,
    minlength: 2,
    maxlength: 100
  },
  email: {
    type: String,
    required: [true, 'Email is required'],
    unique: true,
    lowercase: true,
    trim: true,
    match: [/^\S+@\S+\.\S+$/, 'Invalid email format']
  },
  password: {
    type: String,
    required: [true, 'Password is required'],
    minlength: 6,
    select: false
  },
  role: {
    type: String,
    enum: ['entrepreneur', 'investor'],
    required: true
  },
  avatarUrl: {
    type: String,
    default: function() {
      return `https://ui-avatars.com/api/?name=${encodeURIComponent(this.name)}&background=6366f1&color=fff`;
    }
  },
  bio: { type: String, default: '', maxlength: 1000 },
  isOnline: { type: Boolean, default: false },
  location: { type: String, default: '' },

  // 2FA
  twoFactorEnabled: { type: Boolean, default: false },
  twoFactorOTP: { type: String, select: false },
  twoFactorOTPExpires: { type: Date, select: false },

  // Refresh tokens
  refreshTokens: [{ type: String, select: false }],

  // Password reset
  passwordResetToken: { type: String, select: false },
  passwordResetExpires: { type: Date, select: false },

  // Entrepreneur-specific fields
  startupName: { type: String },
  pitchSummary: { type: String, maxlength: 2000 },
  fundingNeeded: { type: String },
  industry: { type: String },
  foundedYear: { type: Number },
  teamSize: { type: Number },
  websiteUrl: { type: String },
  linkedinUrl: { type: String },

  // Investor-specific fields
  investmentInterests: [{ type: String }],
  investmentStage: [{ type: String }],
  portfolioCompanies: [{ type: String }],
  totalInvestments: { type: Number, default: 0 },
  minimumInvestment: { type: String },
  maximumInvestment: { type: String },
  preferredIndustries: [{ type: String }],

}, { timestamps: true });

// Hash password before saving
userSchema.pre('save', async function(next) {
  if (!this.isModified('password')) return next();
  this.password = await bcrypt.hash(this.password, 12);
  next();
});

// Compare password
userSchema.methods.comparePassword = async function(candidatePassword) {
  return bcrypt.compare(candidatePassword, this.password);
};

// Remove sensitive fields from JSON output
userSchema.methods.toJSON = function() {
  const obj = this.toObject();
  delete obj.password;
  delete obj.refreshTokens;
  delete obj.twoFactorOTP;
  delete obj.twoFactorOTPExpires;
  delete obj.passwordResetToken;
  delete obj.passwordResetExpires;
  return obj;
};

module.exports = mongoose.model('User', userSchema);
