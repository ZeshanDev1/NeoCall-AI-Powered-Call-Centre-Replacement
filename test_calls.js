require('dotenv').config({ path: '.env.local' });
const mongoose = require('mongoose');

async function run() {
  await mongoose.connect(process.env.MONGODB_URI);
  const db = mongoose.connection.db;
  const c = await db.collection('callhistories').findOne({});
  console.log(c);
  console.log("Total calls:", await db.collection('callhistories').countDocuments());
  console.log("Total calls today:", await db.collection('callhistories').countDocuments({ started_at_iso: { $regex: '^2026-05-04' } }));
  mongoose.disconnect();
}
run();
