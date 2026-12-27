import fs from 'fs';
import path from 'path';
import { Feedback, AITrip, AIConversation, User } from '../types';

interface LocalStoreData {
  users?: User[];
  feedbacks?: Feedback[];
  aiTrips?: AITrip[];
  aiConversations?: AIConversation[];
}

const STORE_DIR = path.join(process.cwd(), '.tripnest-data');
const STORE_FILE = path.join(STORE_DIR, 'store.json');

export function readLocalStore(): LocalStoreData {
  try {
    if (!fs.existsSync(STORE_FILE)) return {};
    const raw = fs.readFileSync(STORE_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    return typeof parsed === 'object' && parsed !== null ? parsed : {};
  } catch {
    return {};
  }
}

export function writeLocalStore(partial: LocalStoreData): void {
  try {
    if (!fs.existsSync(STORE_DIR)) {
      fs.mkdirSync(STORE_DIR, { recursive: true });
    }
    const existing = readLocalStore();
    const merged: LocalStoreData = {
      ...existing,
      ...partial
    };
    fs.writeFileSync(STORE_FILE, JSON.stringify(merged, null, 2), 'utf-8');
  } catch {
    // Gracefully skip disk persistence on read-only environments
  }
}
