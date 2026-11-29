import mongoose from 'mongoose';

const projectSchema = new mongoose.Schema(
  {
    ownerId: {
      type: String,
      required: true,
      index: true,
      trim: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    sourceType: {
      type: String,
      enum: ['folder', 'zip', 'github'],
      required: true,
    },
    sourceRef: {
      type: String,
      default: '',
      trim: true,
      maxlength: 500,
    },
    status: {
      type: String,
      enum: ['queued', 'analyzing', 'ready', 'failed'],
      default: 'queued',
    },
    stats: {
      fileCount: { type: Number, default: 0 },
      totalSize: { type: Number, default: 0 },
      totalLines: { type: Number, default: 0 },
      skippedCount: { type: Number, default: 0 },
      languages: { type: Map, of: Number, default: {} },
    },
    createdAt: {
      type: Date,
      default: Date.now,
      immutable: true,
    },
    isPublic: {
      type: Boolean,
      default: false,
      index: true,
    },
    showCodeInShare: {
      type: Boolean,
      default: false,
    },
    shareId: {
      type: String,
      trim: true,
    },
  },
  {
    versionKey: false,
  }
);

projectSchema.index({ ownerId: 1, createdAt: -1 });
projectSchema.index({ shareId: 1 }, { unique: true, sparse: true });

export const Project =
  mongoose.models.Project || mongoose.model('Project', projectSchema);
