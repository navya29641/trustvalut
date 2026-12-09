import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import { query } from './database.js';

dotenv.config();

const SAFE_KEY_REGEX = /^[a-zA-Z0-9/_-]+\.[a-zA-Z0-9]+$/;

function assertValidStorageKey(key) {
  if (
    typeof key !== 'string' ||
    !key ||
    key.startsWith('/') ||
    key.includes('..') ||
    key.includes('\\') ||
    key.includes('\0') ||
    !SAFE_KEY_REGEX.test(key)
  ) {
    throw new Error('Invalid storage key rejected');
  }
}

function isLocalStorageFallbackAllowed() {
  if (process.env.STORAGE_DRIVER === 'postgres') return false;
  if (process.env.NODE_ENV === 'test') return true;
  return process.env.NODE_ENV !== 'production' && process.env.LOCAL_DEV_FALLBACK === 'true';
}

function getLocalStorageRoot() {
  if (process.env.NODE_ENV === 'test') {
    return path.join(os.tmpdir(), `trustvault-test-storage-${process.pid}`);
  }
  return path.resolve(process.cwd(), '.tmp-storage', 'local-dev');
}

let supabaseClient = null;

function getSupabaseConfig() {
  const url = process.env.SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const bucket = process.env.SUPABASE_STORAGE_BUCKET || 'trustvault-private';
  return { url, serviceRoleKey, bucket };
}

export function isSupabaseConfigured() {
  const { url, serviceRoleKey } = getSupabaseConfig();
  return Boolean(
    url &&
      serviceRoleKey &&
      !url.includes('your-project-ref') &&
      !serviceRoleKey.includes('your-supabase-service-role-key')
  );
}

function shouldUsePostgresStorage() {
  if (isSupabaseConfigured()) return false;
  if (process.env.STORAGE_DRIVER === 'postgres') return true;
  if (process.env.NODE_ENV === 'production') return true;
  return Boolean(process.env.DATABASE_URL);
}

export function getStorageMode() {
  if (isSupabaseConfigured()) return 'supabase';
  if (shouldUsePostgresStorage()) return 'postgres';
  if (isLocalStorageFallbackAllowed()) return 'local-dev';
  return 'unconfigured';
}

function getSupabaseClient() {
  if (supabaseClient) return supabaseClient;
  const { url, serviceRoleKey } = getSupabaseConfig();
  supabaseClient = createClient(url, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
  return supabaseClient;
}

function resolveSafeLocalPath(key) {
  assertValidStorageKey(key);
  const root = path.resolve(getLocalStorageRoot());
  const resolved = path.resolve(root, key);
  if (!resolved.startsWith(root + path.sep)) {
    throw new Error('Path traversal attempt blocked');
  }
  return resolved;
}

export async function uploadObject({ key, buffer, contentType }) {
  assertValidStorageKey(key);

  if (isSupabaseConfigured()) {
    const { bucket } = getSupabaseConfig();
    const client = getSupabaseClient();
    const { error } = await client.storage.from(bucket).upload(key, buffer, {
      contentType,
      upsert: false,
      cacheControl: 'no-store',
    });
    if (error) {
      throw new Error(`Private storage upload failed: ${error.message}`);
    }
    return { key };
  }

  if (shouldUsePostgresStorage()) {
    await query(
      `INSERT INTO document_blobs (storage_key, content_type, data)
       VALUES ($1, $2, $3)`,
      [key, contentType || 'application/octet-stream', Buffer.from(buffer)]
    );
    return { key };
  }

  if (isLocalStorageFallbackAllowed()) {
    const filePath = resolveSafeLocalPath(key);
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    await fs.writeFile(filePath, buffer, { flag: 'wx' });
    return { key };
  }

  throw new Error('No private document storage backend is configured.');
}

export async function downloadObject({ key }) {
  assertValidStorageKey(key);

  if (isSupabaseConfigured()) {
    const { bucket } = getSupabaseConfig();
    const client = getSupabaseClient();
    const { data, error } = await client.storage.from(bucket).download(key);
    if (error || !data) {
      throw new Error(`Private storage download failed: ${error?.message || 'Missing file'}`);
    }
    const arrayBuffer = await data.arrayBuffer();
    return Buffer.from(arrayBuffer);
  }

  if (shouldUsePostgresStorage()) {
    const res = await query(
      'SELECT data FROM document_blobs WHERE storage_key = $1',
      [key]
    );
    if (res.rowCount !== 1 || !res.rows[0]?.data) {
      throw new Error('Private storage download failed: Missing file');
    }
    return Buffer.from(res.rows[0].data);
  }

  if (isLocalStorageFallbackAllowed()) {
    const filePath = resolveSafeLocalPath(key);
    return fs.readFile(filePath);
  }

  throw new Error('No private document storage backend is configured.');
}

export async function deleteObject({ key }) {
  assertValidStorageKey(key);

  if (isSupabaseConfigured()) {
    const { bucket } = getSupabaseConfig();
    const client = getSupabaseClient();
    const { error } = await client.storage.from(bucket).remove([key]);
    if (error) {
      throw new Error(`Private storage deletion failed: ${error.message}`);
    }
    return true;
  }

  if (shouldUsePostgresStorage()) {
    await query('DELETE FROM document_blobs WHERE storage_key = $1', [key]);
    return true;
  }

  if (isLocalStorageFallbackAllowed()) {
    const filePath = resolveSafeLocalPath(key);
    await fs.rm(filePath, { force: true });
    return true;
  }

  throw new Error('No private document storage backend is configured.');
}

export async function cleanupTestStorage() {
  if (process.env.NODE_ENV === 'test') {
    await fs.rm(getLocalStorageRoot(), { recursive: true, force: true });
  }
}
