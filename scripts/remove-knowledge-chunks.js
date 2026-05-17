const mongoose = require('mongoose')

const MONGODB_URI = process.env.MONGODB_URI

if (!MONGODB_URI) {
  throw new Error('Please define MONGODB_URI before running this script')
}

async function removeKnowledgeChunksCollection() {
  try {
    console.log('Connecting to MongoDB...')
    await mongoose.connect(MONGODB_URI)

    const db = mongoose.connection.db
    const target = 'knowledge_chunks'

    const exists = await db.listCollections({ name: target }).hasNext()
    if (!exists) {
      console.log(`Collection ${target} does not exist. Nothing to remove.`)
      process.exit(0)
    }

    await db.dropCollection(target)
    console.log(`Removed collection: ${target}`)
    process.exit(0)
  } catch (error) {
    console.error('Failed to remove knowledge_chunks:', error)
    process.exit(1)
  }
}

removeKnowledgeChunksCollection()
