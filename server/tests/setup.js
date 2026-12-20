const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

// Each test file gets a throwaway in-memory MongoDB: no shared test database,
// no data leaking between tests.
let mongod;

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  // MongoDB driver 7 loads its OS info with a dynamic import(), which Jest's sandbox forbids, so the
  // handshake loses its "driver" part and the server refuses it. Passing os in directly avoids that.
  // Only the tests need this; the real server runs outside Jest.
  await mongoose.connect(mongod.getUri(), { runtimeAdapters: { os: require('os') } });
});

afterEach(async () => {
  // deleteMany (not drop) keeps the unique indexes in place for later tests.
  const collections = Object.values(mongoose.connection.collections);
  await Promise.all(collections.map((c) => c.deleteMany({})));
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongod) await mongod.stop();
});
