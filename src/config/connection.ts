// config/connection.ts
import mongoose from 'mongoose';

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/socialNetworkDB';

mongoose.connection.on('connected', () => console.log('Mongoose connected to MongoDB'));
mongoose.connection.on('error', (err) => console.error(`MongoDB: ${err.message}`));

// Without a database there is nothing to serve, so say why and stop instead of crashing with a stack trace.
mongoose.connect(MONGODB_URI, { serverSelectionTimeoutMS: 5000 }).catch((err) => {
  console.error(`Could not reach MongoDB (${err.message}). Start it, or set MONGODB_URI to one that is running.`);
  process.exit(1);
});

export default mongoose;
