import mongoose from 'mongoose';

const projectFileSchema = new mongoose.Schema(
  {
    projectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      required: true,
    },
    path: {
      type: String,
      required: true,
    },
    language: {
      type: String,
      default: 'plaintext',
    },
    size: {
      type: Number,
      required: true,
    },
    lineCount: {
      type: Number,
      required: true,
    },
    content: {
      type: String,
      default: '',
    },
  },
  {
    versionKey: false,
  }
);

projectFileSchema.index({ projectId: 1, path: 1 }, { unique: true });

export const ProjectFile =
  mongoose.models.ProjectFile || mongoose.model('ProjectFile', projectFileSchema);
