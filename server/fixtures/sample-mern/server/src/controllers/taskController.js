import { Task } from '../models/Task.js';

export async function listTasks(req, res) {
  const tasks = await Task.find({ owner: req.user.id });
  return res.json({ tasks });
}

export async function createTask(req, res) {
  const task = await Task.create({
    title: req.body.title,
    owner: req.user.id,
  });
  return res.status(201).json({ task });
}

export async function updateTask(req, res) {
  const task = await Task.findByIdAndUpdate(req.params.id, req.body, { new: true });
  return res.json({ task });
}

export async function deleteTask(req, res) {
  await Task.findByIdAndDelete(req.params.id);
  return res.json({ deleted: true });
}
