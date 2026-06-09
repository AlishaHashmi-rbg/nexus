const { body, validationResult } = require('express-validator');

const handleValidationErrors = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: errors.array().map(e => ({ field: e.path, message: e.msg }))
    });
  }
  next();
};

exports.validateRegister = [
  body('name').trim().isLength({ min: 2, max: 100 }).withMessage('Name must be 2-100 characters'),
  body('email').isEmail().normalizeEmail().withMessage('Valid email required'),
  body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters'),
  body('role').isIn(['entrepreneur', 'investor']).withMessage('Role must be entrepreneur or investor'),
  handleValidationErrors
];

exports.validateLogin = [
  body('email').isEmail().normalizeEmail(),
  body('password').notEmpty().withMessage('Password is required'),
  handleValidationErrors
];

exports.validateMeeting = [
  body('title').trim().isLength({ min: 1, max: 200 }).withMessage('Title required'),
  body('startTime').isISO8601().withMessage('Valid start time required'),
  body('endTime').isISO8601().withMessage('Valid end time required'),
  handleValidationErrors
];

exports.validateDeposit = [
  body('amount').isFloat({ min: 1 }).withMessage('Amount must be at least $1'),
  handleValidationErrors
];

exports.validateTransfer = [
  body('toUserId').notEmpty().withMessage('Recipient required'),
  body('amount').isFloat({ min: 0.01 }).withMessage('Amount must be positive'),
  handleValidationErrors
];
