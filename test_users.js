require('dotenv').config({ path: '.env.local' });
const mongoose = require('mongoose');

async function run() {
  await mongoose.connect(process.env.MONGODB_URI);
  const db = mongoose.connection.db;
  const users = await db.collection('users').find({ neoCallPhoneNumber: { $exists: true } }).toArray();
  console.log(users.map(u => ({ id: u._id, phone: u.neoCallPhoneNumber, name: u.businessName })));
  mongoose.disconnect();
}
run();
