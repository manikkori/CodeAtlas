import { getAuth } from '@clerk/express';
import { User } from '../models/User.js';

/**
 * Returns the authenticated Clerk userId and lazily upserts the User document.
 */
export async function getMe(req, res) {
  const userId = req.authUserId || getAuth(req)?.userId;

  const user = await User.findOneAndUpdate(
    { clerkId: userId },
    {
      $setOnInsert: {
        clerkId: userId,
        createdAt: new Date(),
      },
    },
    {
      upsert: true,
      returnDocument: 'after',
    }
  );

  res.json({
    userId: user.clerkId,
    createdAt: user.createdAt,
  });
}
