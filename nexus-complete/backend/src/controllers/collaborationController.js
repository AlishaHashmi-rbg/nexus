const Collaboration = require('../models/Collaboration');

exports.sendRequest = async (req, res) => {
  try {
    const { entrepreneurId, message, proposedInvestment, proposedEquity } = req.body;

    if (req.user.role !== 'investor') {
      return res.status(403).json({ success: false, message: 'Only investors can send collaboration requests' });
    }

    const existing = await Collaboration.findOne({
      investor: req.user.id,
      entrepreneur: entrepreneurId,
      status: 'pending'
    });

    if (existing) {
      return res.status(400).json({ success: false, message: 'You already have a pending request with this entrepreneur' });
    }

    const collab = await Collaboration.create({
      investor: req.user.id,
      entrepreneur: entrepreneurId,
      message,
      proposedInvestment,
      proposedEquity
    });

    await collab.populate('investor entrepreneur', 'name email avatarUrl role startupName');

    res.status(201).json({ success: true, message: 'Collaboration request sent', data: collab });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.getMyCollaborations = async (req, res) => {
  try {
    const { status } = req.query;
    const query = {};

    if (req.user.role === 'investor') query.investor = req.user.id;
    else query.entrepreneur = req.user.id;

    if (status) query.status = status;

    const collabs = await Collaboration.find(query)
      .populate('investor entrepreneur', 'name email avatarUrl role startupName')
      .sort({ createdAt: -1 });

    res.json({ success: true, data: collabs });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.respondToRequest = async (req, res) => {
  try {
    const { action, responseNote } = req.body; // action: 'accept' | 'reject'

    const collab = await Collaboration.findById(req.params.id);
    if (!collab) return res.status(404).json({ success: false, message: 'Request not found' });

    if (collab.entrepreneur.toString() !== req.user.id) {
      return res.status(403).json({ success: false, message: 'Only the entrepreneur can respond' });
    }

    collab.status = action === 'accept' ? 'accepted' : 'rejected';
    collab.respondedAt = new Date();
    collab.responseNote = responseNote;
    await collab.save();

    await collab.populate('investor entrepreneur', 'name email avatarUrl role');

    res.json({
      success: true,
      message: `Request ${collab.status}`,
      data: collab
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
