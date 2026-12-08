const mongoose = require('mongoose');
const { getKey } = require('../utils/encryption');

module.exports = async function connectDB() {
  getKey();
  const uri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/linkly';
  await mongoose.connect(uri);
  console.log(`MongoDB connected: ${mongoose.connection.host}/${mongoose.connection.name}`);
};

module.exports.assertNoPlaintextLinkUrls = async function assertNoPlaintextLinkUrls() {
  const count = await mongoose.connection.collection('links').countDocuments({
    originalUrl: { $exists: true },
  });
  if (count) {
    throw new Error(
      `${count} links still have plaintext destination URLs. Stop the server and run "npm run encrypt-links".`
    );
  }
};
