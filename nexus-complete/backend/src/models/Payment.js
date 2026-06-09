const mongoose = require('mongoose');

// Wallet Model
const walletSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    unique: true
  },
  balance: {
    type: Number,
    default: 0,
    min: [0, 'Balance cannot be negative']
  },
  currency: { type: String, default: 'USD' },
  stripeCustomerId: { type: String },
  isActive: { type: Boolean, default: true }
}, { timestamps: true });

const Wallet = mongoose.model('Wallet', walletSchema);

// Transaction Model
const transactionSchema = new mongoose.Schema({
  type: {
    type: String,
    enum: ['deposit', 'withdraw', 'transfer_sent', 'transfer_received'],
    required: true
  },
  amount: {
    type: Number,
    required: true,
    min: [0.01, 'Amount must be positive']
  },
  currency: { type: String, default: 'USD' },

  fromUser: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  toUser: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  wallet: { type: mongoose.Schema.Types.ObjectId, ref: 'Wallet' },

  status: {
    type: String,
    enum: ['pending', 'completed', 'failed', 'cancelled'],
    default: 'pending'
  },

  description: { type: String, maxlength: 500 },
  reference: { type: String }, // Stripe PaymentIntent ID or internal reference

  // Stripe data
  stripePaymentIntentId: { type: String },
  stripeChargeId: { type: String },
  stripeTransferId: { type: String },

  // Balance snapshots
  balanceBefore: { type: Number },
  balanceAfter: { type: Number },

  metadata: { type: mongoose.Schema.Types.Mixed },
  failureReason: { type: String },

}, { timestamps: true });

transactionSchema.index({ fromUser: 1, createdAt: -1 });
transactionSchema.index({ toUser: 1, createdAt: -1 });
transactionSchema.index({ wallet: 1, createdAt: -1 });
transactionSchema.index({ stripePaymentIntentId: 1 });

const Transaction = mongoose.model('Transaction', transactionSchema);

module.exports = { Wallet, Transaction };
