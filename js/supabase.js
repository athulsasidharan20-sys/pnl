// Single shared Supabase client instance (Single-User Mode)
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from './config.js';

if (!window.supabase || !window.supabase.createClient) {
  throw new Error('Supabase JS library failed to load. Check CDN script tag.');
}

export const supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
