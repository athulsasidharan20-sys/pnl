async function getAuthenticatedUser() {
  const client = window.TradeTrackSupabase;
  if (!client?.auth) return null;
  const { data, error } = await client.auth.getUser();
  if (error || !data.user) return null;
  return data.user;
}

async function requireAuth() {
  const user = await getAuthenticatedUser();
  if (!user) {
    window.location.replace('login.html');
    return null;
  }
  return user;
}

async function redirectAuthenticatedUser() {
  const user = await getAuthenticatedUser();
  if (user) window.location.replace('dashboard.html');
}

async function logoutUser() {
  await window.TradeTrackSupabase?.auth.signOut();
  window.location.replace('login.html');
}

function initializeAuthStateListener() {
  const client = window.TradeTrackSupabase;
  if (!client?.auth) return;
  client.auth.onAuthStateChange((_event, session) => {
    const authPage = ['login.html','signup.html'].includes(location.pathname.split('/').pop());
    if (!session && !authPage) window.location.replace('login.html');
    if (session && authPage) window.location.replace('dashboard.html');
  });
}
initializeAuthStateListener();

async function ensureProfile(user) {
  const client = window.TradeTrackSupabase;
  if (!client) return null;
  const { data } = await client
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .maybeSingle();

  if (!data) {
    await client.from('profiles').insert({
      id: user.id,
      username: user.email?.split('@')[0] || null
    });
  }
  return data;
}
