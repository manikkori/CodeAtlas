import mongoose from 'mongoose';

const graphSchema = new mongoose.Schema(
  {
    projectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      required: true,
      unique: true,
      index: true,
    },
    version: {
      type: Number,
      default: 1,
    },
    nodes: {
      type: Array,
      default: [],
    },
    edges: {
      type: Array,
      default: [],
    },
    flows: {
      type: Array,
      default: [],
    },
    stats: {
      filesAnalyzed: { type: Number, default: 0 },
      totalFiles: { type: Number, default: 0 },
      components: { type: Number, default: 0 },
      pages: { type: Number, default: 0 },
      apiCalls: { type: Number, default: 0 },
      routes: { type: Number, default: 0 },
      middlewares: { type: Number, default: 0 },
      controllers: { type: Number, default: 0 },
      models: { type: Number, default: 0 },
      collections: { type: Number, default: 0 },
      flows: { type: Number, default: 0 },
      warnings: { type: Number, default: 0 },
      durationMs: { type: Number, default: 0 },
    },
    warnings: {
      type: Array,
      default: [],
    },
    analyzedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    versionKey: false,
  }
);

export const Graph =
  mongoose.models.Graph || mongoose.model('Graph', graphSchema);
