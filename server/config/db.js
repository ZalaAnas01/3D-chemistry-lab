const mongoose = require('mongoose');

const connectDB = async () => {
  try {
    const conn = await mongoose.connect(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/chemistry_lab_db');
    console.log(`[MongoDB] Database Connected: ${conn.connection.host}/${conn.connection.name}`);
  } catch (error) {
    console.error(`[MongoDB Error] ${error.message}`);
    console.error(`💡 Tip: Make sure MongoDB service is running (e.g., net start MongoDB in an admin terminal).`);
    process.exit(1);
  }
};

module.exports = connectDB;
