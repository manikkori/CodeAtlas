import { User } from '../models/User.js';

export async function register(req, res) {
  const existing = await User.findOne({ email: req.body.email });
  if (existing) {
    return res.status(409).json({ error: 'Email exists' });
  }
  const user = await User.create({
    email: req.body.email,
    passwordHash: 'hashed',
    name: req.body.name,
  });
  return res.status(201).json({ user });
}

export async function login(req, res) {
  const user = await User.findOne({ email: req.body.email });
  if (!user) {
    return res.status(401).json({ error: 'Invalid credentials' });
  }
  return res.json({ token: 'jwt-token', userId: user._id });
}
