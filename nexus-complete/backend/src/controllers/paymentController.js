const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY || 'sk_test_placeholder');
const mongoose = require('mongoose');
const { Wallet, Transaction } = require('../models/Payment');
const User = require('../models/User');

// Get my wallet
exports.getWallet = async (req, res) => {
  try {
    let wallet = await Wallet.findOne({ user: req.user.id });
    if (!wallet) wallet = await Wallet.create({ user: req.user.id });
    res.json({ success: true, data: wallet });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// Deposit - create Stripe PaymentIntent
exports.deposit = async (req, res) => {
  try {
    const { amount, currency = 'usd' } = req.body;

    if (!amount || amount < 1) {
      return res.status(400).json({ success: false, message: 'Amount must be at least $1' });
    }

    let wallet = await Wallet.findOne({ user: req.user.id });
    if (!wallet) wallet = await Wallet.create({ user: req.user.id });

    // Create Stripe customer if not exists
    let customerId = wallet.stripeCustomerId;
    if (!customerId) {
      const user = await User.findById(req.user.id);
      const customer = await stripe.customers.create({
        email: user.email,
        name: user.name,
        metadata: { userId: req.user.id }
      });
      customerId = customer.id;
      wallet.stripeCustomerId = customerId;
      await wallet.save();
    }

    // Create PaymentIntent
    const paymentIntent = await stripe.paymentIntents.create({
      amount: Math.round(amount * 100), // convert to cents
      currency,
      customer: customerId,
      metadata: { userId: req.user.id, type: 'deposit' },
      description: `Nexus wallet deposit - ${req.user.id}`
    });

    // Create pending transaction
    const transaction = await Transaction.create({
      type: 'deposit',
      amount,
      currency: currency.toUpperCase(),
      toUser: req.user.id,
      wallet: wallet._id,
      status: 'pending',
      description: `Wallet deposit`,
      stripePaymentIntentId: paymentIntent.id,
      balanceBefore: wallet.balance
    });

    res.json({
      success: true,
      data: {
        clientSecret: paymentIntent.client_secret,
        paymentIntentId: paymentIntent.id,
        transactionId: transaction._id,
        amount
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// Confirm deposit (called after successful Stripe payment)
exports.confirmDeposit = async (req, res) => {
  try {
    const { paymentIntentId } = req.body;

    const paymentIntent = await stripe.paymentIntents.retrieve(paymentIntentId);
    if (paymentIntent.status !== 'succeeded') {
      return res.status(400).json({ success: false, message: 'Payment not completed' });
    }

    const session = await mongoose.startSession();
    session.startTransaction();

    try {
      const wallet = await Wallet.findOne({ user: req.user.id }).session(session);
      const amount = paymentIntent.amount / 100;

      wallet.balance += amount;
      await wallet.save({ session });

      await Transaction.findOneAndUpdate(
        { stripePaymentIntentId: paymentIntentId },
        { status: 'completed', balanceAfter: wallet.balance },
        { session }
      );

      await session.commitTransaction();
      res.json({
        success: true,
        message: `$${amount} deposited successfully`,
        data: { balance: wallet.balance, amount }
      });
    } catch (err) {
      await session.abortTransaction();
      throw err;
    } finally {
      session.endSession();
    }
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// Withdraw
exports.withdraw = async (req, res) => {
  try {
    const { amount } = req.body;

    const session = await mongoose.startSession();
    session.startTransaction();

    try {
      const wallet = await Wallet.findOne({ user: req.user.id }).session(session);
      if (!wallet) throw new Error('Wallet not found');
      if (wallet.balance < amount) throw new Error('Insufficient balance');

      const balanceBefore = wallet.balance;
      wallet.balance -= amount;
      await wallet.save({ session });

      const transaction = await Transaction.create([{
        type: 'withdraw',
        amount,
        currency: wallet.currency,
        fromUser: req.user.id,
        wallet: wallet._id,
        status: 'completed',
        description: 'Wallet withdrawal',
        reference: `WD-${Date.now()}`,
        balanceBefore,
        balanceAfter: wallet.balance
      }], { session });

      await session.commitTransaction();

      res.json({
        success: true,
        message: `$${amount} withdrawn successfully`,
        data: { balance: wallet.balance, transaction: transaction[0] }
      });
    } catch (err) {
      await session.abortTransaction();
      throw err;
    } finally {
      session.endSession();
    }
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// Transfer to another user
exports.transfer = async (req, res) => {
  try {
    const { toUserId, amount, description } = req.body;

    if (toUserId === req.user.id) {
      return res.status(400).json({ success: false, message: 'Cannot transfer to yourself' });
    }

    const recipient = await User.findById(toUserId);
    if (!recipient) return res.status(404).json({ success: false, message: 'Recipient not found' });

    const session = await mongoose.startSession();
    session.startTransaction();

    try {
      const senderWallet = await Wallet.findOne({ user: req.user.id }).session(session);
      let recipientWallet = await Wallet.findOne({ user: toUserId }).session(session);

      if (!senderWallet || senderWallet.balance < amount) {
        throw new Error('Insufficient balance');
      }
      if (!recipientWallet) {
        recipientWallet = await Wallet.create([{ user: toUserId }], { session });
        recipientWallet = recipientWallet[0];
      }

      const senderBefore = senderWallet.balance;
      const recipientBefore = recipientWallet.balance;

      senderWallet.balance -= amount;
      recipientWallet.balance += amount;

      await senderWallet.save({ session });
      await recipientWallet.save({ session });

      const ref = `TXF-${Date.now()}`;

      await Transaction.create([
        {
          type: 'transfer_sent',
          amount,
          fromUser: req.user.id,
          toUser: toUserId,
          wallet: senderWallet._id,
          status: 'completed',
          description: description || `Transfer to ${recipient.name}`,
          reference: ref,
          balanceBefore: senderBefore,
          balanceAfter: senderWallet.balance
        },
        {
          type: 'transfer_received',
          amount,
          fromUser: req.user.id,
          toUser: toUserId,
          wallet: recipientWallet._id,
          status: 'completed',
          description: description || `Transfer from user`,
          reference: ref,
          balanceBefore: recipientBefore,
          balanceAfter: recipientWallet.balance
        }
      ], { session });

      await session.commitTransaction();

      res.json({
        success: true,
        message: `$${amount} transferred to ${recipient.name}`,
        data: { senderBalance: senderWallet.balance, amount, recipient: recipient.name }
      });
    } catch (err) {
      await session.abortTransaction();
      throw err;
    } finally {
      session.endSession();
    }
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// Get transaction history
exports.getTransactions = async (req, res) => {
  try {
    const { page = 1, limit = 20, type, status } = req.query;
    const wallet = await Wallet.findOne({ user: req.user.id });
    if (!wallet) return res.json({ success: true, data: [], stats: {} });

    const query = { wallet: wallet._id };
    if (type) query.type = type;
    if (status) query.status = status;

    const transactions = await Transaction.find(query)
      .populate('fromUser toUser', 'name email avatarUrl')
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(parseInt(limit));

    const total = await Transaction.countDocuments(query);

    // Aggregate stats
    const stats = await Transaction.aggregate([
      { $match: { wallet: wallet._id, status: 'completed' } },
      {
        $group: {
          _id: '$type',
          total: { $sum: '$amount' },
          count: { $sum: 1 }
        }
      }
    ]);

    res.json({
      success: true,
      data: transactions,
      pagination: { page: parseInt(page), limit: parseInt(limit), total },
      stats: stats.reduce((acc, s) => ({ ...acc, [s._id]: { total: s.total, count: s.count } }), {}),
      currentBalance: wallet.balance
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// Stripe webhook handler
exports.stripeWebhook = async (req, res) => {
  const sig = req.headers['stripe-signature'];
  let event;

  try {
    event = stripe.webhooks.constructEvent(
      req.body,
      sig,
      process.env.STRIPE_WEBHOOK_SECRET || 'whsec_placeholder'
    );
  } catch (err) {
    return res.status(400).json({ message: `Webhook Error: ${err.message}` });
  }

  if (event.type === 'payment_intent.succeeded') {
    const paymentIntent = event.data.object;
    const userId = paymentIntent.metadata.userId;
    const amount = paymentIntent.amount / 100;

    const session = await mongoose.startSession();
    session.startTransaction();
    try {
      const wallet = await Wallet.findOne({ user: userId }).session(session);
      if (wallet) {
        const txn = await Transaction.findOne({
          stripePaymentIntentId: paymentIntent.id,
          status: 'pending'
        }).session(session);

        if (txn) {
          wallet.balance += amount;
          await wallet.save({ session });
          txn.status = 'completed';
          txn.balanceAfter = wallet.balance;
          await txn.save({ session });
        }
      }
      await session.commitTransaction();
    } catch (err) {
      await session.abortTransaction();
    } finally {
      session.endSession();
    }
  }

  if (event.type === 'payment_intent.payment_failed') {
    const paymentIntent = event.data.object;
    await Transaction.findOneAndUpdate(
      { stripePaymentIntentId: paymentIntent.id },
      { status: 'failed', failureReason: paymentIntent.last_payment_error?.message }
    );
  }

  res.json({ received: true });
};
