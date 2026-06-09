const Document = require('../models/Document');
const path = require('path');
const fs = require('fs');

// Upload document
exports.uploadDocument = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'No file uploaded' });
    }

    const { name, documentType, description, tags } = req.body;
    const isS3 = !!req.file.location; // multer-s3 adds .location

    const doc = await Document.create({
      name: name || req.file.originalname,
      originalName: req.file.originalname,
      mimeType: req.file.mimetype,
      fileSize: req.file.size,
      fileUrl: isS3 ? req.file.location : `/uploads/documents/${req.file.filename}`,
      fileKey: isS3 ? req.file.key : req.file.filename,
      uploadedBy: req.user.id,
      documentType: documentType || 'other',
      description,
      tags: tags ? JSON.parse(tags) : [],
      versions: [{
        version: 1,
        fileUrl: isS3 ? req.file.location : `/uploads/documents/${req.file.filename}`,
        fileSize: req.file.size,
        uploadedBy: req.user.id,
        comment: 'Initial upload'
      }]
    });

    await doc.populate('uploadedBy', 'name email avatarUrl');

    res.status(201).json({ success: true, message: 'Document uploaded successfully', data: doc });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// Get my documents
exports.getMyDocuments = async (req, res) => {
  try {
    const { documentType, status, page = 1, limit = 20 } = req.query;

    const query = {
      $or: [
        { uploadedBy: req.user.id },
        { 'sharedWith.user': req.user.id }
      ]
    };

    if (documentType) query.documentType = documentType;
    if (status) query.status = status;

    const docs = await Document.find(query)
      .populate('uploadedBy', 'name email avatarUrl')
      .populate('sharedWith.user', 'name email avatarUrl')
      .sort({ updatedAt: -1 })
      .skip((page - 1) * limit)
      .limit(parseInt(limit));

    const total = await Document.countDocuments(query);

    res.json({
      success: true,
      data: docs,
      pagination: { page: parseInt(page), limit: parseInt(limit), total }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// Get document by ID
exports.getDocumentById = async (req, res) => {
  try {
    const doc = await Document.findById(req.params.id)
      .populate('uploadedBy', 'name email avatarUrl')
      .populate('sharedWith.user', 'name email avatarUrl')
      .populate('signatures.signedBy', 'name email avatarUrl');

    if (!doc) return res.status(404).json({ success: false, message: 'Document not found' });

    const hasAccess =
      doc.uploadedBy._id.toString() === req.user.id ||
      doc.sharedWith.some(s => s.user._id.toString() === req.user.id) ||
      doc.isPublic;

    if (!hasAccess) return res.status(403).json({ success: false, message: 'Access denied' });

    res.json({ success: true, data: doc });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// Share document
exports.shareDocument = async (req, res) => {
  try {
    const { userId, permission } = req.body;
    const doc = await Document.findById(req.params.id);

    if (!doc) return res.status(404).json({ success: false, message: 'Document not found' });
    if (doc.uploadedBy.toString() !== req.user.id) {
      return res.status(403).json({ success: false, message: 'Only the owner can share this document' });
    }

    const alreadyShared = doc.sharedWith.find(s => s.user.toString() === userId);
    if (alreadyShared) {
      alreadyShared.permission = permission || 'view';
    } else {
      doc.sharedWith.push({ user: userId, permission: permission || 'view' });
    }

    await doc.save();
    await doc.populate('sharedWith.user', 'name email avatarUrl');

    res.json({ success: true, message: 'Document shared successfully', data: doc });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// Remove share
exports.unshareDocument = async (req, res) => {
  try {
    const doc = await Document.findById(req.params.id);
    if (!doc) return res.status(404).json({ success: false, message: 'Document not found' });
    if (doc.uploadedBy.toString() !== req.user.id) {
      return res.status(403).json({ success: false, message: 'Only the owner can manage sharing' });
    }

    doc.sharedWith = doc.sharedWith.filter(s => s.user.toString() !== req.params.userId);
    await doc.save();

    res.json({ success: true, message: 'Share removed' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// Add e-signature
exports.signDocument = async (req, res) => {
  try {
    const { signatureData } = req.body;
    if (!signatureData) {
      return res.status(400).json({ success: false, message: 'Signature data is required' });
    }

    const doc = await Document.findById(req.params.id);
    if (!doc) return res.status(404).json({ success: false, message: 'Document not found' });

    const hasSignPermission =
      doc.uploadedBy.toString() === req.user.id ||
      doc.sharedWith.some(s => s.user.toString() === req.user.id && ['sign', 'edit'].includes(s.permission));

    if (!hasSignPermission) {
      return res.status(403).json({ success: false, message: 'No permission to sign this document' });
    }

    const alreadySigned = doc.signatures.find(s => s.signedBy.toString() === req.user.id);
    if (alreadySigned) {
      return res.status(400).json({ success: false, message: 'You have already signed this document' });
    }

    doc.signatures.push({
      signedBy: req.user.id,
      signatureData,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent']
    });

    doc.status = 'signed';
    await doc.save();
    await doc.populate('signatures.signedBy', 'name email avatarUrl');

    res.json({ success: true, message: 'Document signed successfully', data: doc });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// Upload new version
exports.uploadVersion = async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ success: false, message: 'No file uploaded' });

    const doc = await Document.findById(req.params.id);
    if (!doc) return res.status(404).json({ success: false, message: 'Document not found' });
    if (doc.uploadedBy.toString() !== req.user.id) {
      return res.status(403).json({ success: false, message: 'Only the owner can add versions' });
    }

    const newVersion = doc.currentVersion + 1;
    const isS3 = !!req.file.location;
    const fileUrl = isS3 ? req.file.location : `/uploads/documents/${req.file.filename}`;

    doc.versions.push({
      version: newVersion,
      fileUrl,
      fileSize: req.file.size,
      uploadedBy: req.user.id,
      comment: req.body.comment || `Version ${newVersion}`
    });

    doc.currentVersion = newVersion;
    doc.fileUrl = fileUrl;
    doc.fileSize = req.file.size;
    await doc.save();

    res.json({ success: true, message: `Version ${newVersion} uploaded`, data: doc });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// Update document metadata
exports.updateDocument = async (req, res) => {
  try {
    const doc = await Document.findById(req.params.id);
    if (!doc) return res.status(404).json({ success: false, message: 'Document not found' });
    if (doc.uploadedBy.toString() !== req.user.id) {
      return res.status(403).json({ success: false, message: 'Only the owner can update' });
    }

    const allowed = ['name', 'description', 'documentType', 'status', 'tags', 'isPublic'];
    allowed.forEach(f => { if (req.body[f] !== undefined) doc[f] = req.body[f]; });
    await doc.save();

    res.json({ success: true, message: 'Document updated', data: doc });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// Delete document
exports.deleteDocument = async (req, res) => {
  try {
    const doc = await Document.findById(req.params.id);
    if (!doc) return res.status(404).json({ success: false, message: 'Document not found' });
    if (doc.uploadedBy.toString() !== req.user.id) {
      return res.status(403).json({ success: false, message: 'Only the owner can delete' });
    }

    // Delete local file if not S3
    if (doc.fileKey && !doc.fileUrl.startsWith('http')) {
      const localPath = path.join(__dirname, '../../uploads/documents', doc.fileKey);
      if (fs.existsSync(localPath)) fs.unlinkSync(localPath);
    }

    await doc.deleteOne();
    res.json({ success: true, message: 'Document deleted' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
