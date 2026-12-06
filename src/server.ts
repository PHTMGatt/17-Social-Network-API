// server.ts
import app from './app.js';
import mongoose from './config/connection.js';

const PORT = process.env.PORT || 3001;

mongoose.connection.once('open', () => {
  app.listen(PORT, () => {
    console.log(`API server running on port ${PORT}!`);
  });
});
