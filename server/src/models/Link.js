const mongoose = require('mongoose');

const linkSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    code: { type: String, required: true, unique: true }, // the short code / custom alias
    originalUrlEncrypted: { type: String, required: true, select: false },
    title: { type: String, trim: true, maxlength: 80, default: '' },
    utm: {
      source: { type: String, trim: true, maxlength: 200, default: '' },
      medium: { type: String, trim: true, maxlength: 200, default: '' },
      campaign: { type: String, trim: true, maxlength: 200, default: '' },
      term: { type: String, trim: true, maxlength: 200, default: '' },
      content: { type: String, trim: true, maxlength: 200, default: '' },
    },
    expiresAt: { type: Date, default: null },
    isActive: { type: Boolean, default: true },
    clicks: { type: Number, default: 0 },
    lastClickedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

linkSchema.index({ user: 1, createdAt: -1 });
linkSchema.index({ user: 1, clicks: -1, createdAt: -1 });

module.exports = mongoose.model('Link', linkSchema);
