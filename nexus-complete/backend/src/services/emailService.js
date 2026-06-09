const nodemailer = require('nodemailer');

const createTransporter = () => {
  // In development, use a test account or Ethereal
  if (process.env.NODE_ENV === 'development' && !process.env.EMAIL_USER) {
    return nodemailer.createTransport({
      host: 'smtp.ethereal.email',
      port: 587,
      auth: { user: 'ethereal_user', pass: 'ethereal_pass' }
    });
  }

  return nodemailer.createTransport({
    host: process.env.EMAIL_HOST || 'smtp.gmail.com',
    port: parseInt(process.env.EMAIL_PORT) || 587,
    secure: false,
    auth: {
      user: process.env.EMAIL_USER,
      pass: process.env.EMAIL_PASS
    }
  });
};

const sendEmail = async ({ to, subject, html, text }) => {
  try {
    const transporter = createTransporter();
    const info = await transporter.sendMail({
      from: process.env.EMAIL_FROM || 'Nexus Platform <noreply@nexus.com>',
      to,
      subject,
      html,
      text
    });
    console.log(`📧 Email sent to ${to}: ${info.messageId}`);
    return info;
  } catch (error) {
    console.error('📧 Email failed:', error.message);
    // Don't throw – email failure shouldn't break the flow
  }
};

exports.sendOTPEmail = async (email, name, otp) => {
  await sendEmail({
    to: email,
    subject: 'Nexus – Your Verification Code',
    html: `
      <div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;padding:32px;background:#f8fafc;border-radius:12px">
        <div style="text-align:center;margin-bottom:24px">
          <h1 style="color:#6366f1;margin:0">Nexus</h1>
          <p style="color:#64748b;font-size:14px">Investor & Entrepreneur Platform</p>
        </div>
        <h2 style="color:#1e293b">Hi ${name},</h2>
        <p style="color:#475569">Your one-time verification code is:</p>
        <div style="text-align:center;margin:24px 0">
          <span style="font-size:48px;font-weight:bold;letter-spacing:12px;color:#6366f1">${otp}</span>
        </div>
        <p style="color:#475569;font-size:14px">This code expires in <strong>10 minutes</strong>. Do not share it with anyone.</p>
        <hr style="border:none;border-top:1px solid #e2e8f0;margin:24px 0">
        <p style="color:#94a3b8;font-size:12px;text-align:center">If you didn't request this, please ignore this email.</p>
      </div>
    `,
    text: `Your Nexus verification code is: ${otp}. Expires in 10 minutes.`
  });
};

exports.sendPasswordResetEmail = async (email, name, resetUrl) => {
  await sendEmail({
    to: email,
    subject: 'Nexus – Reset Your Password',
    html: `
      <div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;padding:32px;background:#f8fafc;border-radius:12px">
        <h1 style="color:#6366f1">Nexus</h1>
        <h2 style="color:#1e293b">Hi ${name},</h2>
        <p style="color:#475569">You requested a password reset. Click the button below:</p>
        <div style="text-align:center;margin:32px 0">
          <a href="${resetUrl}" style="background:#6366f1;color:white;padding:14px 32px;border-radius:8px;text-decoration:none;font-weight:bold;font-size:16px">Reset Password</a>
        </div>
        <p style="color:#475569;font-size:14px">This link expires in <strong>1 hour</strong>.</p>
        <p style="color:#94a3b8;font-size:12px">If you didn't request this, please ignore this email.</p>
      </div>
    `,
    text: `Reset your password at: ${resetUrl}`
  });
};

exports.sendMeetingNotification = async (email, name, meeting, action) => {
  const actionText = {
    scheduled: 'A new meeting has been scheduled with you',
    accepted: 'Your meeting request was accepted',
    rejected: 'Your meeting request was declined',
    cancelled: 'A meeting was cancelled'
  }[action] || 'Meeting update';

  await sendEmail({
    to: email,
    subject: `Nexus – Meeting ${action.charAt(0).toUpperCase() + action.slice(1)}`,
    html: `
      <div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;padding:32px;background:#f8fafc;border-radius:12px">
        <h1 style="color:#6366f1">Nexus</h1>
        <h2 style="color:#1e293b">Hi ${name},</h2>
        <p style="color:#475569">${actionText}:</p>
        <div style="background:white;border-radius:8px;padding:20px;margin:16px 0;border:1px solid #e2e8f0">
          <p style="margin:0 0 8px"><strong>📅 ${meeting.title}</strong></p>
          <p style="margin:0 0 4px;color:#64748b">Start: ${new Date(meeting.startTime).toLocaleString()}</p>
          <p style="margin:0;color:#64748b">End: ${new Date(meeting.endTime).toLocaleString()}</p>
        </div>
      </div>
    `,
    text: `${actionText}: ${meeting.title} on ${new Date(meeting.startTime).toLocaleString()}`
  });
};
