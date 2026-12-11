// Single-User Authentication Module
import { supabase } from './supabase.js';

export const AUTHORIZED_EMAIL = 'athulsasidharan20@gmail.com';

export async function getSession() {
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  return data.session;
}

export async function requireAuth(redirectTo = 'login.html') {
  const session = await getSession();
  if (!session || !session.user || session.user.email?.toLowerCase() !== AUTHORIZED_EMAIL) {
    if (session) await supabase.auth.signOut();
    window.location.replace(redirectTo);
    return null;
  }
  return session.user;
}

export async function redirectIfAuthenticated(redirectTo = 'dashboard.html') {
  const session = await getSession();
  if (session && session.user?.email?.toLowerCase() === AUTHORIZED_EMAIL) {
    window.location.replace(redirectTo);
    return true;
  }
  return false;
}

export async function signIn(email, password) {
  if (email.trim().toLowerCase() !== AUTHORIZED_EMAIL) {
    throw new Error('Unauthorized email address.');
  }
  const { data, error } = await supabase.auth.signInWithPassword({
    email: email.trim().toLowerCase(),
    password
  });
  if (error) throw error;
  return data;
}

export async function signOut() {
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
  window.location.replace('login.html');
}

export function onAuthStateChange(callback) {
  return supabase.auth.onAuthStateChange((event, session) => {
    callback(event, session);
  });
}
