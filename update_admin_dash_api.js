const fs = require('fs');

const path = 'app/api/admin/dashboard/route.ts';
let content = fs.readFileSync(path, 'utf8');

// Replace CallHistory queries with db.collection('callhistories')
content = content.replace(
  "CallHistory.countDocuments({ date: { $gte: todayStart } }),",
  "mongoose.connection.db.collection('callhistories').countDocuments({\n        $or: [\n          { started_at_iso: { $regex: new RegExp('^' + now.toISOString().split('T')[0]) } },\n          { date: { $gte: todayStart } }\n        ]\n      }),"
);

content = content.replace(
  "CallHistory.aggregate<{ _id: string; calls: number }>([",
  "mongoose.connection.db.collection('callhistories').aggregate<{ _id: string; calls: number }>([\n        { $group: { _id: '$neocall_number', calls: { $sum: 1 } } },\n        { $sort: { calls: -1 } },\n        { $limit: 10 },\n      ]).toArray(),"
);

content = content.replace(
  "import CallHistory from '@/lib/models/CallHistory'",
  "import mongoose from 'mongoose'"
);

fs.writeFileSync(path, content);
