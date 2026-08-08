import app from './app';
import { initializeDatabase } from './config/db';
import dotenv from 'dotenv';

dotenv.config();

const PORT = process.env.PORT || 5000;

async function startServer() {
  try {
    // 1. Connect and initialize Database tables / seeding
    await initializeDatabase();

    // 2. Launch Express listener
    app.listen(PORT, () => {
      console.log('==================================================');
      console.log(`SRM Graduate Outcomes Backend is running!`);
      console.log(`Port: ${PORT}`);
      console.log(`URL: http://localhost:${PORT}`);
      console.log(`API Swagger Docs: http://localhost:${PORT}/api-docs`);
      console.log(`Environment: ${process.env.NODE_ENV || 'development'}`);
      console.log('==================================================');
    });
  } catch (err) {
    console.error('Critical Error: Failed to start the backend server:', err);
    process.exit(1);
  }
}

startServer();
