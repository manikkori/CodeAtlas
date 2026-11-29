import mongoose from 'mongoose';

const storyboardCacheSchema = new mongoose.Schema(
  {
    projectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      required: true,
    },
    graphVersion: {
      type: Number,
      required: true,
    },
    normalizedQuestion: {
      type: String,
      required: true,
    },
    question: {
      type: String,
      required: true,
    },
    storyboard: {
      type: Object,
      required: true,
    },
    toolTrace: {
      type: Array,
      default: [],
    },
    usage: {
      type: Object,
      default: {},
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    versionKey: false,
  }
);

storyboardCacheSchema.index(
  { projectId: 1, graphVersion: 1, normalizedQuestion: 1 },
  { unique: true }
);

export const StoryboardCache =
  mongoose.models.StoryboardCache ||
  mongoose.model('StoryboardCache', storyboardCacheSchema);
