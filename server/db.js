import { MongoClient } from 'mongodb';

let client;
export async function connect(uri) {
  client = new MongoClient(uri, { serverSelectionTimeoutMS: 5000 });
  await client.connect();
  await client.db().command({ ping: 1 });
  console.log('MongoDB connected');
  return client.db().collection('notes');
}
export async function close() { if (client) await client.close(); }
