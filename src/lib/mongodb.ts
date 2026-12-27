import mongoose from 'mongoose';

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/tripnest';

interface MongooseCache {
  conn: typeof mongoose | null;
  promise: Promise<typeof mongoose> | null;
  lastError?: string | null;
}

declare global {
  // eslint-disable-next-line no-var
  var mongooseCache: MongooseCache | undefined;
}

let cached = global.mongooseCache;

if (!cached) {
  cached = global.mongooseCache = { conn: null, promise: null, lastError: null };
}

function sanitizeError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  return raw.replace(/mongodb(\+srv)?:\/\/\S+/gi, '[redacted-uri]');
}

export async function connectToDatabase(): Promise<{
  isConnected: boolean;
  connection?: typeof mongoose;
  error?: string;
}> {
  if (cached?.conn && mongoose.connection.readyState === 1) {
    return { isConnected: true, connection: cached.conn };
  }

  const hasCustomUri = Boolean(process.env.MONGODB_URI);

  if (!cached?.promise) {
    const opts = {
      bufferCommands: false,
      serverSelectionTimeoutMS: hasCustomUri ? 10000 : 2000,
      connectTimeoutMS: hasCustomUri ? 10000 : 2000,
    };

    cached!.promise = mongoose.connect(MONGODB_URI, opts).then((m) => m);
  }

  try {
    cached!.conn = await cached!.promise;
    cached!.lastError = null;
    return { isConnected: true, connection: cached!.conn };
  } catch (e) {
    const errorMsg = sanitizeError(e);
    console.error('MongoDB connection failed:', errorMsg);
    cached!.promise = null;
    cached!.conn = null;
    cached!.lastError = errorMsg;
    return { isConnected: false, error: errorMsg };
  }
}

export function getLastMongoError(): string | null {
  return cached?.lastError || null;
}
