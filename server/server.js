const path = require('path');
const http = require('http');
const dotenv = require('dotenv');
const { Server } = require('socket.io');

// Load environment variables reliably from server/.env regardless of cwd
dotenv.config({ path: path.join(__dirname, '.env') });

const connectDB = require('./config/db');
const app = require('./app');
const initSocketIO = require('./services/socketService');

// Connect to MongoDB
connectDB();

const server = http.createServer(app);

// Setup Socket.IO with proper CORS for both dev (5173) and prod (5000)
const allowedOrigins = [
  'http://localhost:5000',
  'http://localhost:5173',
  'http://127.0.0.1:5000',
  'http://127.0.0.1:5173',
  process.env.CLIENT_URL
].filter(Boolean);

const io = new Server(server, {
  cors: {
    origin: process.env.NODE_ENV === 'development' ? '*' : allowedOrigins,
    methods: ['GET', 'POST']
  },
  transports: ['websocket', 'polling']
});

initSocketIO(io);

const PORT = process.env.PORT || 5000;

server.on('error', (error) => {
  if (error.code === 'EADDRINUSE') {
    console.error(`\n❌ Error: Port ${PORT} is already in use.`);
    console.error(`💡 Stop the existing process or change PORT in server/.env\n`);
  } else {
    console.error('\n❌ Server error:', error.message);
  }
  process.exit(1);
});

server.listen(PORT, () => {
  console.log(`===================================================`);
  console.log(` ⚗️  3D Virtual Chemistry Lab Server Running`);
  console.log(` 🚀 Backend API:   http://localhost:${PORT}/api/health`);
  console.log(` 🌐 Frontend Dev:  http://localhost:5173`);
  console.log(` 🔌 Socket.IO:     ws://localhost:${PORT}`);
  console.log(` 📦 Environment:   ${process.env.NODE_ENV || 'development'}`);
  console.log(`===================================================`);
});

// Graceful shutdown on SIGTERM/SIGINT (Ctrl+C, nodemon restart)
const shutdown = () => {
  console.log('\n[Server] Graceful shutdown initiated...');
  server.close(() => {
    console.log('[Server] HTTP server closed.');
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 5000); // Force exit after 5s
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
