window.ShipzillaAuth = (function () {

  async function getSessionOrRedirect() {
    const { data: { session } } = await supabaseClient.auth.getSession();
    if (!session) {
      window.location.href = 'auth.html';
      return null;
    }
    return session;
  }

  async function getProfile(userId) {
    const { data, error } = await supabaseClient
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .single();
    if (error) { console.error(error); return null; }
    return data;
  }

  async function getCasillero(userId) {
    const { data, error } = await supabaseClient
      .from('casilleros')
      .select('*')
      .eq('user_id', userId)
      .single();
    if (error) { console.error(error); return null; }
    return data;
  }

  async function requireUser() {
    const session = await getSessionOrRedirect();
    if (!session) return null;
    const user = session.user;
    const [profile, casillero] = await Promise.all([
      getProfile(user.id),
      getCasillero(user.id)
    ]);
    return { user, profile, casillero };
  }

  async function requireAdmin() {
    const session = await getSessionOrRedirect();
    if (!session) return null;
    const user = session.user;
    const profile = await getProfile(user.id);
    if (!profile || !profile.es_admin) {
      alert('No tienes permisos de administrador para ver esta página.');
      window.location.href = 'panel.html';
      return null;
    }
    return { user, profile };
  }
  // Protege paneles del personal y comprueba sus módulos autorizados.
  async function requireStaff(modulos) {
    const session = await getSessionOrRedirect();
    if (!session) return null;
    const user = session.user;
    const profile = await getProfile(user.id);
    const permisos = profile?.permisos || [];
    const esStaff = profile && (profile.es_admin || profile.es_trabajador);
    const tienePermiso = !modulos || modulos.length === 0
      ? esStaff
      : profile?.es_admin || modulos.some(m => permisos.includes(m));

    if (!esStaff || !tienePermiso) {
      alert('No tienes permisos para ver esta página.');
      window.location.href = 'panel.html';
      return null;
    }
    return { user, profile };
  }

  function tienePermiso(profile, modulo) {
    if (!profile) return false;
    if (profile.es_admin) return true;
    return (profile.permisos || []).includes(modulo);
  }
  // Envía cada cuenta a su panel correspondiente.
  function rutaPanel(profile) {
    if (profile?.es_admin) return 'admin.html';
    if (profile?.es_trabajador) return 'empleado.html';
    return 'panel.html';
  }
  async function irAMiPanel() {
    const { data: { session } } = await supabaseClient.auth.getSession();
    if (!session) { window.location.href = 'auth.html'; return; }
    const profile = await getProfile(session.user.id);
    window.location.href = rutaPanel(profile);
  }

  async function logout() {
    await supabaseClient.auth.signOut();
    window.location.href = 'auth.html';
  }

  return { requireUser, requireAdmin, requireStaff, tienePermiso, logout, getProfile, getCasillero, rutaPanel, irAMiPanel };
})();
