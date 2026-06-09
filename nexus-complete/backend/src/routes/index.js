const express = require('express');
const router = express.Router();

const authController = require('../controllers/authController');
const userController = require('../controllers/userController');
const meetingController = require('../controllers/meetingController');
const documentController = require('../controllers/documentController');
const paymentController = require('../controllers/paymentController');
const collaborationController = require('../controllers/collaborationController');
const messageController = require('../controllers/messageController');

const { protect, restrictTo } = require('../middleware/auth');
const {
  validateRegister, validateLogin, validateMeeting,
  validateDeposit, validateTransfer
} = require('../middleware/validation');
const { uploadDocument, uploadAvatar, handleUploadError } = require('../middleware/upload');

// ─── AUTH ─────────────────────────────────────────────────────────────────
/**
 * @swagger
 * /auth/register:
 *   post:
 *     summary: Register a new user
 *     tags: [Auth]
 */
router.post('/auth/register', validateRegister, authController.register);
router.post('/auth/login', validateLogin, authController.login);
router.post('/auth/verify-otp', authController.verifyOTP);
router.post('/auth/refresh-token', authController.refreshToken);
router.post('/auth/logout', protect, authController.logout);
router.post('/auth/forgot-password', authController.forgotPassword);
router.post('/auth/reset-password', authController.resetPassword);
router.patch('/auth/toggle-2fa', protect, authController.toggle2FA);

// ─── USERS ────────────────────────────────────────────────────────────────
router.get('/users/me', protect, userController.getMe);
router.patch('/users/me', protect, uploadAvatar, handleUploadError, userController.updateProfile);
router.patch('/users/me/password', protect, userController.changePassword);
router.get('/users/investors', protect, userController.getInvestors);
router.get('/users/entrepreneurs', protect, userController.getEntrepreneurs);
router.get('/users/:id', protect, userController.getUserById);

// ─── MEETINGS ─────────────────────────────────────────────────────────────
router.post('/meetings', protect, validateMeeting, meetingController.scheduleMeeting);
router.get('/meetings', protect, meetingController.getMyMeetings);
router.get('/meetings/calendar', protect, meetingController.getCalendarEvents);
router.get('/meetings/:id', protect, meetingController.getMeetingById);
router.patch('/meetings/:id', protect, meetingController.updateMeeting);
router.patch('/meetings/:id/accept', protect, meetingController.acceptMeeting);
router.patch('/meetings/:id/reject', protect, meetingController.rejectMeeting);
router.patch('/meetings/:id/cancel', protect, meetingController.cancelMeeting);

// ─── DOCUMENTS ────────────────────────────────────────────────────────────
router.post('/documents', protect, uploadDocument, handleUploadError, documentController.uploadDocument);
router.get('/documents', protect, documentController.getMyDocuments);
router.get('/documents/:id', protect, documentController.getDocumentById);
router.patch('/documents/:id', protect, documentController.updateDocument);
router.delete('/documents/:id', protect, documentController.deleteDocument);
router.post('/documents/:id/share', protect, documentController.shareDocument);
router.delete('/documents/:id/share/:userId', protect, documentController.unshareDocument);
router.post('/documents/:id/sign', protect, documentController.signDocument);
router.post('/documents/:id/versions', protect, uploadDocument, handleUploadError, documentController.uploadVersion);

// ─── PAYMENTS ─────────────────────────────────────────────────────────────
// Webhook must use raw body – handled in server.js before JSON parsing
router.get('/payments/wallet', protect, paymentController.getWallet);
router.post('/payments/deposit', protect, validateDeposit, paymentController.deposit);
router.post('/payments/deposit/confirm', protect, paymentController.confirmDeposit);
router.post('/payments/withdraw', protect, validateDeposit, paymentController.withdraw);
router.post('/payments/transfer', protect, validateTransfer, paymentController.transfer);
router.get('/payments/transactions', protect, paymentController.getTransactions);

// ─── COLLABORATIONS ───────────────────────────────────────────────────────
router.post('/collaborations', protect, restrictTo('investor'), collaborationController.sendRequest);
router.get('/collaborations', protect, collaborationController.getMyCollaborations);
router.patch('/collaborations/:id/respond', protect, restrictTo('entrepreneur'), collaborationController.respondToRequest);

// ─── MESSAGES ─────────────────────────────────────────────────────────────
router.get('/messages/conversations', protect, messageController.getConversations);
router.get('/messages/conversations/:userId', protect, messageController.getOrCreateConversation);
router.get('/messages/:conversationId', protect, messageController.getMessages);
router.post('/messages', protect, messageController.sendMessage);

module.exports = router;
