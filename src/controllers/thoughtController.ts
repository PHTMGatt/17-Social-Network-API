// controllers/thoughtController.ts
import { Request, Response } from 'express';
import { Thought, User } from '../models/index.js'; // Adjust the import path as necessary
import { isObjectIdString, pickFields, sendError } from '../utils/errors.js';

// Only these fields can be set from a request body (reactions change through their own routes).
const THOUGHT_FIELDS = ['thoughtText', 'username'] as const;
const REACTION_FIELDS = ['reactionBody', 'username'] as const;

export const getThoughts = async (_req: Request, res: Response): Promise<void> => {
  try {
    const thoughts = await Thought.find();
    res.json(thoughts);
  } catch (err) {
    sendError(res, err);
  }
};

export const getThoughtById = async (req: Request, res: Response): Promise<void> => {
  try {
    const thought = await Thought.findOne({ _id: req.params.id });
    if (!thought) {
      res.status(404).json({ message: 'No thought with that ID' });
      return;
    }
    res.json(thought);
  } catch (err) {
    sendError(res, err);
  }
};

export const createThought = async (req: Request, res: Response): Promise<void> => {
  try {
    // Check the owner first so a bad userId can't leave an orphan thought behind,
    // and only accept a plain ID string (an object like { $ne: null } would match any user).
    const userId = req.body?.userId;
    if (!isObjectIdString(userId)) {
      res.status(400).json({ message: 'A valid userId is required' });
      return;
    }
    if (!(await User.exists({ _id: userId }))) {
      res.status(404).json({ message: 'No user with that ID' });
      return;
    }

    const thought = await Thought.create(pickFields(req.body, THOUGHT_FIELDS));
    // Push the created thought's _id to the associated user's thoughts array
    const owner = await User.findOneAndUpdate(
      { _id: userId },
      { $push: { thoughts: thought._id } },
      { returnDocument: 'after' }
    );
    // The user can be deleted between the check above and this line.
    if (!owner) {
      await Thought.deleteOne({ _id: thought._id });
      res.status(404).json({ message: 'No user with that ID' });
      return;
    }
    res.json(thought);
  } catch (err) {
    sendError(res, err);
  }
};

export const updateThought = async (req: Request, res: Response): Promise<void> => {
  try {
    const thought = await Thought.findOneAndUpdate(
      { _id: req.params.id },
      { $set: pickFields(req.body, THOUGHT_FIELDS) },
      {
        returnDocument: 'after',
        runValidators: true
      }
    );
    if (!thought) {
      res.status(404).json({ message: 'No thought with that ID' });
      return;
    }
    res.json(thought);
  } catch (err) {
    sendError(res, err);
  }
};

export const deleteThought = async (req: Request, res: Response): Promise<void> => {
  try {
    const thought = await Thought.findOneAndDelete({ _id: req.params.id });
    if (!thought) {
      res.status(404).json({ message: 'No thought with that ID' });
      return;
    }
    // Remove the dangling reference from whichever user owned it
    await User.updateMany({ thoughts: thought._id }, { $pull: { thoughts: thought._id } });
    res.json({ message: 'Thought successfully deleted!' });
  } catch (err) {
    sendError(res, err);
  }
};

export const addReaction = async (req: Request, res: Response): Promise<void> => {
  try {
    const thought = await Thought.findOneAndUpdate(
      { _id: req.params.thoughtId },
      { $push: { reactions: pickFields(req.body, REACTION_FIELDS) } },
      { returnDocument: 'after', runValidators: true }
    );
    if (!thought) {
      res.status(404).json({ message: 'No thought with that ID' });
      return;
    }
    res.json(thought);
  } catch (err) {
    sendError(res, err);
  }
};

export const removeReaction = async (req: Request, res: Response): Promise<void> => {
  try {
    const thought = await Thought.findOneAndUpdate(
      { _id: req.params.thoughtId },
      { $pull: { reactions: { reactionId: req.params.reactionId } } },
      { returnDocument: 'after' }
    );
    if (!thought) {
      res.status(404).json({ message: 'No thought with that ID' });
      return;
    }
    res.json(thought);
  } catch (err) {
    sendError(res, err);
  }
};
