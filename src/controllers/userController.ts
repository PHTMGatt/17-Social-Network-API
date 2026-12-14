// controllers/userController.ts
import { Request, Response } from 'express';
import { User, Thought } from '../models/index.js'; // Adjust the import path as necessary
import { isObjectIdString, pickFields, sendError } from '../utils/errors.js';

// Only these fields can be set from a request body; friends and thoughts
// change through their own routes so their references stay valid.
const USER_FIELDS = ['username', 'email'] as const;

export const getUsers = async (_req: Request, res: Response): Promise<void> => {
  try {
    const users = await User.find();
    res.json(users);
  } catch (err) {
    sendError(res, err);
  }
};

export const getUserById = async (req: Request, res: Response): Promise<void> => {
  try {
    const user = await User.findOne({ _id: req.params.id })
      .populate('thoughts')
      .populate('friends');
    if (!user) {
      res.status(404).json({ message: 'No user with that ID' });
      return;
    }
    res.json(user);
  } catch (err) {
    sendError(res, err);
  }
};

export const createUser = async (req: Request, res: Response): Promise<void> => {
  try {
    const user = await User.create(pickFields(req.body, USER_FIELDS));
    res.json(user);
  } catch (err) {
    sendError(res, err);
  }
};

export const updateUser = async (req: Request, res: Response): Promise<void> => {
  try {
    const user = await User.findOneAndUpdate(
      { _id: req.params.id },
      { $set: pickFields(req.body, USER_FIELDS) },
      {
        returnDocument: 'after',
        runValidators: true
      }
    );
    if (!user) {
      res.status(404).json({ message: 'No user with that ID' });
      return;
    }
    res.json(user);
  } catch (err) {
    sendError(res, err);
  }
};

export const deleteUser = async (req: Request, res: Response): Promise<void> => {
  try {
    const user = await User.findOneAndDelete({ _id: req.params.id });
    if (!user) {
      res.status(404).json({ message: 'No user with that ID' });
      return;
    }
    // BONUS: Delete all thoughts associated with this user
    await Thought.deleteMany({ _id: { $in: user.thoughts } });
    // Remove the deleted user from everyone's friend list (keeps friendCount honest)
    await User.updateMany({ friends: user._id }, { $pull: { friends: user._id } });
    res.json({ message: 'User and associated thoughts deleted!' });
  } catch (err) {
    sendError(res, err);
  }
};

export const addFriend = async (req: Request, res: Response): Promise<void> => {
  try {
    const { userId, friendId } = req.params;
    if (!isObjectIdString(userId) || !isObjectIdString(friendId)) {
      res.status(400).json({ message: 'Invalid user or friend ID' });
      return;
    }
    if (userId === friendId) {
      res.status(400).json({ message: 'A user cannot add themselves as a friend' });
      return;
    }
    if (!(await User.exists({ _id: friendId }))) {
      res.status(404).json({ message: 'No friend with that ID' });
      return;
    }

    const user = await User.findOneAndUpdate(
      { _id: userId },
      { $addToSet: { friends: friendId } },
      { returnDocument: 'after' }
    );
    if (!user) {
      res.status(404).json({ message: 'No user with that ID' });
      return;
    }
    res.json(user);
  } catch (err) {
    sendError(res, err);
  }
};

export const removeFriend = async (req: Request, res: Response): Promise<void> => {
  try {
    const user = await User.findOneAndUpdate(
      { _id: req.params.userId },
      { $pull: { friends: req.params.friendId } },
      { returnDocument: 'after' }
    );
    if (!user) {
      res.status(404).json({ message: 'No user with that ID' });
      return;
    }
    res.json(user);
  } catch (err) {
    sendError(res, err);
  }
};
