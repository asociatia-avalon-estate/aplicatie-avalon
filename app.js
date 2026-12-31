// Aplicația Asociației de Proprietari Avalon Estate – v0.5 (pagini ca în prototip, legată la Metrici)
// Date și login: Supabase. Cheia de mai jos e cheia PUBLICĂ (sigură în browser);
// accesul la date e controlat în baza de date prin Row Level Security.
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm';
import { startI18n, setLang, isEN } from './i18n.js?v=47';

// buton RO / EN (limba se ține minte în browser)
const langBtn = () => `<div class="langbtn" role="group" aria-label="Limba / Language" data-notr>${ic('globe')}<button type="button" data-act="setlang" data-l="ro" aria-pressed="${!isEN()}">RO</button><button type="button" data-act="setlang" data-l="en" aria-pressed="${isEN()}">EN</button></div>`;

const SUPABASE_URL = 'https://jeourriidsohbptrppac.supabase.co';
const SUPABASE_KEY = 'sb_publishable_LcS1AfZDqXco4wfHCsgMMQ_80AhjovO';
const sb = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: true, autoRefreshToken: true } });

const root = document.getElementById('root');
const S = { session: null, me: null, units: [], route: 'acasa', param: null, loginEmail: '', loginStep: 'parola', mustSetPassword: false, busy: false, cache: {} };

/* ---------- utilitare ---------- */
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const fmtDate = d => { d = new Date(d); return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`; };
const fmtTime = d => { d = new Date(d); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const fmtDT = d => d ? `${fmtDate(d)} ${fmtTime(d)}` : '–';
const toLocalInput = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
const dayStart = d => { d = new Date(d); d.setHours(0, 0, 0, 0); return d; };
// „admin” = adminul tehnic; „administrator” = administrația asociației (property manager): aceleași pagini, fără „Vezi ca…”, fără rolul de admin
const isAdmin = () => S.me?.access === 'admin' || S.me?.access === 'administrator';
const isSuper = () => S.me?.access === 'admin';
const isGuard = () => S.me?.access === 'paza' || isAdmin();
// personalul (nu locatari): primesc tichete de la admin; paza vede și parcarea, contabilitatea și raportul de parcări
const STAFF = ['handyman', 'facility', 'contabilitate', 'paza'];
const isStaff = () => STAFF.includes(S.me?.access);
const isAcc = () => S.me?.access === 'contabilitate' || isAdmin();
const ROLE_L = { admin: 'Administrație', administrator: 'Administrație', handyman: 'Handyman', facility: 'Facility Manager', contabilitate: 'Contabilitate', paza: 'Pază' };
// telefon afișat ca text simplu (nu link), doar cifre, ca să poată fi copiat ușor
const telLink = t => t ? `<span class="tel" data-notr>${esc(String(t).replace(/[^+0-9]/g, ''))}</span>` : '';
const fullName = p => `${p?.first_name || ''} ${p?.last_name || ''}`.trim() || p?.email || '–';
/* aplicație instalabilă (PWA): fără App Store / Google Play */
const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
// evenimentul de instalare e prins devreme în index.html (window.__bip), înainte să se încarce aplicația – altfel se poate pierde
addEventListener('bip-ready', () => { if (S.route === 'instalare') render(); });
addEventListener('appinstalled', () => { window.__bip = null; toast('Aplicația a fost instalată.'); });
// instalare directă (Android / Chrome): dacă telefonul nu e încă gata, așteptăm câteva secunde, apoi arătăm pașii
async function installNow() {
  if (!window.__bip) await new Promise(r => { const t = setTimeout(r, 3500); addEventListener('bip-ready', () => { clearTimeout(t); r(); }, { once: true }); });
  const e = window.__bip; if (!e) return false;
  e.prompt(); const r = await e.userChoice.catch(() => null);
  if (r?.outcome === 'accepted') window.__bip = null;
  return true;
}
// numărul de înmatriculare: litere mari, fără spații / cratime / puncte; diacriticele devin litera de bază (Ă→A, Ș→S), nu dispar
const plateNorm = p => String(p || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]/g, '');

function toast(msg) {
  document.querySelector('.toast')?.remove();
  const t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); t.textContent = msg;
  document.body.appendChild(t); setTimeout(() => t.remove(), 3500);
}
function errMsg(e) {
  const m = e?.message || String(e);
  if (e?.code === '23P01' || /fara_suprapunere/.test(m)) return 'Locul e ocupat în intervalul ales. Alege alt loc sau altă oră.';
  if (/max_7_zile/.test(m)) return 'O rezervare poate dura cel mult 7 zile.';
  if (/interval_valid/.test(m)) return 'Ora de sfârșit trebuie să fie după ora de început.';
  if (/Token has expired|invalid/i.test(m) && (S.loginStep === 'code' || S.loginStep === 'invite')) return 'Codul nu e corect sau a expirat. Cere un cod nou.';
  if (/Invalid login credentials/i.test(m)) return 'Email sau parolă greșită. Dacă intri prima dată, apasă „Creează cont nou”. Dacă ai uitat parola, apasă „Ai uitat parola?”.';
  if (/Database error saving new user|utilizator_inexistent|Signups not allowed/i.test(m)) return 'Nu există un utilizator cu acest email.';
  if (/Email not confirmed/i.test(m)) return 'Contul nu e încă activat. Apasă „Creează cont nou” și intră cu codul primit pe email.';
  if (/rate limit|security purposes/i.test(m)) return 'Ai cerut prea multe coduri într-un timp scurt. Încearcă din nou peste un minut.';
  return m;
}

const ICON = {
  bell: 'M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 21h4',
  clip: 'M21 11.5l-8.6 8.6a5.5 5.5 0 0 1-7.8-7.8l8.6-8.6a3.7 3.7 0 0 1 5.2 5.2l-8.6 8.6a1.8 1.8 0 0 1-2.6-2.6l7.9-7.9',
  globe: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM2 12h20M12 2a15 15 0 0 1 0 20M12 2a15 15 0 0 0 0 20',
  home: 'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z',
  install: 'M12 3v12M7 10l5 5 5-5M5 21h14',
  mobile: 'M7 2h10a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zM11 18h2',
  mobdl: 'M7 2h10a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zM12 7v7M9 11l3 3 3-3M9.5 18h5',
  mobnotch: 'M7 2h10a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zM10 4.5h4M10.5 19h3',
  ticket: 'M4 7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v3a2 2 0 0 0 0 4v3a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-3a2 2 0 0 0 0-4zM10 5v14',
  parking: 'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM9 17V7h4a3 3 0 0 1 0 6H9',
  doc: 'M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8zM14 3v5h5M9 13h6M9 17h6',
  contacts: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8',
  user: 'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  users: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM19 8v6M22 11h-6',
  mega: 'M3 11v2a1 1 0 0 0 1 1h2l5 4V6L6 10H4a1 1 0 0 0-1 1zM15 9a3 3 0 0 1 0 6M18 6a7 7 0 0 1 0 12',
  gate: 'M4 21V8M4 11h17M8 11l2-3M13 11l2-3M18 11l2-3M2 21h4',
  phone: 'M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z',
  mail: 'M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM22 6l-10 7L2 6',
  plus: 'M12 5v14M5 12h14',
  x: 'M18 6 6 18M6 6l12 12',
  out: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9',
  search: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.3-4.3',
  menu: 'M4 6h16M4 12h16M4 18h16',
  link: 'M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1',
  card: 'M4 5h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM2 10h20M6 15h4',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
  chart: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  history: 'M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5M12 7v5l3 2',
  edit: 'M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4', trash: 'M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 11v6M14 11v6',
  car: 'M3 13l2-5a2 2 0 0 1 2-1h10a2 2 0 0 1 2 1l2 5v5a1 1 0 0 1-1 1h-2a1 1 0 0 1-1-1v-1H7v1a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1zM3 13h18M7 16h.01M17 16h.01'
};
const ic = (n, cls = 'ico') => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON[n]}"/></svg>`;
const logo = (s = 44) => `<img src="logo.png" alt="" style="height:${s}px;width:auto;display:block">`;
const brand = (s = 44) => `<a class="brand" href="#acasa">${logo(s)}<span><span class="t1">ASOCIAȚIA DE PROPRIETARI</span><br><span class="t2">AVALON ESTATE</span></span></a>`;
const plateHTML = p => `<span class="plate" aria-label="Număr ${esc(p)}"><span class="eu">RO</span><span class="num">${esc(p)}</span></span>`;

const TICKET_ST = { nou: ['Nou', 'gold'], in_lucru: ['În lucru', 'warn'], in_asteptare: ['În așteptare', 'line'], rezolvat: ['Rezolvat', 'ok'], inchis: ['Închis', 'line'], respins: ['Respins', 'bad'] };
const stChip = s => { const [l, c] = TICKET_ST[s] || [s, 'line']; return `<span class="chip ${c}">${l}</span>`; };
const PERSON_ST = { neinvitat: 'Fără cont', invitat: 'Fără cont', inregistrat: 'Înregistrat', in_asteptare: 'În așteptare', dezactivat: 'Dezactivat', fost: 'Fost' };
const REL = { proprietar: 'Proprietar', chirias: 'Chiriaș', membru_familie: 'Membru de familie', fara_apartament: '–' };

/* ---------- navigare ---------- */
const isTenantOnly = () => { const all = [...(S.units || []), ...(S.anexe || [])]; return all.length > 0 && all.every(u => u.relation === 'chirias'); };
function menu() {
  const a = S.me?.access;
  if (a === 'paza') return [['paza', 'Vizitatori azi', 'gate'], ['harta', 'Harta parcării', 'parking'], ['tichete', 'Tichete', 'ticket']];
  if (a === 'contabilitate') return [['tichete', 'Tichete', 'ticket'], ['raport', 'Raport parcări', 'chart']];
  if (a === 'handyman' || a === 'facility') return [['tichete', 'Tichete', 'ticket']];
  // fără „Acasă”: adminul pornește din Tichete, utilizatorul din Parcare
  if (isAdmin()) return [['tichete', 'Tichete', 'ticket'], ['utilizatori', 'Utilizatori', 'users'], ['raport', 'Raport parcări', 'chart'], ['rezervari', 'Rezervări parcare', 'history'], ['anunturi', 'Anunțuri', 'mega'], ['documente', 'Documente', 'doc'], ['profil', 'Contul meu', 'user']];
  const m = [['parcare', 'Parcare vizitatori', 'parking'], ['vehicule', 'Parcarea mea', 'car']];
  // chiriașul (doar chiriaș în toate unitățile) nu vede „Unitățile mele” și „Documente”
  if ((S.units.length || S.anexe?.length) && !isTenantOnly()) m.push(['unitati', 'Unitățile mele', 'users']);
  m.push(['tichete', 'Tichete', 'ticket'], ['anunturi', 'Anunțuri', 'mega'], ...(isTenantOnly() ? [] : [['documente', 'Documente', 'doc']]), ['intretinere', 'Întreținere', 'card'], ['contacte', 'Contacte', 'contacts'], ['profil', 'Contul meu', 'user']);
  return m;
}
function parseHash() {
  const h = location.hash.replace(/^#/, '') || 'acasa';
  const [r, p] = h.split('/');
  S.route = r; S.param = p ? decodeURIComponent(p) : null;
}
window.addEventListener('hashchange', () => { closeModal(); S.pk = null; S.cache.repMonth = null; pkGone(); document.querySelector('.sheet')?.remove(); parseHash(); render(); });

/* ---------- login ----------
   Pași: 'parola' (email + parolă, implicit) → sau 'email' (cer cod) → 'code' (introduc codul)
   După intrarea cu cod, dacă utilizatorul nu are parolă (sau a cerut resetare), apare ecranul „Creează parola”. */
function loginView() {
  const step = S.loginStep;
  const head = {
    parola: ['Intră în cont', ''],
    email: ['Ai uitat parola?', 'Scrie adresa de email cu care ești înregistrat la asociație. Îți trimitem un cod de 6 cifre, apoi îți alegi o parolă nouă.'],
    signup: ['Creează cont', 'Scrie adresa de email pe care o ai la asociație. Îți trimitem un cod de 6 cifre, apoi îți alegi parola.'],
    invite: ['Bun venit!', 'Scrie adresa ta de email și codul de 6 cifre din email. Apoi îți alegi parola.'],
    code: ['Verifică emailul', `Am trimis un cod de 6 cifre la <b>${esc(S.loginEmail)}</b>. Verifică și folderul Spam.`]
  }[step];
  let form, alt = '';
  if (step === 'parola') {
    form = `
    <label class="f">Email<input id="lg-email" type="email" autocomplete="username" required value="${esc(S.loginEmail)}"></label>
    <label class="f">Parola<input id="lg-pass" type="password" autocomplete="current-password" required></label>
    <button class="btn" type="submit" ${S.busy ? 'disabled' : ''}>${S.busy ? 'Se verifică…' : 'Intră'}</button>
    <button class="linkbtn" type="button" data-act="login-code">Ai uitat parola?</button>`;
    alt = `<div class="login-or"><span>sau</span></div><button class="btn ghost" type="button" data-act="login-signup">${ic('plus')} Creează cont nou</button>`;
  } else if (step === 'email' || step === 'signup') {
    form = `
    <label class="f">Email<input id="lg-email" type="email" autocomplete="email" required value="${esc(S.loginEmail)}"></label>
    <button class="btn" type="submit" ${S.busy ? 'disabled' : ''}>${S.busy ? 'Se trimite…' : 'Trimite codul'}</button>`;
    alt = `<div class="login-alt"><p>${step === 'signup' ? 'Ai deja cont?' : 'Ți-ai amintit parola?'}</p><button class="btn ghost" type="button" data-act="login-pass">Intră în cont</button></div>`;
  } else if (step === 'invite') {
    form = `
    <label class="f">Email<input id="lg-email" type="email" autocomplete="email" required value="${esc(S.loginEmail)}"></label>
    <label class="f">Codul din email<input id="lg-code" class="code-input" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]{6}" required></label>
    <button class="btn" type="submit" ${S.busy ? 'disabled' : ''}>${S.busy ? 'Se verifică…' : 'Continuă'}</button>
    <button class="linkbtn" type="button" data-act="login-signup">Codul a expirat – trimite unul nou</button>`;
    alt = `<div class="login-alt"><p>Ai deja cont?</p><button class="btn ghost" type="button" data-act="login-pass">Intră în cont</button></div>`;
  } else form = `
    <label class="f">Codul primit<input id="lg-code" class="code-input" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]{6}" required></label>
    <button class="btn" type="submit" ${S.busy ? 'disabled' : ''}>${S.busy ? 'Se verifică…' : 'Continuă'}</button>
    <button class="linkbtn" type="button" data-act="login-signup">Altă adresă / cod nou</button>`;
  // pe calculator: două coloane (sigla + instalare | formular); pe telefon: o coloană compactă, instalarea jos
  return `<div class="login"><div class="card login-card"><div class="login-lang">${langBtn()}</div>
    <div class="login-side">${brand(52)}</div>
    <div class="login-main">
     <div><h2>${head[0]}</h2>${head[1] ? `<p class="muted small">${head[1]}</p>` : ''}</div>
     <form id="login-form" class="stack">${form}<p class="err" id="lg-err" role="alert"></p></form>
     ${alt}
     <p class="muted small login-gdpr">Cum folosim datele tale: ${gdprLink()}</p>
    </div>
    ${installBadges()}
  </div></div>`;
}
async function onLoginSubmit(e) {
  e.preventDefault();
  S.busy = true;
  try {
    if (S.loginStep === 'parola') {
      S.loginEmail = document.getElementById('lg-email').value.trim().toLowerCase();
      const password = document.getElementById('lg-pass').value;
      render();
      const { error } = await sb.auth.signInWithPassword({ email: S.loginEmail, password });
      if (error) throw error;
    } else if (S.loginStep === 'email' || S.loginStep === 'signup') {
      S.loginEmail = document.getElementById('lg-email').value.trim().toLowerCase();
      render();
      const { error } = await sb.auth.signInWithOtp({ email: S.loginEmail, options: { shouldCreateUser: true } });
      if (error) throw error;
      S.loginStep = 'code';
    } else {
      if (S.loginStep === 'invite') S.loginEmail = document.getElementById('lg-email').value.trim().toLowerCase();
      const token = document.getElementById('lg-code').value.trim();
      render();
      const { error } = await sb.auth.verifyOtp({ email: S.loginEmail, token, type: 'email' });
      if (error) throw error;
      S.mustSetPassword = true;   // după intrarea cu cod își (re)face parola
      S.loginStep = 'parola';
    }
    S.busy = false; render();
  } catch (err) {
    S.busy = false; render();
    const el = document.getElementById('lg-err'); if (el) el.textContent = errMsg(err);
  }
}
const needsPassword = () => S.mustSetPassword || !S.session?.user?.user_metadata?.has_password;
function setPasswordView() {
  return `<div class="login"><div class="card"><div style="align-self:flex-end;margin-bottom:-8px">${langBtn()}</div>
    ${brand(52)}
    <div><h2>Creează-ți parola</h2><p class="muted small">Data viitoare intri direct cu emailul <b>${esc(S.session.user.email)}</b> și parola, fără cod.</p></div>
    <form id="pw-form" class="stack">
      <label class="f">Parola nouă (minim 8 caractere)<input id="pw-1" type="password" autocomplete="new-password" minlength="8" required></label>
      <label class="f">Repetă parola<input id="pw-2" type="password" autocomplete="new-password" minlength="8" required></label>
      <button class="btn" type="submit" ${S.busy ? 'disabled' : ''}>${S.busy ? 'Se salvează…' : 'Salvează parola și intră'}</button>
      <p class="err" id="pw-err" role="alert"></p>
    </form>
  </div></div>`;
}
async function onSetPassword(e) {
  e.preventDefault();
  const p1 = document.getElementById('pw-1').value, p2 = document.getElementById('pw-2').value, err = document.getElementById('pw-err');
  if (p1.length < 8) { err.textContent = 'Parola trebuie să aibă cel puțin 8 caractere.'; return; }
  if (p1 !== p2) { err.textContent = 'Cele două parole nu coincid.'; return; }
  S.busy = true;
  const { data, error } = await sb.auth.updateUser({ password: p1, data: { has_password: true } });
  S.busy = false;
  if (error) { err.textContent = /same|different/i.test(error.message) ? 'Alege o parolă diferită de cea veche.' : /weak|short|characters/i.test(error.message) ? 'Parola e prea simplă. Alege una mai lungă.' : errMsg(error); return; }
  if (data?.user) S.session.user = data.user;
  S.mustSetPassword = false;
  toast('Parola a fost salvată.'); render();
}

function phoneView() {
  return `<div class="login"><div class="card"><div style="align-self:flex-end;margin-bottom:-8px">${langBtn()}</div>
    ${brand(52)}
    <div><h2>Numărul tău de telefon</h2><p class="muted small">Administrația și paza te pot suna când e nevoie (de exemplu pentru un tichet sau un vizitator). Numărul nu e vizibil altor locatari.</p></div>
    <form id="ph-form" class="stack">
      <label class="f">Telefon<input id="ph-1" type="tel" autocomplete="tel" inputmode="tel" required placeholder="ex. 0722 123 456" value="${esc(S.me?.phone || '')}"></label>
      <button class="btn" type="submit">Salvează și intră</button>
      <p class="err" id="ph-err" role="alert"></p>
    </form>
  </div></div>`;
}
async function onPhone(e) {
  e.preventDefault();
  const v = document.getElementById('ph-1').value.trim(), err = document.getElementById('ph-err');
  if (v.replace(/\D/g, '').length < 9) { err.textContent = 'Scrie un număr de telefon valid, de exemplu 0722 123 456.'; return; }
  const { error } = await sb.from('people').update({ phone: v }).eq('id', S.me.id);
  if (error) { err.textContent = errMsg(error); return; }
  S.me.phone = v; toast('Mulțumim!'); render();
}

/* ---------- încărcare profil ---------- */
async function loadMe() {
  const uid = S.session?.user?.id;
  const { data, error } = await sb.from('people').select('*').eq('auth_user_id', uid).maybeSingle();
  if (error) throw error;
  S.me = data;
  if (!data) return;
  const { data: um } = await sb.from('unit_members').select('unit_code, relation, units(code, building, kind, interfon)').eq('person_id', data.id);
  const mine = (um || []).map(x => ({ code: x.unit_code, relation: x.relation, building: x.units?.building, kind: x.units?.kind, interfon: x.units?.interfon }));
  S.units = mine.filter(u => !['parcare', 'boxa', 'bicicleta'].includes(u.kind) && !isAnexa(u.code)); S.anexe = mine.filter(u => !S.units.includes(u));
}

/* ---------- schelet ---------- */
function shell(inner, wide = false) {
  const m = menu();
  const nav = m.map(([r, l, i]) => `<a href="#${r}" ${S.route === r ? 'aria-current="page"' : ''}>${ic(i)}<span>${l}</span></a>`).join('');
  const tabs = isStaff() ? m.slice(0, 4) : isAdmin() ? [['tichete', 'Tichete', 'ticket'], ['utilizatori', 'Utilizatori', 'users'], ['raport', 'Raport', 'chart'], ['rezervari', 'Rezervări', 'history']] : [['parcare', 'Vizitatori', 'parking'], ['tichete', 'Tichete', 'ticket'], ['vehicule', 'Parcarea mea', 'car'],
    m.some(([r]) => r === 'unitati') ? ['unitati', 'Unitățile mele', 'users'] : ['anunturi', 'Anunțuri', 'mega']]; // chiriașul nu are „Unitățile mele”: la el rămân anunțurile
  const tabHTML = tabs.map(([r, l, i]) => `<a href="#${r}" ${S.route === r ? 'aria-current="page"' : ''}>${ic(i)}<span>${l}</span></a>`).join('') + `<button type="button" data-act="more">${ic('menu')}<span>Mai mult</span></button>`;
  return `<div class="app">
    <aside class="side">${brand(46)}<nav class="nav" aria-label="Meniu">${nav}</nav>
      <div class="role"><span class="small">${esc(fullName(S.me))}</span><span class="small muted">${esc(S.units.map(u => u.code).join(', ') || '')}</span><button class="btn quiet sm" data-act="logout" data-en="Sign out">${ic('out')} Ieșire</button></div>
    </aside>
    <div class="main">
      <header class="top">${brand(38)}${langBtn()}</header>
      <main class="content ${wide ? 'wide' : ''}">${inner}</main>
    </div>
    <nav class="tabbar" aria-label="Meniu rapid">${tabHTML}</nav>
  </div>`;
}
const loading = () => `<div class="loading">Se încarcă…</div>`;

/* pagina de start: vezi mai jos (pagini ca în prototip) */

/* parcare – hartă, rezervare în fereastră, istoric, vehicule
   Locurile de pe hartă sunt ORIENTATIVE: după rezervare vizitatorul poate parca pe orice loc liber de vizitatori. */
// V7 e loc PK (nu se rezervă) – desenat gri, ca PK; V8 e rezervat pentru curier / taxi (23.12.2026) – desenat roșu
const MAP_SPOTS = Array.from({ length: 15 }, (_, i) => 'V' + (i + 1)), OFF_SPOTS = new Set(['V7', 'V8']), LEFT_N = 7;
const ALL_SPOTS = MAP_SPOTS.filter(s => !OFF_SPOTS.has(s)), SPOTS_N = ALL_SPOTS.length;
const GAP_MS = 0; // fără pauză între rezervări: orele se taxează după intrarea/ieșirea reală la barieră
const ORIENT = 'Locul ales e orientativ: după rezervare, vizitatorul poate parca pe orice loc liber marcat pentru vizitatori.';
const hhmm = d => fmtTime(d);
// un formular se trimite o singură dată: cât prima trimitere e în lucru, a doua atingere nu face nimic
const inLucru = new WeakSet();
function oData(fn) {
  return async e => {
    const f = e.target; if (inLucru.has(f)) { e.preventDefault(); return; }
    inLucru.add(f); try { await fn(e); } finally { inLucru.delete(f); }
  };
}
const nowMin = () => { const x = new Date(); x.setSeconds(0, 0); return x; };
const inPast = s => s < new Date(Date.now() - 5 * 60000);
const roundUp30 = d => { const x = new Date(d); x.setSeconds(0, 0); const m = x.getMinutes(); if (m === 0) return x; x.setMinutes(m <= 30 ? 30 : 60); return x; };
const dateInput = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const lei = n => `${(Math.round(n * 100) / 100).toFixed(2).replace('.', ',')} lei`;
const hTxt = h => { const x = Math.round(h * 100) / 100; return `${String(x).replace('.', ',')} ${x === 1 ? 'oră' : 'ore'}`; };
let TARIF = null;
/* Tarif vizitatori: lei_pe_ora (nu se aplică TVA); în fiecare perioadă de 24 h de la sosire se taxează fiecare oră începută, maximum ore_plafon ore (5 lei × 10 h = 50 lei / 24 h). */
function costParcare(h, t = TARIF || {}) {
  const rate = t.lei_pe_ora ?? 5, cap = t.ore_plafon ?? 10, zile = Math.floor(h / 24 + 1e-9), rest = Math.max(0, Math.ceil(h - zile * 24 - 1e-9));
  return (zile * Math.min(24, cap) + Math.min(rest, cap)) * rate;
}
const TVA_TXT = 'nu se aplică TVA';
async function tarif() { if (TARIF) return TARIF; const { data } = await sb.from('settings').select('value').eq('key', 'tarif').maybeSingle(); TARIF = data?.value || { lei_pe_ora: 5 }; return TARIF; }
const clashes = (o, s, e) => new Date(o.starts_at).getTime() < e.getTime() && s.getTime() < new Date(o.ends_at).getTime();
// ore taxate: din momentul intrării la barieră până la ieșire (sau acum, dacă e încă în parcare); fără intrare → orele rezervate (estimare) sau 0 dacă n-a venit
function resHours(r, now = new Date()) {
  // ieșirea nu a fost citită niciodată (la 7 zile după final nu mai e „în parcare”): se plătesc orele rezervate, nu la nesfârșit
  if (r.entered_at && !r.exited_at && !r.visitor_inside && now - new Date(r.ends_at) > 6 * 864e5) return { h: (new Date(r.ends_at) - new Date(r.starts_at)) / 3600000, real: true, noExit: true };
  if (r.entered_at) return { h: Math.max(0, (new Date(r.exited_at || now) - new Date(r.entered_at)) / 3600000), real: true };
  // vizitatorul n-a venit: rezervarea nu se poate anula, deci se plătesc orele rezervate
  if (new Date(r.ends_at) <= now && ['trimis', 'sters'].includes(r.metrici_state)) return { h: (new Date(r.ends_at) - new Date(r.starts_at)) / 3600000, real: true, noShow: true };
  return { h: (new Date(r.ends_at) - new Date(r.starts_at)) / 3600000, real: false };
}

function carSVG(x, y, w, h, mw = 24, mh = 42) {
  const cw = Math.min(w * .62, mw), ch = Math.min(h * .84, mh), l = x + (w - cw) / 2, t = y + (h - ch) / 2, r = l + cw, b = t + ch, cx = x + w / 2, f = t + ch * .3, k = b - ch * .2;
  return `<g class="car"><rect x="${l}" y="${t}" width="${cw}" height="${ch}" rx="${cw * .38}"/><path d="M${l + 2} ${f + 2} Q${cx} ${f - 5} ${r - 2} ${f + 2} M${l + 2.5} ${k} Q${cx} ${k + 4} ${r - 2.5} ${k} M${l + 2} ${f + 2} V${k} M${r - 2} ${f + 2} V${k} M${l} ${f} h-2.5 M${r} ${f} h2.5"/></g>`;
}
// cele ocupate acum: mașinuțe puse pe locuri alese la întâmplare (stabil pentru aceleași rezervări) – nu există locuri dedicate
function busyPick(n, seed = '') {
  let h = 2166136261; for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const rnd = () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; };
  const a = [...ALL_SPOTS]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return new Set(a.slice(0, Math.min(n, a.length)));
}
// harta = planul de acces desenat de Gelu (16.12.2026; din 29.12.2026 vizitatorii intră pe banda 1, unde paza ridică bariera): banda 1, aleea principală, locurile dintre A1a și A1b; locurile de vizitatori sunt colorate după ocupare
// coordonatele vin din planul original (1280 × 704); V7 și locul PK de lângă el sunt gri, ca locurile care nu se rezervă
const G_SPOTS = [...[336, 394, 452, 510, 568, 626].map(y => [733, y]), ...[278, 336, 394, 452, 510, 568, 626].map(y => [945, y])];
const gArr = (x, y, rot, sc = 0.92, cls = 'g-arr') => `<path class="${cls}" d="M-14 0 H13 M3 -10 L13 0 L3 10" transform="translate(${x} ${y}) rotate(${rot}) scale(${sc})"/>`;
function mapSVG({ busy = new Set() } = {}) {
  const R = (x, y, w, h, rx, cls) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" class="${cls}"/>`;
  const T = (x, y, s, cls, txt, rot = 0, extra = '') => `<text x="${x}" y="${y}" font-size="${s}" class="${cls}"${rot ? ` transform="rotate(${rot} ${x} ${y})"` : ''}${extra}>${txt}</text>`;
  let g = '';
  // locuri care nu sunt de vizitatori (gri)
  for (let i = 0; i < 7; i++) g += R(97 + i * 47, 18, 40, 71, 7, 'g-off');
  [490, 539, 588, 637].forEach(y => { g += R(340, y, 78, 42, 7, 'g-off'); });
  [392, 441, 490, 539, 588, 637].forEach(y => { g += R(448, y, 78, 42, 7, 'g-off'); });
  g += R(733, 220, 104, 50, 9, 'g-off') + R(733, 278, 104, 50, 9, 'g-off');
  // primul loc de lângă A1b: rezervat pentru curier / taxi
  g += `<g role="img" aria-label="Loc rezervat pentru curier sau taxi">${R(945, 220, 104, 50, 9, 'g-res')}${T(997, 241, 18, 'g-res-t', 'Rezervat')}${T(997, 260, 18, 'g-res-t', 'curier/taxi')}</g>`;
  // blocuri, Gatehouse, Pază
  g += R(558, 224, 129, 455, 16, 'g-bld') + T(632, 451, 30, 'g-bl', 'Bloc A1a', -90, ' data-notr');
  g += R(1095, 224, 129, 455, 16, 'g-bld') + T(1169, 451, 30, 'g-bl', 'Bloc A1b', -90, ' data-notr');
  g += `<rect x="95" y="105" width="193" height="142" rx="14" class="g-gate"/>` + T(191, 185, 25, 'g-gl', 'Gatehouse', 0, ' data-notr');
  g += `<rect x="156" y="500" width="140" height="178" rx="14" class="g-gate"/>` + T(226, 598, 25, 'g-gl', 'Pază');
  // locurile de vizitatori: verde = liber, alb cu mașină roșie = ocupat
  ALL_SPOTS.forEach((s, i) => {
    const [x, y] = G_SPOTS[i] || [], w = 104, h = 50; if (x == null) return;
    const b = busy.has(s), cx = x + w / 2, cy = y + h / 2;
    g += `<g class="sp ${b ? 'busy' : 'free'}" role="img" aria-label="${b ? 'Loc ocupat' : 'Loc liber pentru vizitatori'}"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="9"/>${b ? `<g transform="translate(${cx} ${cy}) rotate(90) scale(1.4) translate(${-cx} ${-cy})">${carSVG(cx - 25, cy - 61, 50, 122, 24, 54)}</g>` : ''}</g>`;
  });
  // drumuri
  g += R(16, 18, 62, 662, 7, 'g-road');
  g += `<path class="g-road" d="M48 284 H300 Q317 284 328 271 L469 95 Q486 74 510 74 H1246 Q1260 74 1260 88 V184 Q1260 198 1246 198 H522 L360 444 Q346 470 313 470 H48Z"/>` + R(847, 153, 88, 525, 0, 'g-road');
  g += `<path class="g-lane" d="M78 346 H312 Q334 346 348 328 L491 149 Q502 136 518 136 H1244"/><path class="g-lane g-lane-s" d="M78 408 H308"/>`;
  // pe alee: semnul de 10 km/h la intrare, apoi câte o săgeată pe fiecare sens, aliniate (cea de jos e după aleea dintre A1a și A1b)
  g += gArr(830, 106, 180) + gArr(1110, 106, 180) + gArr(1110, 167, 0) + gArr(405, 215, 129);
  g += `<g class="g-sign" role="img" aria-label="Limită de viteză 10 km/h"><circle cx="622.5" cy="105" r="23"/>${T(622.5, 113, 22, 'g-sign-t', '10')}</g>`;
  g += gArr(100, 315, 180) + gArr(100, 384, 0) + T(167, 323, 21, 'g-cap', 'Ieșire') + gArr(291, 315, 180);
  g += T(167, 374, 21, 'g-cap', 'Banda 2') + T(167, 395, 18, 'g-cap g-thin', 'Locatari') + gArr(291, 384, 0) + T(118, 491, 18, 'g-cap g-thin', 'Vizitatori');
  // bariere (linii roșii punctate între stâlpi) și stâlpișorii dintre benzi
  [290, 352, 414].forEach(y => { g += `<path class="g-bar-w" d="M257 ${y}v50"/><path class="g-bar" d="M257 ${y}v50"/><circle cx="257" cy="${y}" r="4.7" class="g-post"/><circle cx="257" cy="${y + 50}" r="4.7" class="g-post"/>`; });
  for (let i = 0; i < 10; i++) g += `<circle cx="${85 + i * 16}" cy="408" r="4.3" class="g-bollard"/>`;
  // traseul: banda 1 → aleea principală → la dreapta între A1a și A1b
  const route = 'M205 439 H308 Q335 439 350 415 L492 188 Q505 167 530 167 H865 Q891 167 891 193 V462';
  g += `<path class="g-route-o" d="${route}"/><path class="g-route" d="${route}"/>`;
  g += `<rect x="29" y="415" width="209" height="48" rx="24" class="g-pill"/>` + T(113, 448, 26, 'g-pill-t', 'BANDA 1', 0, ' letter-spacing="1.2"') + gArr(203, 439, 0, 1, 'g-arr g-arr-w');
  g += [[304, 439, 0], [421, 301.5, -58], [659, 167, 0], [798, 167, 0], [891, 317, 90]].map(([x, y, r]) => `<path class="g-chev" d="M-4 -6 L3 0 L-4 6" transform="translate(${x} ${y}) rotate(${r})"/>`).join('');
  g += `<path class="g-head" d="M882.5 453 H873 L891 486 L909 453 H899.5"/>`;
  return `<svg class="map gmap" viewBox="0 0 1280 704" role="group" aria-label="Planul de acces: intră pe banda 1, urmează aleea principală, apoi virează la dreapta între blocurile A1a și A1b, unde sunt locurile pentru vizitatori"><g text-anchor="middle">${g}</g></svg>`;
}

// câte locuri sunt ocupate acum și care se desenează ocupate pe hartă
function spotsNow(occ, now) {
  const active = occ.filter(o => new Date(o.starts_at) <= now && new Date(o.ends_at) > now), n = Math.min(active.length, SPOTS_N);
  return { busy: busyPick(n, active.map(o => o.starts_at + o.spot_code).sort().join('|')), free: SPOTS_N - n };
}
async function pageParking() {
  const now = new Date(), from = new Date(now.getTime() - 86400000), to = new Date(now.getTime() + 31 * 86400000 - 86400000);
  const { data: occ, error } = await sb.rpc('spot_occupancy', { p_from: from.toISOString(), p_to: to.toISOString() });
  if (error) throw error;
  S.cache.occ = occ || [];
  const { busy, free } = spotsNow(S.cache.occ, now);
  const can = S.units.length > 0;
  // sus harta, dedesubt locurile libere + butonul și linkul pentru vizitatori, apoi rezervările mele (nu mai e pagină separată)
  return `<div class="head pk-head"><h1>Parcare vizitatori</h1></div>
  <div class="card pk-map"><div class="mapscroll">${mapSVG({ busy })}</div></div>
  <div class="pk-row">
  <div class="card pkhero">
    <div class="pkcount"><span class="n">${free}<span class="of">/${SPOTS_N}</span></span><span class="l">${free === 1 ? 'loc liber acum' : 'locuri libere acum'}</span></div>
    <p class="pk-note">Vizitatorul poate parca pe orice loc liber marcat cu verde pe hartă. Locurile nu sunt dedicate. Locul marcat cu roșu e doar pentru curier sau taxi.</p>
    ${can ? `<button class="btn big pkbtn" type="button" data-act="pk-new">${ic('parking')} Rezervă loc de parcare</button>` : '<p class="err">Nu ai nicio unitate legată de cont, deci nu poți rezerva încă.</p>'}
  </div>
  ${can ? await visitorLinkCard() : ''}</div>
  ${can ? await pageHistory(true) : ''}`;
}

/* link pentru vizitatori: vizitatorul își face singur rezervarea, fără cont */
const pubURL = t => `${location.origin}${location.pathname}#v-${t}`;
async function visitorLinkCard() {
  const unit = S.cache.linkUnit || S.units[0].code;
  if (!S.cache.vlink || S.cache.vlink.unit !== unit || new Date(S.cache.vlink.exp) <= new Date()) {
    const { data, error } = await sb.rpc('visitor_link_now', { p_unit: unit });
    if (error) return `<div class="card"><p class="err">${esc(errMsg(error))}</p></div>`;
    S.cache.vlink = { unit, token: data.token, exp: data.expires_at };
  }
  const url = pubURL(S.cache.vlink.token);
  return `<div class="card stack"><div class="row between"><h2 class="ct">Linkul tău pentru vizitatori</h2>${ic('link')}</div>
    ${S.units.length > 1 ? `<label class="f">Unitatea<select id="vl-unit">${S.units.map(u => `<option ${u.code === unit ? 'selected' : ''}>${esc(u.code)}</option>`).join('')}</select></label>` : ''}
    <p class="muted small">Linkul e doar al unității ${esc(unit)}. Trimite-l pe WhatsApp cui vine la tine (părinți, prieteni, meseriași). Își rezervă singuri un loc și își scriu numărul mașinii, fără cont.</p>
    <div class="linkbox"><code>${esc(url)}</code><button class="btn sm" type="button" data-act="copy" data-t="${esc(url)}">${ic('copy')} Copiază</button></div>
    <p class="muted small">Linkul e valabil până ${fmtDT(S.cache.vlink.exp)}. După aceea apare automat aici un link nou.</p></div>`;
}

// nota de informare GDPR (în română); fără bifă de acord: prelucrarea nu se bazează pe consimțământ
// se citește în aplicație (gdpr.html), peste pagina curentă: în aplicația instalată, PDF-ul deschis direct nu avea cale de întoarcere
const gdprLink = () => `<a href="gdpr.pdf" data-act="gdpr">Nota de informare GDPR</a>`;
async function openGdpr() {
  if (document.getElementById('gdpr')) return;
  const from = document.activeElement, w = document.createElement('div'); w.id = 'gdpr';
  w.setAttribute('role', 'dialog'); w.setAttribute('aria-modal', 'true'); w.setAttribute('aria-label', 'Nota de informare GDPR');
  w.innerHTML = `<div class="gdpr-top"><button class="btn quiet" type="button">‹ <span>Înapoi</span></button></div><div class="gdpr-body" data-notr lang="ro">Se încarcă…</div>`;
  document.body.appendChild(w); document.body.classList.add('gdpr-on');
  history.pushState({ gdpr: 1 }, ''); // butonul „înapoi” al telefonului închide nota, nu aplicația
  const close = () => { w.remove(); document.body.classList.remove('gdpr-on'); removeEventListener('popstate', close); document.removeEventListener('keydown', esc1); from?.focus?.({ preventScroll: true }); };
  const esc1 = e => { if (e.key === 'Escape') history.back(); };
  addEventListener('popstate', close); document.addEventListener('keydown', esc1);
  const bk = w.querySelector('button'); bk.addEventListener('click', () => { bk.disabled = true; history.back(); }); bk.focus();
  const box = w.querySelector('.gdpr-body');
  try { const r = await fetch('gdpr.html?v=1'); if (!r.ok) throw 0; box.innerHTML = await r.text(); }
  catch { box.removeAttribute('data-notr'); box.textContent = 'Nu am putut încărca nota. Verifică internetul și încearcă din nou.'; }
}
/* pagina publică a vizitatorului (#v-<token>) – nu cere login */
// vizitatorul își regăsește rezervarea când redeschide linkul pe același telefon (ca să poată schimba numărul)
const vizKey = t => 'viz:' + t;
function vizSave(t, r) { try { r ? localStorage.setItem(vizKey(t), JSON.stringify(r)) : localStorage.removeItem(vizKey(t)); } catch { } }
function vizLoad(t) { try { const r = JSON.parse(localStorage.getItem(vizKey(t)) || 'null'); if (r?.id && new Date(r.ends_at) > new Date()) return r; vizSave(t); } catch { } return null; }
function plateModal(id, plate, token) {
  openModal(`<form class="modal card stack" id="np-form" role="dialog" aria-modal="true" aria-label="Schimbă numărul mașinii"><h2>Schimbă numărul mașinii</h2>
   <label class="f">Numărul corect<input id="np-plate" required maxlength="14" autocomplete="off" autocapitalize="characters" value="${esc(plate)}"></label>
   <p class="muted small">Se poate schimba până când mașina intră în parcare.</p><p class="err" id="np-err"></p>
   <div class="row" style="justify-content:flex-end"><button type="button" class="btn ghost" data-act="m-close">Renunță</button><button class="btn" type="submit">Salvează</button></div></form>`, w => {
    w.querySelector('#np-form').addEventListener('submit', oData(async e => {
      e.preventDefault();
      const p = plateNorm(w.querySelector('#np-plate').value), err = w.querySelector('#np-err');
      if (p.length < 4 || p.length > 10) { err.textContent = 'Scrie numărul mașinii, de exemplu B 123 ABC.'; return; }
      const { error } = await sb.rpc('schimba_numar', { p_id: id, p_plate: p, p_token: token || null });
      if (error) { err.textContent = errMsg(error); return; }
      if (token && S.pubDone) { S.pubDone = { ...S.pubDone, plate: p }; vizSave(token, S.pubDone); }
      closeModal(); toast('Numărul mașinii a fost schimbat.'); render();
    }));
  });
}
async function pagePublic(token) {
  const wrap = inner => `<div class="pub"><div class="wrap"><div class="row between">${brand(48)}${langBtn()}</div>${inner}</div></div>`;
  if (!S.pubDone && (S.pubDone = vizLoad(token))) S.pubConf = { confirmat: true };
  if (S.pubDone) {
    const r = S.pubDone;
    const c = S.pubConf, ok = c && (c.confirmat || c.necunoscut);
    return wrap(`<div class="card stack">${!c ? b2WaitHTML() : ok ? '<span class="chip ok" style="align-self:flex-start">Rezervare confirmată</span>' : '<span class="chip warn" style="align-self:flex-start">Rezervare înregistrată</span>'}<h2>Ai loc în parcarea de vizitatori</h2>${banda1Warn(c)}
      <p>${fmtDT(r.starts_at)} → ${fmtDT(r.ends_at)}</p><div class="row" style="gap:12px">${plateHTML(r.plate)}${r.id ? `<button class="btn ghost sm" type="button" data-act="res-plate" data-id="${r.id}" data-p="${esc(r.plate)}" data-t="1">Schimbă numărul</button>` : ''}</div>
      <div class="note">${ic('gate')}<span>Camera citește numărul mașinii la intrare, iar paza îți ridică bariera. Parchează pe orice loc liber pentru vizitatori (cele colorate de pe hartă). Când ieși, numărul se scoate din barieră. Se taxează orele reale petrecute în parcare, la apartamentul care te-a invitat.</span></div>
      <div class="b2modal stack">${banda1Info()}</div>
      <p class="muted small">Locurile de vizitatori sunt între blocurile A1a și A1b, intrarea din aleea principală.</p><div class="mapscroll">${mapSVG()}</div>
      <button class="btn ghost" type="button" data-act="pub-again">Fă altă rezervare</button></div>`);
  }
  const { data: info } = await sb.rpc('visitor_link_info', { p_token: token });
  if (!info) return wrap(`<div class="card stack"><h2>Linkul nu mai este valabil</h2><p class="muted">Cere un link nou de la persoana la care vii în vizită.</p></div>`);
  const d = nowMin(), e = new Date(d.getTime() + 1 * 3600000), max = new Date(Date.now() + 30 * 86400000);
  return wrap(`<form class="card stack" id="pub-form"><h2>Rezervă un loc pentru vizitatori</h2><p class="muted">Vii în vizită la <b>${esc(info.unit)}</b>. Completează datele și primești un loc.</p>
    <div class="form-grid">
      <label class="f">Numele tău<input id="pb-name" required maxlength="80" autocomplete="name"></label>
      <label class="f">Telefon<input id="pb-phone" type="tel" required maxlength="30" autocomplete="tel" inputmode="tel" placeholder="ex. 0722 123 456"></label>
      <label class="f full">Numărul mașinii<input id="pb-plate" required placeholder="B 123 ABC" autocomplete="off"></label>
      <label class="f">Ziua sosirii<input id="pb-date" type="date" value="${dateInput(d)}" min="${dateInput(new Date())}" max="${dateInput(max)}" required></label>
      <label class="f">Ora sosirii<input id="pb-from" type="time" step="60" value="${hhmm(d)}" required></label>
      <label class="f">Ziua plecării<input id="pb-end" type="date" value="${dateInput(e)}" min="${dateInput(new Date())}" max="${dateInput(max)}" required></label>
      <label class="f">Ora plecării<input id="pb-to" type="time" step="60" value="${hhmm(e)}" required></label>
      <p class="muted small full">Stai mai multe zile? Alege altă zi a plecării (maximum 7 zile). Cost: ${(TARIF?.lei_pe_ora ?? 5)} lei/oră ${TVA_TXT}, maximum ${(TARIF?.lei_pe_ora ?? 5) * (TARIF?.ore_plafon ?? 10)} lei la 24 de ore, plătit de apartamentul care te-a invitat.</p>
    </div><p class="err" id="pb-err"></p>
    <button class="btn" type="submit" ${S.busy ? 'disabled' : ''}>${S.busy ? 'Se rezervă…' : 'Rezervă'}</button>
    <p class="muted small">Datele tale sunt folosite doar pentru accesul în parcare. ${gdprLink()}</p></form>`);
}
// rezervări cu cel mult 30 de zile înainte: datele de după limită nu se pot alege (fără mesaj)
const maxDay = () => dateInput(new Date(Date.now() + 30 * 86400000));
const clampDay = el => { if (el && el.value && el.value > el.max) el.value = el.max; };
// linkul public: când se mută sosirea, plecarea se mută odată cu ea
function pubFollow() {
  const g = id => document.getElementById(id), at = (d, t) => new Date(`${g(d).value}T${g(t).value}`); if (!g('pb-date')) return;
  let dur = at('pb-end', 'pb-to') - at('pb-date', 'pb-from');
  const move = () => { const s = at('pb-date', 'pb-from'); if (isNaN(s)) return; const e = new Date(s.getTime() + dur); g('pb-end').min = g('pb-date').value; g('pb-end').value = dateInput(e); g('pb-to').value = hhmm(e); };
  const keep = () => { const d = at('pb-end', 'pb-to') - at('pb-date', 'pb-from'); if (d > 0) dur = d; };
  ['pb-date', 'pb-from'].forEach(i => g(i).addEventListener('change', move)); ['pb-end', 'pb-to'].forEach(i => g(i).addEventListener('change', keep));
}
async function onPubSubmit(e) {
  e.preventDefault();
  ['pb-date', 'pb-end'].forEach(i => clampDay(document.getElementById(i)));
  const v = id => document.getElementById(id).value.trim(), err = document.getElementById('pb-err'); err.textContent = '';
  const s = new Date(`${v('pb-date')}T${v('pb-from')}`), en = new Date(`${v('pb-end') || v('pb-date')}T${v('pb-to')}`), plate = plateNorm(v('pb-plate'));
  if (plate.length < 4 || plate.length > 10) { err.textContent = 'Scrie numărul mașinii, de exemplu B 123 ABC.'; return; }
  if (v('pb-phone').replace(/\D/g, '').length < 9) { err.textContent = 'Scrie numărul de telefon, de exemplu 0722 123 456.'; return; }
  if (inPast(s)) { err.textContent = 'Ora sosirii a trecut. Alege ora de acum sau mai târziu.'; return; }
  if (!(s < en)) { err.textContent = 'Plecarea trebuie să fie după sosire.'; return; }
  if (en - s > 7 * 86400000) { err.textContent = 'Poți rezerva maximum 7 zile.'; return; }
  S.busy = true;
  const { data, error } = await sb.rpc('visitor_book', { p_token: S.param, p_plate: plate, p_name: v('pb-name'), p_phone: v('pb-phone'), p_starts: s.toISOString(), p_ends: en.toISOString() });
  S.busy = false;
  if (error) { err.textContent = errMsg(error); return; }
  S.pubDone = data; S.pubConf = null; vizSave(S.param, data); render(); window.scrollTo(0, 0);
  const res = data.id ? await asteaptaBariera(data.id, S.param) : { confirmat: true, necunoscut: true };
  if (S.pubDone !== data) return;
  S.pubConf = res; await render(); openModal(banda1Modal(res));
}

/* confirmarea la barieră + fereastra „Banda 1” (propunerea lui Gelu, 16.12.2026; din 29.12.2026 vizitatorii intră pe banda 1)
   Rezervarea e deja salvată; aici doar așteptăm (max. 45 s) să ajungă în bariera Metrici și în contul „Rezervari Vizitatori”.
   Dacă nu ajunge, omul e avertizat; serverul reîncearcă singur la 2 minute (nu se creează altă rezervare). */
const B2_WAIT_MS = 45000;
async function asteaptaBariera(id, token = null) {
  const end = Date.now() + B2_WAIT_MS; let last = null;
  while (Date.now() < end) {
    const { data, error } = await sb.rpc('rezervare_bariera', { p_id: id, p_token: token });
    if (error || !data) return last || { confirmat: false, necunoscut: true };
    last = data;
    if (data.confirmat || data.bariera?.ok === false) return data; // confirmată sau serverul barierei nu răspunde: nu mai așteptăm
    await new Promise(r => setTimeout(r, 2000));
  }
  return last;
}
const b2WaitHTML = () => `<div class="b2-wait"><span class="b2-spin" aria-hidden="true"></span><span>Se confirmă rezervarea...</span></div>`;
function banda1Info() {
  return `<img src="banda-1.webp" width="1672" height="941" alt="Intrarea în complex: banda 1, pentru vizitatori, e în dreapta stâlpișorilor, lângă pază">
    <p class="b2-lane">Intrarea se face pe BANDA 1 - vizitatori</p>`;
}
function banda1Warn(res) {
  if (!res || res.confirmat || res.necunoscut) return '';
  return `<div class="b2-note">${ic('gate')}<span>${res.bariera?.ok === false ? 'Bariera automată nu răspunde momentan.' : 'Bariera nu a confirmat încă rezervarea.'} Rezervarea e salvată, iar paza o vede în listă și ridică bariera.</span></div>`;
}
function banda1Modal(res) {
  const ok = !res || res.confirmat || res.necunoscut;
  return `<div class="modal b2modal" role="dialog" aria-modal="true" aria-labelledby="b2-h">
    <h2 id="b2-h" class="${ok ? 'b2-ok' : 'b2-warn'}">${ok ? '✓ Rezervare confirmată!' : 'Rezervare înregistrată'}</h2>
    ${banda1Warn(res)}${banda1Info()}
    <button class="btn" type="button" data-act="b2-ok">Am înțeles</button></div>`;
}

/* fereastra de rezervare */
function nextFree(spot, start, durMs) {
  let s = new Date(start);
  for (let i = 0; i < 60; i++) {
    const e = new Date(s.getTime() + durMs), c = (S.cache.occ || []).filter(o => o.spot_code === spot && clashes(o, s, e));
    if (!c.length) return s;
    s = roundUp30(new Date(Math.max(...c.map(o => new Date(o.ends_at).getTime()))));
  }
  return s;
}
function openPk() {
  const s = nowMin(), e = new Date(s.getTime() + 1 * 3600000); // implicit 1 oră
  // implicit „Câteva ore”; dacă ora de plecare e mai mică decât cea de sosire, înseamnă a doua zi
  S.pk = { mode: 'ore', date: dateInput(s), from: hhmm(s), endDate: dateInput(e), to: hhmm(e), plate: '', guest: '', unit: S.units[0]?.code, dur: 3600000 };
  showPk();
}
const freeSpotsIn = (s, e) => ALL_SPOTS.filter(sp => !(S.cache.occ || []).some(o => o.spot_code === sp && clashes(o, s, e)));
function pkRange() {
  const p = S.pk, s = new Date(`${p.date}T${p.from || '00:00'}`), e = new Date(`${p.mode === 'zile' ? (p.endDate || p.date) : p.date}T${p.to || '00:00'}`);
  if (p.mode !== 'zile' && p.from && p.to && e <= s) e.setDate(e.getDate() + 1); // peste miezul nopții, în aceeași rezervare de câteva ore
  return { s, e };
}
function pkStatusHTML() {
  const p = S.pk, { s, e } = pkRange();
  if (!(p.from && p.to) || !(s < e)) return '<p class="err">Plecarea trebuie să fie după sosire.</p>';
  if (e - s > 7 * 86400000) return '<p class="err">Poți rezerva maximum 7 zile.</p>';
  if (e <= new Date()) return '<p class="err">Intervalul ales e deja în trecut.</p>';
  if (inPast(s)) return '<p class="err">Ora sosirii a trecut. Alege ora de acum sau mai târziu.</p>';
  if (!freeSpotsIn(s, e).length) return '<div class="note" style="background:var(--bad-soft)"><span><b style="color:var(--bad)">Toate locurile sunt rezervate</b> în intervalul ales. Alege altă oră.</span></div>';
  if (p.mode !== 'zile' && dateInput(e) !== dateInput(s)) return `<p class="muted small">Plecarea e a doua zi, ${fmtDT(e)}.</p>`;
  return '';
}
const pkIsDur = h => { const { s, e } = pkRange(); return S.pk.mode !== 'zile' && e - s === h * 3600000; };
// plecarea = sosirea + durata aleasă
function pkSetEnd(s, ms) { const e = new Date(s.getTime() + ms); S.pk.dur = ms; S.pk.endDate = dateInput(e); S.pk.to = hhmm(e); }
// scrie valorile în fereastra deschisă, fără s-o refacă (pe telefon refacerea pierdea atingeri și poziția de derulare)
function pkSync() {
  const p = S.pk, w = document.getElementById('pk-wrap'); if (!p || !w) return;
  const set = (id, v) => { const el = w.querySelector('#' + id); if (el && el.value !== v) el.value = v; };
  set('pm-date', p.date); set('pm-from', p.from); set('pm-to', p.to); set('pm-plate', p.plate);
  const en = w.querySelector('#pm-end'); if (en) { en.min = p.date; set('pm-end', p.endDate); }
  w.querySelectorAll('[data-act="pk-dur"]').forEach(b => b.setAttribute('aria-pressed', pkIsDur(+b.dataset.h)));
  w.querySelectorAll('[data-act="pk-plate"]').forEach(b => b.setAttribute('aria-pressed', plateNorm(p.plate) === b.dataset.p));
  w.querySelector('#pk-status').innerHTML = pkStatusHTML();
}
function onPkField(id) {
  readPk(); const p = S.pk; if (!p) return;
  // se mută sosirea: plecarea se mută odată cu ea, cu aceeași durată
  if ((id === 'pm-date' || id === 'pm-from') && p.from) pkSetEnd(new Date(`${p.date}T${p.from}`), p.dur);
  else if (id === 'pm-to' || id === 'pm-end') { const { s, e } = pkRange(); if (e > s) p.dur = e - s; }
  pkSync();
}
async function pkModalHTML() {
  await tarif();
  const p = S.pk;
  // istoricul numerelor folosite la rezervări (la început gol)
  if (!S.cache.myPlates) {
    const { data } = await sb.from('reservations').select('plate, created_at').eq('created_by', S.me.id).order('created_at', { ascending: false }).limit(60);
    S.cache.myPlates = [...new Set((data || []).map(r => r.plate).filter(Boolean))].slice(0, 8);
  }
  const today = dateInput(new Date()), max = dateInput(new Date(Date.now() + 30 * 86400000));
  return `<div class="modal-bg" data-act="pk-close"></div><form class="modal pkmodal" id="pk-form" role="dialog" aria-modal="true" aria-labelledby="pk-h">
  <div class="row between"><h2 id="pk-h">Rezervă</h2><button type="button" class="btn quiet sm" data-act="pk-close" aria-label="Închide">${ic('x')}</button></div>
  ${S.units.length > 1 ? `<label class="f">Pentru apartamentul<select id="pm-unit">${S.units.map(u => `<option ${u.code === p.unit ? 'selected' : ''}>${esc(u.code)}</option>`).join('')}</select></label>` : ''}
  <div class="row" style="gap:12px"><span class="muted small">Cât timp?</span><div class="seg" style="min-width:240px">${[['ore', 'Câteva ore'], ['zile', 'Mai multe zile']].map(([k, l]) => `<button type="button" data-act="pk-mode" data-m="${k}" aria-pressed="${p.mode === k}">${l}</button>`).join('')}</div></div>
  ${p.mode === 'zile' ? `<div class="form-grid"><label class="f">Ziua sosirii<input type="date" id="pm-date" class="pm-f" value="${p.date}" min="${today}" max="${max}"></label><label class="f">Ora sosirii<input type="time" id="pm-from" class="pm-f" value="${p.from}" step="60"></label>
   <label class="f">Ziua plecării<input type="date" id="pm-end" class="pm-f" value="${p.endDate}" min="${p.date}"></label><label class="f">Ora plecării<input type="time" id="pm-to" class="pm-f" value="${p.to}" step="60"></label></div>`
    : `<div class="form-grid fg3"><label class="f">Ziua<input type="date" id="pm-date" class="pm-f" value="${p.date}" min="${today}" max="${max}"></label><label class="f">De la<input type="time" id="pm-from" class="pm-f" value="${p.from}" step="60"></label><label class="f">Până la<input type="time" id="pm-to" class="pm-f" value="${p.to}" step="60"></label></div>
   <div class="row" style="gap:6px">${[1, 2, 3, 4, 6].map(h => `<button type="button" class="chip pick" data-act="pk-dur" data-h="${h}" aria-pressed="${pkIsDur(h)}">${h} ${h === 1 ? 'oră' : 'ore'}</button>`).join('')}</div>`}
  <div id="pk-status">${pkStatusHTML()}</div>
  <div class="stack" style="gap:6px">
   ${S.cache.myPlates.length ? `<div class="row">${S.cache.myPlates.map(pl => `<button type="button" class="chip pick" data-act="pk-plate" data-p="${esc(pl)}" aria-pressed="${plateNorm(p.plate) === pl}">${esc(pl)}</button>`).join('')}</div>` : ''}
   <div class="form-grid"><label class="f">${S.cache.myPlates.length ? 'Sau scrie numărul vizitatorului' : 'Numărul mașinii vizitatorului'}<input id="pm-plate" class="pm-f" value="${esc(p.plate)}" placeholder="ex. B 123 ABC" autocomplete="off"></label><label class="f">Cine vine? (opțional)<input id="pm-guest" class="pm-f" value="${esc(p.guest)}" placeholder="ex. părinții, instalator"></label></div></div>
  <p class="err" id="pm-err"></p>
  <div class="row" style="justify-content:flex-end"><button type="button" class="btn quiet" data-act="pk-close">Renunță</button><button class="btn" type="submit">${ic('parking')} Rezervă</button></div></form>`;
}
const pkGone = () => document.querySelectorAll('#pk-wrap').forEach(x => x.remove());
async function showPk() {
  const p = S.pk; if (!p) { pkGone(); return; }
  const html = await pkModalHTML();
  if (S.pk !== p) return; // între timp s-a închis sau s-a deschis alta
  pkGone();
  const w = document.createElement('div'); w.id = 'pk-wrap'; w.innerHTML = html; document.body.appendChild(w);
  w.querySelector('#pk-form').addEventListener('submit', oData(onPkSubmit));
  w.querySelectorAll('.pm-f').forEach(el => el.addEventListener('change', () => onPkField(el.id)));
}
function readPk() {
  const p = S.pk, g = id => document.getElementById(id); if (!p || !g('pm-date')) return;
  clampDay(g('pm-date')); p.date = g('pm-date').value || p.date; p.from = g('pm-from').value; p.to = g('pm-to').value;
  if (g('pm-end')) p.endDate = g('pm-end').value || p.date; p.plate = g('pm-plate').value; p.guest = g('pm-guest').value;
  if (g('pm-unit')) p.unit = g('pm-unit').value;
}
async function onPkSubmit(e) {
  e.preventDefault(); readPk();
  const p = S.pk, err = document.getElementById('pm-err'), { s, e: en } = pkRange(), plate = plateNorm(p.plate);
  err.textContent = '';
  if (inPast(s)) { err.textContent = 'Ora sosirii a trecut. Alege ora de acum sau mai târziu.'; return; }
  if (!(s < en)) { err.textContent = 'Plecarea trebuie să fie după sosire.'; return; }
  if (plate.length < 4) { err.textContent = 'Alege sau scrie numărul mașinii.'; return; }
  if (plate.length > 10) { err.textContent = 'Numărul mașinii pare greșit: are prea multe caractere.'; return; }
  // nu există locuri dedicate: se ia primul loc de vizitatori liber în intervalul ales
  const spot = freeSpotsIn(s, en)[0];
  if (!spot) { err.textContent = 'Toate locurile sunt rezervate în intervalul ales. Alege altă oră.'; return; }
  const btn = e.submitter || document.querySelector('#pk-form button[type=submit]'); if (btn?.disabled) return; if (btn) btn.disabled = true;
  const { data: rz, error } = await sb.from('reservations').insert({ spot_code: spot, unit_code: p.unit || S.units[0]?.code, created_by: S.me.id, source: isAdmin() ? 'admin' : 'app', plate, guest_name: p.guest.trim() || null, starts_at: s.toISOString(), ends_at: en.toISOString() }).select('id').single();
  if (error) { if (btn) btn.disabled = false; err.textContent = errMsg(error); return; }
  S.pk = null; S.cache.myPlates = null; pkGone();
  if (S.route === 'parcare') render();
  // așteptăm confirmarea de la barieră; fereastra de așteptare nu se închide cu clic pe fundal
  openModal(`<div class="modal b2modal" role="status" aria-live="polite">${b2WaitHTML()}</div>`);
  document.querySelector('#m-wrap .modal-bg')?.removeAttribute('data-act');
  const res = await asteaptaBariera(rz.id);
  openModal(banda1Modal(res));
}

/* istoric rezervări */
async function pageHistory(embed = false) {
  const t = await tarif();
  const codes = S.units.map(u => u.code);
  if (!codes.length) return '<div class="head"><h1>Rezervările mele</h1></div><p class="muted">Nu ai nicio unitate legată.</p>';
  const { data, error } = await sb.from('reservations').select('*').in('unit_code', codes).eq('status', 'activa').order('starts_at', { ascending: false }).limit(300);
  if (error) throw error;
  const now = new Date(), H = r => resHours(r, now).h;
  const cost = r => costParcare(H(r), t);
  const gate = r => { const x = resHours(r, now);
    if (r.metrici_state === 'nu_e_cazul' && !r.entered_at) return '';
    if (x.noShow) return ' · <b>nu a venit</b> (se plătesc orele rezervate)';
    if (x.noExit) return ' · ieșirea nu a fost citită (se plătesc orele rezervate)';
    if (r.exited_at && r.exited_at === r.entered_at) return ' · inclusă în cealaltă rezervare a mașinii';
    if (r.entered_at && !r.exited_at) return ` · <b style="color:var(--ok)">în parcare acum</b> (intrat ${hhmm(r.entered_at)})`;
    if (r.entered_at) return ` · intrat ${hhmm(r.entered_at)}, ieșit ${dateInput(new Date(r.entered_at)) === dateInput(new Date(r.exited_at)) ? hhmm(r.exited_at) : fmtDT(r.exited_at)}`;
    if (r.barrier_read_at) return ` · citit la barieră ${hhmm(r.barrier_read_at)}, intrarea nu e confirmată`;
    return ''; };
  const up = data.filter(r => new Date(r.ends_at) > now).reverse(), past = data.filter(r => new Date(r.ends_at) <= now);
  const CANCEL_MS = 3600000; // anulare cu cel puțin o oră înainte (verificat și în baza de date)
  const row = (r, canCancel) => `<div class="item"><span class="grow stack" style="gap:2px"><span>${fmtDT(r.starts_at)} → ${dateInput(new Date(r.starts_at)) === dateInput(new Date(r.ends_at)) ? hhmm(r.ends_at) : fmtDT(r.ends_at)}</span><span class="muted small">${esc(r.guest_name || 'Vizitator')}${r.source === 'link' ? ' · rezervat prin link' : ''} · ${esc(r.unit_code)}${gate(r)}</span></span>${plateHTML(r.plate)}
    <span class="hcost"><span class="small muted">${resHours(r, now).real && !resHours(r, now).noShow ? 'la barieră ' : 'rezervat '}${hTxt(H(r))}</span><b>${resHours(r, now).real && !(r.entered_at && !r.exited_at) ? '' : '≈ '}${lei(cost(r))}</b></span>
    ${!r.entered_at && new Date(r.ends_at) > now ? `<button class="btn quiet sm" data-act="res-plate" data-id="${r.id}" data-p="${esc(r.plate)}">Schimbă numărul</button>` : ''}
    ${canCancel ? `<button class="btn quiet sm" data-act="res-cancel" data-id="${r.id}">Anulează</button>` : ''}</div>`;
  const tot = (l, label, est) => { const h = l.reduce((a, r) => a + H(r), 0), c = l.reduce((a, r) => a + cost(r), 0); return `<div class="tot"><span><b>${label}</b> <span class="muted small">· ${l.length} ${l.length === 1 ? 'rezervare' : 'rezervări'}</span></span><span class="row" style="gap:16px"><span>${hTxt(h)}</span><b style="font-size:20px">${est ? '≈ ' : ''}${lei(c)}</b></span></div>`; };
  const LUNI = ['ianuarie', 'februarie', 'martie', 'aprilie', 'mai', 'iunie', 'iulie', 'august', 'septembrie', 'octombrie', 'noiembrie', 'decembrie'];
  const byMonth = {}; past.forEach(r => { const d = new Date(r.starts_at), k = `${LUNI[d.getMonth()]} ${d.getFullYear()}`; (byMonth[k] ||= []).push(r); });
  return `${embed ? '<div class="stack pk-hist" style="gap:4px"><h2>Rezervările mele</h2><details class="pk-how"><summary>Cum se calculează costul</summary><p class="muted small">' : '<div class="head"><div class="stack" style="gap:4px"><h1>Rezervările mele</h1><p class="muted">'}Rezervările viitoare și cele trecute, cu orele și costul (${t.lei_pe_ora ?? 5} lei/oră ${TVA_TXT}, maximum ${(t.lei_pe_ora ?? 5) * (t.ore_plafon ?? 10)} lei pentru fiecare 24 de ore). Se taxează orele reale de la barieră, de la intrare până la ieșire; până intră mașina se arată orele rezervate. Rezervarea se poate anula cu cel puțin o oră înainte de început; după aceea, dacă vizitatorul nu vine, se plătesc orele rezervate. Suma apare pe întreținere.</p>${embed ? '</details>' : ''}</div>${embed ? '' : `<a class="btn" href="#parcare">${ic('plus')} Rezervare nouă</a></div>`}
  <div class="card stack"><h3>Urmează (${up.length})</h3><div class="list">${up.map(r => row(r, isAdmin() || (!r.entered_at && new Date(r.starts_at) - now > CANCEL_MS))).join('') || '<p class="muted">Nicio rezervare viitoare.</p>'}</div>${up.length ? tot(up, 'Total estimat', true) : ''}</div>
  <div class="card stack"><h3>Trecute (${past.length})</h3>${Object.keys(byMonth).length ? Object.entries(byMonth).map(([m, l]) => `<h4 class="muted" style="margin:6px 0 0;text-transform:capitalize">${m}</h4><div class="list">${l.map(r => row(r, false)).join('')}</div>${tot(l, 'Total ' + m, false)}`).join('') : '<p class="muted">Încă nimic.</p>'}</div>`;
}

/* vehiculele mele */
// zonele parcării (locațiile Metrici)
const ZONE_L = { 'Avalon-Exterior': 'Exterior', 'Avalon-Interior': 'Interior – faza 1', 'Avalon-Interior (faza 2)': 'Interior – faza 2' };
const ZONE_ORD = Object.keys(ZONE_L);
const zoneSort = zs => [...(zs || [])].sort((a, b) => ZONE_ORD.indexOf(a) - ZONE_ORD.indexOf(b));
const zoneTxt = zs => zoneSort(zs).map(z => ZONE_L[z] || z).join(', ');
// aceeași mașină, trecută pe zone diferite (de ex. exterior la unul, subteran la celălalt), apare o singură dată, cu toate locurile ei
const ST_ORD = ['bad', 'warn', 'line', 'ok'];
function vehMerge(list) {
  const out = [];
  for (const v of list) {
    const zs = v.places.map(p => p.location), g = out.find(x => plateNorm(x.plate) === plateNorm(v.plate) && !x.places.some(p => zs.includes(p.location)));
    if (g) { g.recs.push(v); g.places = [...g.places, ...v.places]; g.inside = g.inside || v.inside; g.fam = g.fam || v.fam; }
    else out.push({ id: v.id, plate: v.plate, inside: v.inside, fam: v.fam, places: v.places, recs: [v] });
  }
  return out.sort((a, b) => a.plate.localeCompare(b.plate));
}
const vehBtns = v => `<td class="v-del"><button class="btn quiet sm" data-act="veh-edit" data-id="${v.id}" aria-label="Modifică ${esc(v.plate)}">Modifică</button>${v.inside ? '<span class="small muted">nu se poate șterge cât e în complex</span>' : `<button class="btn quiet sm" data-act="veh-del" data-id="${v.id}" data-p="${esc(v.plate)}" aria-label="Șterge ${esc(v.plate)}">${ic('x')}</button>`}</td>`;
async function pageVehicles() {
  const unit = S.units[0]?.code;
  const [{ data: veh, error }, { data: pk }, { data: vp }, { data: fam }] = await Promise.all([
    sb.from('vehicles').select('*, parking_accounts(metrici_name, spaces, location)').eq('person_id', S.me.id).order('plate'),
    unit ? sb.rpc('my_unit_parking', { p_unit: unit }) : Promise.resolve({ data: null }),
    sb.rpc('my_vehicle_places'), sb.rpc('parcarea_familiei')
  ]);
  if (error) throw error;
  // o singură listă: mașinile mele și ale celorlalți proprietari / membri de familie de pe același apartament
  S.vehList = vehMerge([...(veh || []).map(v => ({ ...v, places: vp?.[v.id] || [] })), ...(fam?.masini || []).map(v => ({ ...v, fam: true }))]);
  S.vehPlaces = Object.fromEntries(S.vehList.map(v => [v.id, v.places]));
  const spaces = pk?.spaces || 0, inside = pk?.inside ?? S.vehList.filter(v => v.inside).length, accounts = spaces ? [1] : [];
  const MS = { de_adaugat: ['Se trimite la barieră…', 'line'], activ: ['Are acces', 'ok'], in_cont: ['Are acces', 'ok'], suspendat: ['Oprit temporar: locurile sunt ocupate', 'warn'], fara_parcare: ['Fără loc de parcare', 'line'], eroare: ['Nu a ajuns la barieră, reîncercăm', 'bad'] };
  const st = v => !v.active ? ['Inactiv', 'line'] : v.expires_at && new Date(v.expires_at) < new Date() ? ['Expirat', 'bad'] : v.source === 'app' ? (MS[v.metrici_state] || MS.de_adaugat) : ['Are acces', 'ok'];
  const rows = S.vehList.map(v => {
    const s = v.recs.map(st).sort((a, b) => ST_ORD.indexOf(a[1]) - ST_ORD.indexOf(b[1]))[0], pl = (S.vehPlaces[v.id] || []).slice().sort((a, b) => ZONE_ORD.indexOf(a.location) - ZONE_ORD.indexOf(b.location));
    const z = zoneTxt([...new Set(pl.map(p => p.location))]);
    return `<tr class="v-row" data-act="veh-edit" data-id="${v.id}" tabindex="0" title="Mută mașina pe altă zonă sau alt loc"><td class="v-pl">${plateHTML(v.plate)}</td><td class="v-acc small">${pl.length ? pl.map(p => `<span data-notr>${esc(p.label)}</span>`).join('<br>') : '<span class="muted">—</span>'}</td><td class="v-zone small">${z ? `<span class="m-only muted">Zona: </span>${esc(z)}` : '<span class="muted">—</span>'}</td>
    <td class="v-st"><span class="chip ${s[1]}">${s[0]}</span></td>
    <td class="${v.inside ? 'v-in' : 'v-out'}">${v.inside ? '<span class="chip ok"><span class="dot"></span><span class="d-only">Da</span><span class="m-only">În complex</span></span>' : '<span class="muted"><span class="d-only">Nu</span><span class="m-only">Nu e în complex</span></span>'}</td>
    ${vehBtns(v)}</tr>`; }).join('');
  return `<div class="head"><div class="stack" style="gap:4px"><h1>Parcarea mea</h1><p class="muted">Mașinile care intră la barieră pe locurile tale de parcare. Proprietarii și membrii de familie din apartament văd și modifică aceeași listă.</p></div><button class="btn" data-act="veh-new">${ic('plus')} Adaugă o mașină</button></div>
  ${accounts.length ? `<div class="note" style="background:var(--accent-soft)">${ic('parking')}<span><b style="color:var(--accent)">${inside} din ${spaces} ${spaces === 1 ? 'loc ocupat' : 'locuri ocupate'}.</b> Pot sta în complex în același timp maximum ${spaces} ${spaces === 1 ? 'mașină' : 'mașini'}; poți avea mai multe înregistrate. Când toate locurile sunt ocupate, celelalte mașini adăugate din aplicație sunt oprite temporar la barieră și pornesc singure când iese o mașină. „În complex” se actualizează automat de la barieră.</span></div>` : '<div class="note"><span>Unitatea ta nu are încă un loc de parcare în evidență. Dacă ai loc de parcare, scrie administrației la <a href="mailto:administrator@asociatieavalon.ro" data-notr><b>administrator@asociatieavalon.ro</b></a>.</span></div>'}
  <div class="card tablewrap"><table class="rep veh"><thead><tr><th>Număr</th><th>Loc de parcare</th><th>Zonă</th><th>Acces la barieră</th><th>În complex</th><th></th></tr></thead><tbody>${rows || '<tr><td colspan="6" class="muted">Nicio mașină înregistrată.</td></tr>'}</tbody></table></div>
`;
}
// fereastra „Adaugă o mașină” / „Mută mașina”: pe fiecare zonă, o bifă și locul de parcare din zona respectivă
// același loc, trecut în două conturi din barieră, apare o singură dată: locul de acum al mașinii, altfel cel mai liber
const uniqSpots = (list, here) => list.filter((o, i) => {
  const same = list.filter(x => x.spot === o.spot);
  return o === (same.find(here) || same.reduce((a, b) => (b.n < a.n ? b : a)));
});
async function vehModal(id) {
  const v = id ? (S.vehList || []).find(x => x.id === id) : null;
  if (id && !v) return;
  const got = v && (v.fam || v.recs.length > 1) ? await Promise.all(v.recs.map(r => sb.rpc('locuri_masina', { p_id: r.id }))) : [await sb.rpc('my_parking_places')];
  const error = got.find(x => x.error)?.error;
  if (error) return toast(errMsg(error));
  const places = [...new Map(got.flatMap(x => x.data || []).map(p => [p.id, p])).values()];
  const cur = v ? (S.vehPlaces?.[v.id] || []) : [];
  const zones = zoneSort([...new Set((places || []).map(p => p.location))]);
  const one = zones.length === 1;
  const optsFor = z => places.filter(p => p.location === z).flatMap(p => (p.spots || []).map(x => ({ id: p.id, ...x })));
  const zoneRow = z => {
    const sel = cur.find(c => c.location === z), here = o => !!sel && sel.id === o.id && sel.label === o.spot;
    // cu mașina în complex se poate schimba doar locul din același cont (bariera nu e atinsă)
    const ps = uniqSpots(optsFor(z).filter(o => !v?.inside || (sel && o.id === sel.id)), here);
    if (!ps.length) return '';
    const on = one || v?.inside || (v ? !!sel : true);
    const pick = ps.find(here) || ps.find(o => o.n < o.max) || ps[0], val = o => esc(o.id + '|' + o.spot);
    const cars = o => `${o.n} din ${o.max} mașini`;
    return `<div class="vh-zrow"><label class="vh-zone"><input type="checkbox" name="vh-zone" value="${esc(z)}"${on ? ' checked' : ''}${one || v?.inside ? ' disabled' : ''}> ${esc(ZONE_L[z] || z)}</label>
      ${ps.length === 1 ? `<span class="vh-one" data-v="${val(ps[0])}"><span data-notr>${esc(ps[0].spot)}</span> <span class="muted small">${cars(ps[0])}</span></span>` : `<select class="vh-place" aria-label="Locul de parcare"${on ? '' : ' disabled'}>${ps.map(o => `<option value="${val(o)}"${o === pick ? ' selected' : ''}${o.n >= o.max && !here(o) ? ' disabled' : ''} data-notr>${esc(o.spot)} · ${o.n}/${o.max}</option>`).join('')}</select>`}</div>`;
  };
  const canSave = !v?.inside || zones.some(z => { const sel = cur.find(c => c.location === z); return sel && optsFor(z).filter(o => o.id === sel.id).length > 1; });
  openModal(`<form class="modal pkmodal" id="veh-form" role="dialog" aria-modal="true" aria-labelledby="vh-h"><div class="row between"><h2 id="vh-h">${v ? 'Modifică mașina' : 'Adaugă o mașină'}</h2><button type="button" class="btn quiet sm" data-act="m-close" aria-label="Închide">${ic('x')}</button></div>
   ${v ? `<div>${plateHTML(v.plate)}</div>` : '<label class="f">Număr de înmatriculare<input id="vh-plate" required placeholder="B 123 ABC" autocomplete="off" autocapitalize="characters"></label>'}
   <fieldset class="vh-zones" id="vh-zones"><legend>Zona și locul de parcare</legend>${zones.length ? zones.map(zoneRow).join('') : '<p class="muted small">Nu ai încă un loc de parcare în evidență.</p>'}</fieldset>
   ${v?.inside ? `<p class="note small">${canSave ? 'Mașina e acum în complex. Poți schimba locul, dar nu și zona, până iese.' : 'Mașina e acum în complex. O poți muta după ce iese.'}</p>` : `<p class="muted small">${v ? 'Mașina se scoate din locurile debifate și intră pe cele noi în câteva secunde.' : 'Mașina intră pe locul ales din fiecare zonă bifată și bariera o recunoaște în câteva secunde.'} Pe un loc poți înregistra maximum 5 mașini.</p>`}
   <p class="err" id="vh-err"></p>
   <div class="row" style="justify-content:flex-end"><button type="button" class="btn ghost" data-act="m-close">Renunță</button><button class="btn" type="submit"${canSave ? '' : ' disabled'}>${v ? 'Salvează' : `${ic('plus')} Adaugă mașina`}</button></div></form>`, w => {
    w.querySelector('#veh-form').addEventListener('submit', oData(e => onVehSave(e, v)));
    w.querySelectorAll('input[name="vh-zone"]').forEach(cb => cb.addEventListener('change', () => { const s = cb.closest('.vh-zrow').querySelector('select'); if (s) s.disabled = !cb.checked; }));
  });
}
async function onVehSave(e, v) {
  e.preventDefault();
  const err = document.getElementById('vh-err');
  const rows = [...document.querySelectorAll('.vh-zrow')];
  const val = rows.filter(r => r.querySelector('input[name="vh-zone"]').checked).map(r => r.querySelector('select')?.value || r.querySelector('.vh-one')?.dataset.v).filter(Boolean);
  const acc = val.map(x => x.slice(0, x.indexOf('|'))), spots = val.map(x => x.slice(x.indexOf('|') + 1));
  if (rows.length && !acc.length) { err.textContent = 'Alege cel puțin o zonă.'; return; }
  let res;
  if (v?.recs.length > 1) res = await sb.rpc('salveaza_masina', { p_ids: v.recs.map(r => r.id), p_accounts: acc, p_spots: spots });
  else if (v) res = await sb.rpc('muta_masina', { p_id: v.id, p_accounts: acc, p_spots: spots });
  else {
    const plate = plateNorm(document.getElementById('vh-plate').value);
    if (plate.length < 4) { err.textContent = 'Numărul pare incomplet.'; return; }
    if (plate.length > 10) { err.textContent = 'Numărul mașinii pare greșit: are prea multe caractere.'; return; }
    res = await sb.rpc('adauga_masina', { p_plate: plate, p_accounts: acc, p_spots: spots });
  }
  if (res.error) { err.textContent = /duplicate|unique|deja în listă/i.test(res.error.message) ? 'Mașina e deja în listă.' : errMsg(res.error); return; }
  closeModal(); S.cache.myPlates = null; toast(v ? 'Mașina a fost mutată.' : 'Mașina a fost adăugată.'); render();
}

/* ---------- pagini (ca în prototip) ---------- */
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();
const LUNI = ['ianuarie', 'februarie', 'martie', 'aprilie', 'mai', 'iunie', 'iulie', 'august', 'septembrie', 'octombrie', 'noiembrie', 'decembrie'];
const isGuardOnly = () => S.me?.access === 'paza';
const blockOf = c => String(c || '').split('.')[0];
const myBlocks = () => [...new Set(S.units.map(u => u.building || blockOf(u.code)))];
const monthKeyOf = d => { d = new Date(d); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; };
const prevMonth = () => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 1); return monthKeyOf(d); };
const monthRange = m => { const [y, mm] = m.split('-').map(Number); return [new Date(y, mm - 1, 1), new Date(y, mm, 1)]; };
const fh = n => (Math.round(n * 10) / 10).toLocaleString('ro-RO');
const timeTxt = r => { const s = new Date(r.starts_at), e = new Date(r.ends_at); return dateInput(s) === dateInput(e) ? `${fmtDate(s)}, ${hhmm(s)}–${hhmm(e)}` : `${fmtDT(s)} → ${fmtDT(e)}`; };
const resCost = r => costParcare(resHours(r).h);
const overMin = r => r.exited_at && new Date(r.exited_at) > new Date(r.ends_at) ? Math.round((new Date(r.exited_at) - new Date(r.ends_at)) / 60000) : (r.visitor_inside && new Date() > new Date(r.ends_at) ? Math.round((new Date() - new Date(r.ends_at)) / 60000) : 0);
const SRC = { app: 'Locatarul', link: 'Vizitatorul (link)', admin: 'Administrația', import: 'Import' };
const OPEN_ST = ['nou', 'in_lucru', 'in_asteptare'];
async function unitsList() {
  if (!S.cache.unitsAll) { const all = []; for (let f = 0; ; f += 1000) { const { data, error } = await sb.from('units').select('code, building, kind').order('code').range(f, f + 999); if (error) throw error; all.push(...(data || [])); if ((data || []).length < 1000) break; } S.cache.unitsAll = all; }
  return S.cache.unitsAll;
}
// locuri de parcare și boxe (inclusiv fostele „locuri de bicicletă”, SD.* și U3*_B*, care sunt de fapt boxe) = unități „anexe” (nu apar la rezervări, tichete, link de vizitatori)
const isAnexa = code => /^(T\d\.P\d+|P\d+|U[13][ab]_|KLAUS |A2b_\d{3}|SD\.)/i.test(code || '');
// filtrul „Zonă” de la Utilizatori: fiecare unitate (și parcările, boxele, spațiile comerciale) stă la blocul ei din units.building; subsolurile și parcarea exterioară sunt comune mai multor blocuri
const BLKL = { U1: 'Subsol U1 (A1a, A1b, A1c)', U3: 'Subsol U3 (A2b, A3b)', Exterior: 'Parcare exterioară (P1–P54)', 'Avalon Estate Vile': 'Vile' };
const BLKO = ['Avalon Estate Vile', 'U1', 'U3', 'Exterior'];
const UGROUP = { ap: { l: 'Apartament / casă / spațiu', ph: 'caută: A1b.3.5, T3.B7, H12', kinds: ['apartament', 'townhouse', 'vila', 'comercial', 'alta'] },
  pk: { l: 'Loc de parcare', ph: 'caută: U1a_063, T3.P6, P51, U3a_010', kinds: ['parcare'] },
  bx: { l: 'Boxă', ph: 'caută: U1a_SD_01, U3a_B001', kinds: ['boxa', 'bicicleta'] } };
const pkKey = c => { const k = String(c || '').toUpperCase().replace(/^KLAUS\s+/, '').replace(/[^A-Z0-9-]/g, ''); const m = k.match(/^(U1[AB]\d{3})[UDI]$/); return m ? m[1] : k; };
async function fetchAll(make) { const all = []; for (let f = 0; ; f += 1000) { const { data, error } = await make().range(f, f + 999); if (error) throw error; all.push(...(data || [])); if ((data || []).length < 1000) break; } return all; }
// datele pentru căutarea unităților: unitățile, cine le ocupă acum, conturile Metrici (cu locurile din nume)
async function unitCtx() {
  const [units, mem, acc] = await Promise.all([unitsList(),
    fetchAll(() => sb.from('unit_members').select('unit_code, relation, until, person_id, people(first_name, last_name, status)').order('unit_code')),
    fetchAll(() => sb.from('parking_accounts').select('id, location, spaces, metrici_name, spots, person_id, people(first_name, last_name)').order('metrici_name'))]);
  const occ = {}; mem.filter(m => (!m.until || new Date(m.until) >= dayStart(new Date())) && m.people?.status !== 'fost').forEach(m => (occ[m.unit_code] ||= []).push(`${REL[m.relation] || ''}: ${fullName(m.people)}`));
  // locurile din conturile Metrici încă nelegate de o persoană (ex. conturile goale create pentru fiecare loc)
  const pkAcc = {}; acc.filter(a => !a.person_id).forEach(a => [...(a.spots || []), a.metrici_name].forEach(sp => { const k = pkKey(sp); if (k && !pkAcc[k]) pkAcc[k] = a.metrici_name; }));
  return { units, occ, acc, pkAcc };
}
const unitLbl = (ctx, u) => ctx.occ[u.code] ? ctx.occ[u.code].join('; ') : u.kind !== 'parcare' ? 'fără titular în aplicație'
  : ctx.pkAcc[pkKey(u.code)] ? `cont Metrici nelegat (${ctx.pkAcc[pkKey(u.code)]})` : 'fără titular în aplicație';
function unitPickers(pre, ctx) {
  return Object.entries(UGROUP).map(([g, G]) => `<div class="f full upick" data-g="${g}"><span>${G.l}</span><input id="${pre}-${g}" list="${pre}-${g}-l" placeholder="${G.ph}" autocomplete="off">
    <datalist id="${pre}-${g}-l">${ctx.units.filter(u => G.kinds.includes(u.kind)).map(u => `<option value="${esc(u.code)}">${esc(unitLbl(ctx, u))}</option>`).join('')}</datalist>
    <div class="uchips" id="${pre}-${g}-c"></div>${g === 'pk' ? `<div class="stack" id="${pre}-pkacc" style="gap:4px"></div>` : ''}</div>`).join('');
}
// alegerea din listă → „cip”; la locuri de parcare arătăm contul Metrici care conține locul (cu bifă de legare)
function wireUnitPickers(w, pre, ctx, personId = null) {
  const sel = { ap: [], pk: [], bx: [] };
  const drawAcc = () => {
    const box = w.querySelector(`#${pre}-pkacc`); if (!box) return;
    const keys = new Set(sel.pk.map(pkKey)), seen = new Set();
    const hits = ctx.acc.filter(a => (a.spots || []).some(s => keys.has(pkKey(s))) || keys.has(pkKey(a.metrici_name)));
    box.innerHTML = hits.filter(a => !seen.has(a.id) && seen.add(a.id)).map(a => {
      const lbl = `${esc(a.metrici_name)} <span class="muted small">· ${esc(PKLOC[a.location] || a.location || '')} · ${a.spaces ?? '?'} ${a.spaces === 1 ? 'loc' : 'locuri'}</span>`;
      if (!a.person_id) return `<label class="sw small"><span>Leagă contul Metrici ${lbl}</span><input type="checkbox" class="pkacc" value="${a.id}" checked></label>`;
      if (a.person_id === personId) return `<span class="small">Contul Metrici ${lbl} e deja legat de această persoană.</span>`;
      return `<span class="small muted">Contul Metrici ${lbl} e legat de ${esc(fullName(a.people))}.</span>`;
    }).join('') || (sel.pk.length ? '<span class="small muted">Nu am găsit în Metrici un cont cu acest loc în nume.</span>' : '');
  };
  const draw = g => { w.querySelector(`#${pre}-${g}-c`).innerHTML = sel[g].map(c => `<span class="uchip" data-notr>${esc(c)}<button type="button" data-rm="${esc(c)}" data-g="${g}" aria-label="Scoate ${esc(c)}">×</button></span>`).join(''); if (g === 'pk') drawAcc(); };
  Object.entries(UGROUP).forEach(([g, G]) => {
    const inp = w.querySelector(`#${pre}-${g}`), ok = ctx.units.filter(u => G.kinds.includes(u.kind)).map(u => u.code);
    const take = force => { const v = inp.value.trim(); if (!v) return; let c = ok.find(x => x.toLowerCase() === v.toLowerCase());
      if (!c && force) { const m = ok.filter(x => x.toLowerCase().includes(v.toLowerCase())); if (m.length === 1) c = m[0]; }
      if (c) { if (!sel[g].includes(c)) sel[g].push(c); inp.value = ''; draw(g); } };
    inp.addEventListener('change', () => take(false)); inp.addEventListener('input', () => take(false));
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); take(true); } });
  });
  w.addEventListener('click', e => { const b = e.target.closest('[data-rm]'); if (!b) return; sel[b.dataset.g] = sel[b.dataset.g].filter(x => x !== b.dataset.rm); draw(b.dataset.g); });
  return { codes: () => [...sel.ap, ...sel.pk, ...sel.bx], accounts: () => [...w.querySelectorAll('.pkacc:checked')].map(x => x.value), pending: () => Object.keys(UGROUP).some(g => w.querySelector(`#${pre}-${g}`).value.trim()) };
}

/* anunțuri – ajutoare */
const ANN_CATS = { Informare: 'line', Eveniment: 'gold', Mentenanță: 'warn', Urgent: 'bad', Lucrări: 'warn' };
const annFor = a => a.in_app !== false && (!a.target_blocks?.length || a.target_blocks.some(b => myBlocks().includes(b)));
// în engleză se arată varianta tradusă, dacă există
const annT = a => isEN() && a.title_en ? a.title_en : a.title_ro, annB = a => isEN() && a.body_en ? a.body_en : a.body_ro;
const audTxt = a => a.target_blocks?.length ? a.target_blocks.map(b => b === 'CEx' ? 'Comitetul executiv (CEx)' : 'Bloc ' + b).join(', ') : 'Toți locatarii';
const EMOJI = '📢 ⚠️ ℹ️ ❗ ✅ ❌ 🆕 📌 📅 🗓️ ⏰ ⏳ 📍 🚗 🅿️ 🚧 🚪 🔑 🔒 🛗 🏠 🏢 🌳 🌸 🍂 ☀️ 🌧️ ❄️ 🔧 🛠️ 💡 🔌 ⚡ 💧 🚿 🔥 🧹 🗑️ ♻️ 📦 📬 ✉️ 📞 💬 📄 💳 💰 🎉 🥳 🎈 🎃 🎄 🎁 🧡 ❤️ 👋 🙏 👍 👏 😊 🙂 🐶 🐱 👶 ☕ ⚽ 🚲'.split(' ');
function mdLite(t) {
  const lines = esc(t || '').split('\n'); let html = '', inUl = false, para = [];
  const inl = x => x.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(^|[^*])\*(?!\s)(.+?)\*(?!\*)/g, '$1<i>$2</i>').replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
  const flush = () => { if (para.length) { html += `<p>${para.map(inl).join('<br>')}</p>`; para = []; } };
  lines.forEach(l => { if (/^\s*[-•]\s+/.test(l)) { flush(); if (!inUl) { html += '<ul>'; inUl = true; } html += `<li>${inl(l.replace(/^\s*[-•]\s+/, ''))}</li>`; } else { if (inUl) { html += '</ul>'; inUl = false; } if (!l.trim()) flush(); else para.push(l); } });
  flush(); if (inUl) html += '</ul>'; return html;
}
// anunțul așa cum îl văd locatarii în aplicație (în română, apoi în engleză)
function annPreviewHTML(d) {
  const en = d.titleEn || d.bodyEn, busy = !!S.cache.trBusy, chip = `<div class="row"><span class="chip ${ANN_CATS[d.kind] || 'line'}">${esc(d.kind)}</span></div>`;
  return `<article class="card stack ann">${chip}<h3 data-notr>${esc(d.title) || '…'}</h3><div class="ann-body" data-notr>${mdLite(d.body)}</div>${d.title || d.body ? '' : '<p class="muted small">Textul anunțului apare aici pe măsură ce scrii.</p>'}</article>
  ${en || busy ? `<article class="card stack ann" data-notr><span class="muted small">English</span>${en ? `<h3>${esc(d.titleEn)}</h3><div class="ann-body">${mdLite(d.bodyEn)}</div>` : '<p class="muted small">Translating…</p>'}</article>` : ''}`;
}
async function latestAnnHTML() {
  const [{ data: ann }, { data: reads }] = await Promise.all([sb.from('announcements').select('*').order('published_at', { ascending: false }).limit(20), sb.from('announcement_reads').select('announcement_id').eq('person_id', S.me.id)]);
  const a = (ann || []).filter(annFor)[0]; if (!a) return '';
  const isNew = !(reads || []).some(r => r.announcement_id === a.id);
  return `<a class="card ann-banner" href="#anunturi">${ic('mega')}<span class="grow stack" style="gap:2px"><span class="row" style="gap:8px">${isNew ? '<span class="chip bad">nou</span>' : ''}<span class="chip ${ANN_CATS[a.kind] || 'line'}">${esc(a.kind)}</span><span class="muted small">${fmtDate(a.published_at)}</span></span><b class="title" data-notr>${esc(annT(a))}</b></span><span class="muted small">Toate anunțurile ›</span></a>`;
}
const docRow = d => `<div class="item">${ic('doc')}<span class="grow stack" style="gap:2px"><span class="title">${esc(d.name)}</span><span class="muted small">${esc(d.category)} · adăugat ${fmtDate(d.created_at)}</span></span>${d.url?.startsWith('storage:') ? `<button class="btn quiet sm" data-act="doc-open" data-p="${esc(d.url.slice(8))}">Deschide</button>` : d.url ? `<a class="btn quiet sm" href="${esc(d.url)}" target="_blank" rel="noopener">Deschide</a>` : '<span class="muted small">fără fișier</span>'}${isAdmin() && S.route === 'documente' ? `<button class="btn quiet sm" data-act="doc-del" data-id="${d.id}" data-p="${d.url?.startsWith('storage:') ? esc(d.url.slice(8)) : ''}" aria-label="Șterge ${esc(d.name)}">${ic('trash')}</button>` : ''}</div>`;
// ora din lista de tichete: azi / ieri / data, mereu cu ora
const fmtWhen = d => { const k = fmtDate(d), y = new Date(); y.setDate(y.getDate() - 1); const w = k === fmtDate(new Date()) ? 'Azi' : k === fmtDate(y) ? 'Ieri' : ''; return `<time datetime="${new Date(d).toISOString()}" title="${fmtDT(d)}">${w ? `<span>${w}</span>` : `<span class="d">${k}</span>`} <b>${fmtTime(d)}</b></time>`; };
// ultimul mesaj din tichet (sau tichetul însuși, dacă nu a răspuns nimeni); schimbările de status nu contează
const tkWhen = t => t.ticket_messages?.[0]?.created_at || t.updated_at || t.created_at;
// tichet deschis la care ultimul mesaj e al locatarului (notele interne nu sunt răspuns); se vede doar la administrație și personal
const tkWaits = t => { if (!(isAdmin() || isStaff()) || !OPEN_ST.includes(t.status)) return false; const m = (t.ticket_messages || []).find(x => !x.internal); return !!m && !m.from_admin && !STAFF.includes(m.author_role); };
const tRow = t => `<a class="item${t.unread ? ' unread' : ''}" href="#tichete/${t.id}" style="color:inherit;text-decoration:none">${t.unread ? '<span class="udot" title="Necitit" aria-label="Necitit"></span>' : ''}<span class="grow stack" style="gap:2px"><span class="title">${esc(t.title)}</span><span class="muted small">${esc(t.code || '')}${t.unit_code ? ' · ' + esc(t.unit_code) : ''} · ${esc(t.category || '')}${isAdmin() && t.author_name ? ' · ' + esc(t.author_name) : ''}</span>${t.ticket_messages?.length > 1 ? `<span class="muted small"><span>${t.ticket_messages[0].internal ? 'Notă internă:' : 'Ultimul răspuns:'}</span> ${t.ticket_messages[0].from_admin ? '<span>Administrație</span>' : `<span data-notr>${esc(t.ticket_messages[0].author_name || '')}</span>`}</span>` : ''}${tkWaits(t) ? '<span class="tk-wait">Așteaptă răspuns</span>' : ''}</span><span class="tk-end">${fmtWhen(tkWhen(t))}<span class="tk-chips">${isUrgent(t) ? '<span class="chip bad">Urgentă</span>' : ''}${t.nAtt ? `<span class="attn" title="Are ${t.nAtt} ${t.nAtt === 1 ? 'fișier atașat' : 'fișiere atașate'}">${ic('clip')}${t.nAtt}</span>` : ''}${stChip(t.status)}</span></span></a>`;
const rRow = r => `<div class="item"><b style="font-family:var(--display);font-size:18px;width:44px">P</b><span class="grow stack" style="gap:2px"><span>${timeTxt(r)} · ${esc(r.unit_code)}</span><span class="muted small">${esc(r.guest_name || 'Vizitator')}${r.source === 'link' ? ' · prin link' : ''}${r.entered_at ? ` · intrat ${hhmm(r.entered_at)}${r.exited_at ? `, ieșit ${hhmm(r.exited_at)}` : ''}` : ''}</span></span>${plateHTML(r.plate)}</div>`;

/* acasă – locatar */
async function pageHome() {
  if (isGuardOnly()) return pageGuard();
  if (isAdmin()) return pageHomeAdmin();
  const now = new Date(), nowI = now.toISOString(), codes = S.units.map(u => u.code);
  const [res, tic, docs, occ, veh, banner] = await Promise.all([
    codes.length ? sb.from('reservations').select('*').in('unit_code', codes).eq('status', 'activa').gt('ends_at', nowI).order('starts_at').limit(1) : Promise.resolve({ data: [] }),
    sb.from('tickets').select('id, code, title, status, category, unit_code, updated_at, created_at').order('updated_at', { ascending: false }).limit(100),
    sb.from('documents').select('*').order('created_at', { ascending: false }).limit(3),
    sb.rpc('spot_occupancy', { p_from: nowI, p_to: new Date(now.getTime() + 60000).toISOString() }),
    sb.from('vehicles').select('id', { count: 'exact', head: true }).eq('person_id', S.me.id),
    latestAnnHTML()
  ]);
  const next = (res.data || [])[0], openT = (tic.data || []).filter(t => OPEN_ST.includes(t.status));
  const busy = new Set((occ.data || []).filter(o => new Date(o.starts_at) <= now && new Date(o.ends_at) > now).map(o => o.spot_code));
  return `<div class="head"><div class="stack" style="gap:4px"><h1>Bună, ${esc(S.me.first_name || '')}!</h1><p class="muted">${esc(S.units.map(u => u.code).join(', ') || 'Nicio unitate legată')} · ${fmtDate(now)}</p></div>
   <div class="row"><a class="btn" href="#parcare">${ic('parking')} Rezervă un loc</a><a class="btn ghost" href="#tichet-nou">${ic('plus')} Tichet nou</a></div></div>
  ${banner}
  <div class="grid g3 stats">
   <div class="card stat"><span class="muted small">Locuri vizitatori libere acum</span><span class="n">${SPOTS_N - busy.size}<span class="muted" style="font-size:26px"> / ${SPOTS_N}</span></span></div>
   <div class="card stat"><span class="muted small">Tichetele mele deschise</span><span class="n">${openT.length}</span></div>
   <div class="card stat"><span class="muted small">Mașini înregistrate</span><span class="n">${veh.count ?? 0}</span></div>
  </div>
  <div class="grid g2">
   <div class="card stack"><div class="row between"><h3>Următoarea rezervare</h3><a class="btn quiet sm" href="#istoric">Istoric</a></div>
    ${next ? `<div class="row" style="gap:14px"><span style="font-family:var(--display);font-size:32px;line-height:1;color:var(--accent);min-width:64px;text-align:center;border:2px solid var(--accent);border-radius:12px;padding:10px 6px;background:var(--accent-soft)">P</span><div class="stack" style="gap:4px"><span>${timeTxt(next)}</span>${plateHTML(next.plate)}<span class="muted small">${esc(next.guest_name || 'Vizitator')}</span></div></div>` : `<p class="muted">Nu ai nicio rezervare viitoare.</p><a class="btn ghost" href="#parcare" style="align-self:flex-start">Rezervă un loc</a>`}
   </div>
   <div class="card stack"><div class="row between"><h3>Tichete</h3><a class="btn quiet sm" href="#tichete">Toate</a></div>
    <div class="list">${(tic.data || []).slice(0, 3).map(tRow).join('') || '<p class="muted">Nu ai tichete.</p>'}</div></div>
  </div>
  <div class="card stack"><div class="row between"><h3>Documente adăugate recent</h3><a class="btn quiet sm" href="#documente">Toate documentele</a></div>
   <div class="list">${(docs.data || []).map(docRow).join('') || '<p class="muted">Niciun document încă.</p>'}</div></div>`;
}

/* acasă – administrație */
async function pageHomeAdmin() {
  const now = new Date(), d0 = dayStart(now), d1 = new Date(d0.getTime() + 86400000), [p0, p1] = monthRange(prevMonth()), [m0, m1] = monthRange(monthKeyOf(now));
  const cnt = st => sb.from('tickets').select('id', { count: 'exact', head: true }).eq('status', st);
  const [nou, lucru, tick, today, prevR, curR, pend, sync, banner] = await Promise.all([
    cnt('nou'), cnt('in_lucru'),
    sb.from('tickets').select('id, code, title, status, category, unit_code, updated_at, author_name').in('status', ['nou', 'in_lucru']).order('updated_at', { ascending: false }).limit(5),
    sb.from('reservations').select('*').eq('status', 'activa').lt('starts_at', d1.toISOString()).or(`ends_at.gt.${d0.toISOString()},visitor_inside.eq.true`).order('starts_at'),
    sb.from('reservations').select('*').eq('status', 'activa').gte('starts_at', p0.toISOString()).lt('starts_at', p1.toISOString()).limit(5000),
    sb.from('reservations').select('*').eq('status', 'activa').gte('starts_at', m0.toISOString()).lt('starts_at', m1.toISOString()).limit(5000),
    sb.from('people').select('id', { count: 'exact', head: true }).eq('status', 'in_asteptare'),
    sb.from('metrici_sync').select('*').maybeSingle(),
    latestAnnHTML().catch(() => '')
  ]);
  await tarif();
  { const { count } = await sb.from('member_requests').select('id', { count: 'exact', head: true }).eq('status', 'in_asteptare'); pend.count = (pend.count || 0) + (count || 0); }
  const td = today.data || [], inNow = td.filter(r => r.visitor_inside || (!r.metrici_action_id && !r.entered_at && new Date(r.starts_at) <= now && new Date(r.ends_at) > now) || (r.entered_at && !r.exited_at)), later = td.filter(r => new Date(r.starts_at) > now);
  const prevSum = (prevR.data || []).reduce((a, r) => a + resCost(r), 0), cr = curR.data || [], mh = cr.reduce((a, r) => a + resHours(r).h, 0);
  const sy = sync.data, ago = sy?.last_ok ? Math.round((now - new Date(sy.last_ok)) / 1000) : null;
  return `<div class="head"><div class="stack" style="gap:4px"><h1>Panou administrație</h1><p class="muted">Avalon Estate · ${fmtDate(now)}</p></div>
   <div class="row"><a class="btn" href="#tichete">${ic('ticket')} Tichete</a><a class="btn ghost" href="#raport">${ic('chart')} Raport parcări vizitatori</a><a class="btn ghost" href="#anunturi">${ic('mega')} Anunț nou</a><a class="btn ghost" href="#documente">${ic('plus')} Document</a></div></div>
  ${banner}
  <div class="grid stats stats4">
   <div class="card stat"><span class="muted small">Tichete noi</span><span class="n" style="color:${nou.count ? 'var(--warn)' : 'inherit'}">${nou.count ?? 0}</span></div>
   <div class="card stat"><span class="muted small">Tichete în lucru</span><span class="n">${lucru.count ?? 0}</span></div>
   <div class="card stat"><span class="muted small">Vizitatori în parcare acum</span><span class="n">${inNow.length}<span class="muted" style="font-size:24px"> / ${SPOTS_N}</span></span></div>
   <div class="card stat"><span class="muted small">De facturat pe ${LUNI[p0.getMonth()]}</span><span class="n" style="font-size:34px">${lei(prevSum)}</span></div>
  </div>
  ${pend.count ? `<a class="card ann-banner" href="#utilizatori">${ic('users')}<span class="grow"><b>${pend.count} ${pend.count === 1 ? 'cerere nouă' : 'cereri noi'} de acces</b><br><span class="muted small">Locatari care au adăugat chiriași sau membri de familie și așteaptă aprobarea</span></span><span class="muted small">Vezi cererile ›</span></a>` : ''}
  <div class="grid g2">
   <div class="card stack"><div class="row between"><h3>De rezolvat</h3><a class="btn quiet sm" href="#tichete">Toate tichetele</a></div>
    <div class="list">${(tick.data || []).map(tRow).join('') || '<p class="muted">Niciun tichet deschis.</p>'}</div></div>
   <div class="card stack"><div class="row between"><h3>Parcare vizitatori azi</h3><a class="btn quiet sm" href="#rezervari">Rezervări</a></div>
    <span class="muted small">În parcare acum (${inNow.length})</span><div class="list">${inNow.map(rRow).join('') || '<p class="muted small">Nicio mașină de vizitator acum.</p>'}</div>
    <span class="muted small">Urmează azi (${later.length})</span><div class="list">${later.map(rRow).join('') || '<p class="muted small">Nicio rezervare mai târziu azi.</p>'}</div></div>
  </div>
  <div class="grid g2">
   <div class="card stack"><h3>Luna aceasta</h3><div class="row" style="gap:28px"><div class="stat"><span class="muted small">Vizite</span><span class="n" style="font-size:36px">${cr.length}</span></div><div class="stat"><span class="muted small">Ore</span><span class="n" style="font-size:36px">${fh(mh)}</span></div><div class="stat"><span class="muted small">Apartamente cu vizitatori</span><span class="n" style="font-size:36px">${new Set(cr.map(r => r.unit_code)).size}</span></div></div>
    <a class="btn ghost" href="#raport" style="align-self:flex-start">Deschide raportul</a></div>
   <div class="card stack"><h3>Legătura cu bariera (Metrici)</h3>
    <p class="muted small">${sy ? (sy.ok ? `Funcționează. Ultima verificare acum ${ago} secunde.` : `<span class="err">Eroare: ${esc(sy.message || '')}</span>`) : 'Fără date.'}${sy?.message && sy.ok ? ` <span class="err">${esc(sy.message)}</span>` : ''}</p>
    <div class="row">${sy?.details ? Object.entries(sy.details).map(([k, v]) => `<span class="chip line">${esc(k)}: ${esc(v)} vizitatori / fără cont</span>`).join('') : ''}<span class="chip line">${td.length} rezervări azi</span></div></div>
  </div>`;
}

/* anunțuri */
async function pageAnn() {
  const [{ data, error }, { data: reads }] = await Promise.all([sb.from('announcements').select('*').order('published_at', { ascending: false }).limit(200), sb.from('announcement_reads').select('announcement_id, person_id')]);
  if (error) throw error;
  const admin = isAdmin(), mine = new Set((reads || []).filter(r => r.person_id === S.me.id).map(r => r.announcement_id));
  const list = (data || []).filter(a => admin || annFor(a));
  const aq = norm(S.cache.aq || ''), shown = aq ? list.filter(a => aq.split(' ').every(w => norm([a.title_ro, a.body_ro, a.kind, audTxt(a)].join(' ')).includes(w))) : list;
  const unread = list.filter(a => !mine.has(a.id)).map(a => a.id);
  if (unread.length) setTimeout(() => sb.from('announcement_reads').upsert(unread.map(id => ({ announcement_id: id, person_id: S.me.id })), { onConflict: 'announcement_id,person_id', ignoreDuplicates: true }).then(() => {}), 0);
  const readCount = id => (reads || []).filter(r => r.announcement_id === id).length;
  const card = a => { const isNew = !mine.has(a.id); return `<article class="card stack ann ${isNew && !admin ? 'is-new' : ''}">
    <div class="row between"><div class="row" style="gap:8px">${isNew && !admin ? '<span class="chip bad">nou</span>' : ''}<span class="chip ${ANN_CATS[a.kind] || 'line'}">${esc(a.kind)}</span><span class="muted small">${fmtDate(a.published_at)}, ora ${fmtTime(a.published_at)} · ${esc(audTxt(a))}</span></div>
    ${admin ? `<button class="btn quiet sm" data-act="ann-del" data-id="${a.id}" aria-label="Șterge anunțul">${ic('trash')}</button>` : ''}</div>
    <h3 data-notr>${esc(annT(a))}</h3><div class="ann-body">${mdLite(annB(a))}</div>
    ${admin ? `<span class="muted small">Citit de ${readCount(a.id)} ${readCount(a.id) === 1 ? 'persoană' : 'persoane'}</span>` : ''}</article>`; };
  return `<div class="head"><div class="stack" style="gap:4px"><h1>Anunțuri</h1><p class="muted">${admin ? 'Trimite un mesaj tuturor locatarilor sau doar unui bloc. Îl văd în aplicație, la Anunțuri și pe pagina de start.' : 'Mesajele de la administrație și comitet: evenimente, lucrări, convocări.'}</p></div></div>
  ${admin ? await composerHTML() + '<h2>Trimise</h2>' : ''}
  <label class="gsearch" style="max-width:none" for="ann-q">${ic('search')}<input id="ann-q" type="search" value="${esc(S.cache.aq || '')}" placeholder="Caută în anunțuri, după titlu, text, tip sau bloc" autocomplete="off"></label>
  <div class="stack" style="gap:16px">${shown.map(card).join('') || (S.cache.aq ? `<p class="muted">Niciun anunț pentru „${esc(S.cache.aq)}”.</p>` : '<p class="muted">Niciun anunț încă.</p>')}</div>`;
}
const annDraft = () => S.cache.annDraft || (S.cache.annDraft = { title: '', body: '', kind: 'Informare', aud: '', titleEn: '', bodyEn: '', enManual: false, trFor: '' });
async function composerHTML() {
  const d = annDraft(), blocks = [...new Set((await unitsList()).filter(u => !['parcare', 'boxa', 'bicicleta'].includes(u.kind)).map(u => u.building).filter(Boolean))].sort(); // doar blocurile cu locuințe: la subsoluri și parcări anunțul nu ar ajunge la nimeni
  return `<div class="composer"><form class="card stack" id="an-form"><h3>Anunț nou</h3>
   <div class="form-grid"><label class="f">Tip<select id="an-kind" class="an-f">${Object.keys(ANN_CATS).map(c => `<option ${d.kind === c ? 'selected' : ''}>${c}</option>`).join('')}</select></label>
    <label class="f">Către<select id="an-aud" class="an-f"><option value="">Toți locatarii</option>${blocks.map(b => `<option value="${esc(b)}" ${d.aud === b ? 'selected' : ''}>Bloc ${esc(b)}</option>`).join('')}</select></label></div>
   <label class="f">Titlu<input id="an-title" class="an-f" required maxlength="120" placeholder="ex. Curățenie generală în parcarea subterană" value="${esc(d.title)}"></label>
   <div class="f"><span>Mesaj</span><div class="toolbar" role="toolbar" aria-label="Formatare">
    <button type="button" data-act="fmt" data-f="b" title="Îngroșat"><b>B</b></button><button type="button" data-act="fmt" data-f="i" title="Cursiv"><i>I</i></button><button type="button" data-act="fmt" data-f="ul" title="Listă">• Listă</button>
    <button type="button" data-act="emoji-toggle" aria-expanded="${!!S.cache.emojiOpen}">😀 Emoji</button></div>
    <div class="emojis" id="emojis" ${S.cache.emojiOpen ? '' : 'hidden'}>${EMOJI.map(e => `<button type="button" data-act="emoji" data-e="${e}" aria-label="Inserează ${e}">${e}</button>`).join('')}</div>
    <textarea id="an-body" class="an-f bigtext" required placeholder="Ce trebuie să știe locatarii. **text** = îngroșat, - la început de rând = listă">${esc(d.body)}</textarea></div>
   <div class="stack an-en" style="gap:8px"><div class="row between"><span class="small muted">Varianta în engleză (se traduce automat pe măsură ce scrii; o poți corecta)</span><button type="button" class="btn quiet sm" data-act="ann-tr">${ic('globe')} Tradu din nou</button></div>
    <label class="f">Titlu în engleză<input id="an-title-en" class="an-f an-en-f" maxlength="160" value="${esc(d.titleEn)}" data-notr></label>
    <label class="f">Mesaj în engleză<textarea id="an-body-en" class="an-f an-en-f bigtext sm" data-notr>${esc(d.bodyEn)}</textarea></label>
    <p class="muted small" id="an-tr-st"></p></div>
   <p class="err" id="an-err"></p>
   <div class="row"><button class="btn" type="submit">${ic('mega')} Trimite anunțul</button><span class="muted small">Anunțul apare în aplicație, la Anunțuri.</span></div></form>
  <div class="preview"><div class="row between"><b class="small muted">PREVIZUALIZARE</b><span class="chip line">se actualizează pe măsură ce scrii</span></div><div id="ann-preview">${annPreviewHTML(d)}</div></div></div>`;
}
function readAnnDraft() {
  const d = annDraft(), g = id => document.getElementById(id); if (!g('an-title')) return d;
  Object.assign(d, { title: g('an-title').value, body: g('an-body').value, kind: g('an-kind').value, aud: g('an-aud').value, titleEn: g('an-title-en')?.value ?? d.titleEn, bodyEn: g('an-body-en')?.value ?? d.bodyEn });
  annPreview(); return d;
}
const annPreview = () => { const d = annDraft(), p = document.getElementById('ann-preview'); if (p) p.innerHTML = annPreviewHTML(d); };
// traducerea automată în engleză (funcția „traduce” din Supabase), la 1,5 s după ce te oprești din scris
let trTimer = null, trSeq = 0;
function annTrSoon() { clearTimeout(trTimer); trTimer = setTimeout(() => annTranslate(false), 1500); }
async function annTranslate(force) {
  const d = annDraft(), key = d.title + '\n\u0000' + d.body;
  if (!force && (d.enManual || key === d.trFor)) return true;
  if (!d.title.trim() && !d.body.trim()) { d.titleEn = d.bodyEn = ''; d.trFor = key; fillEn(); return true; }
  const seq = ++trSeq, st = document.getElementById('an-tr-st');
  S.cache.trBusy = true; if (st) st.textContent = 'Se traduce…'; annPreview();
  try {
    const { data, error } = await sb.functions.invoke('traduce', { body: { texts: [d.title, d.body] } });
    if (error || !data?.texts) throw error || new Error();
    if (seq !== trSeq) return false;
    d.titleEn = data.texts[0]; d.bodyEn = data.texts[1]; d.trFor = key; if (force) d.enManual = false;
    fillEn(); if (st) st.textContent = ''; return true;
  } catch { if (seq === trSeq && st) st.textContent = 'Traducerea nu a mers acum. Poți scrie varianta în engleză de mână sau încerca din nou.'; return false; }
  finally { if (seq === trSeq) { S.cache.trBusy = false; annPreview(); } }
}
function fillEn() { const d = annDraft(), t = document.getElementById('an-title-en'), b = document.getElementById('an-body-en'); if (t) t.value = d.titleEn; if (b) b.value = d.bodyEn; annPreview(); }
function insertAt(el, before, after = '', ph = '') { const a = el.selectionStart, b = el.selectionEnd, sel = el.value.slice(a, b) || ph; el.value = el.value.slice(0, a) + before + sel + after + el.value.slice(b); el.focus(); el.setSelectionRange(a + before.length, a + before.length + sel.length); readAnnDraft(); annTrSoon(); }
async function onAnn(e) {
  e.preventDefault(); const d = readAnnDraft(), err = document.getElementById('an-err');
  clearTimeout(trTimer); if (!d.enManual && d.trFor !== d.title + '\n\u0000' + d.body) await annTranslate(false);
  const { error } = await sb.from('announcements').insert({ kind: d.kind, title_ro: d.title.trim(), body_ro: d.body.trim(), title_en: d.titleEn.trim() || null, body_en: d.bodyEn.trim() || null, target_blocks: d.aud ? [d.aud] : null, in_app: true, by_email: false, created_by: S.me.id });
  if (error) { err.textContent = errMsg(error); return; }
  S.cache.annDraft = null; toast('Anunț publicat.'); render();
}

/* tichete */
// tipul tichetului (se salvează în „category”); tichetele vechi din Sigtree își păstrează categoria lor
const TK_CATS = ['Tehnic', 'Garanții', 'Curățenie', 'Administrativ', 'Financiar', 'Altele'];
// prioritatea (coloana „priority”: mare / medie / mica)
const TK_PRIO = [['mare', 'Urgentă'], ['medie', 'Normală'], ['mica', 'Poate aștepta']];
const isUrgent = t => t.priority === 'mare' && !t.sigtree_id && OPEN_ST.includes(t.status);
async function pageTickets() {
  const f = S.cache.tf2 || 'deschise', s = (S.cache.tq || '').trim(), admin = isAdmin();
  // la fiecare tichet vin și ultimele mesaje: din ele se vede când și cine a răspuns ultimul
  const last2 = qq => qq.in('ticket_messages.kind', ['mesaj', 'nota']).order('created_at', { referencedTable: 'ticket_messages', ascending: false }).limit(5, { referencedTable: 'ticket_messages' });
  let q = sb.from('tickets').select('id, code, title, status, category, priority, sigtree_id, unit_code, updated_at, created_at, author_name, ticket_messages(created_at, author_name, author_role, from_admin, internal)').order('updated_at', { ascending: false }).limit(300);
  if (f === 'nou') q = q.eq('status', 'nou'); else if (f === 'in_lucru') q = q.in('status', ['in_lucru', 'in_asteptare']); else if (f === 'deschise') q = q.in('status', OPEN_ST); else if (f === 'rezolvate') q = q.in('status', ['rezolvat', 'inchis', 'respins']);
  const srch = qq => { if (!s) return qq; const x = s.replace(/[%,()]/g, ' '); return qq.or(`title.ilike.%${x}%,code.ilike.%${x}%,unit_code.ilike.%${x}%,author_name.ilike.%${x}%`); };
  q = last2(srch(q));
  // tichetul deschis acum devine citit (înainte de calculul celor necitite)
  if (S.param) await sb.from('ticket_reads').upsert({ ticket_id: S.param, person_id: S.me.id, read_at: new Date().toISOString(), unread: false }, { onConflict: 'ticket_id,person_id' });
  const [{ data: d0, error }, { data: am }, { data: ur }] = await Promise.all([q, sb.from('ticket_messages').select('ticket_id, attachments').not('attachments', 'is', null), sb.rpc('tickets_unread')]); if (error) throw error;
  // necititele apar primele, oricare le-ar fi statusul (și cele închise, dacă cineva a mai scris)
  const unr = new Set((ur || []).map(r => r.ticket_id)), have = new Set((d0 || []).map(t => t.id)), miss = [...unr].filter(id => !have.has(id));
  let extra = [];
  if (miss.length) { const { data: ex } = await last2(srch(sb.from('tickets').select('id, code, title, status, category, priority, sigtree_id, unit_code, updated_at, created_at, author_name, ticket_messages(created_at, author_name, author_role, from_admin, internal)').in('id', miss.slice(0, 200)))); extra = ex || []; }
  const data = [...d0 || [], ...extra]; data.forEach(t => { t.unread = unr.has(t.id); });
  data.sort((a, b) => (b.unread - a.unread) || (isUrgent(b) - isUrgent(a)) || (tkWaits(b) - tkWaits(a)) || new Date(tkWhen(b)) - new Date(tkWhen(a)));
  const nUnr = data.filter(t => t.unread).length;
  // câte fișiere are fiecare tichet (iconița cu agrafă din listă)
  const nAtt = {}; (am || []).forEach(m => { const n = (m.attachments || []).length; if (n) nAtt[m.ticket_id] = (nAtt[m.ticket_id] || 0) + n; });
  (data || []).forEach(t => { t.nAtt = nAtt[t.id] || 0; });
  const detail = S.param ? await ticketDetail(S.param) : '';
  return `<div class="head"><div class="stack" style="gap:4px"><h1>Tichete</h1><p class="muted">${admin ? 'Toate sesizările locatarilor. Schimbă statusul, răspunde sau trimite tichetul mai departe (Handyman, Facility Manager, Contabilitate, Pază).' : isStaff() ? 'Tichetele trimise ție de administrație. Răspunde și schimbă statusul direct din tichet.' : 'Scrie administrației ce problemă ai. Primești răspunsul aici.'}</p>${nUnr ? `<span class="row small" style="gap:6px"><span class="udot"></span><b>${nUnr === 1 ? '1 tichet necitit' : nUnr + ' tichete necitite'}</b><span class="muted">– apar primele în listă</span></span>` : ''}</div>
   ${S.cache.newTicket || isStaff() ? '' : `<button class="btn" data-act="new-ticket">${ic('plus')} Tichet nou</button>`}</div>
  ${S.cache.newTicket ? ticketForm() : ''}${detail}
  <div class="card stack">
   <label class="gsearch" style="max-width:none" for="t-q">${ic('search')}<input id="t-q" type="search" value="${esc(S.cache.tq || '')}" placeholder="${admin || isStaff() ? 'Caută după titlu, cod, apartament sau nume' : 'Caută în tichetele tale'}" autocomplete="off"></label>
   <div class="row chips">${[['deschise', 'Deschise'], ['nou', 'Noi'], ['in_lucru', 'În lucru'], ['rezolvate', 'Rezolvate / închise'], ['toate', 'Toate']].map(([k, l]) => `<button class="chip pick" aria-pressed="${f === k}" data-act="tfilter" data-k="${k}">${l}</button>`).join('')}</div>
   <div class="list">${(data || []).map(tRow).join('') || '<p class="muted" style="padding:12px 4px">Niciun tichet aici.</p>'}</div>
   <p class="muted small">${(d0 || []).length}${(d0 || []).length === 300 ? '+ (se afișează cele mai recente 300 – folosește căutarea)' : ''} tichete</p></div>`;
}
/* fișiere la tichete: pozele se micșorează în telefon (max 1920×1080, JPEG ~150–300 KB); restul (PDF, Word, Excel) se urcă așa cum sunt, max 10 MB.
   Bucket privat „tichete/<id tichet>/”; numele fișierului rămâne în cale după „<cod>_”. */
const FILE_MAX = 6, FILE_MB = 10, FILE_ACCEPT = 'image/*,.pdf,.doc,.docx,.xls,.xlsx,.txt';
const isImgPath = p => /\.(jpe?g|png|webp|gif)$/i.test(p);
const fileName = p => (p.split('/').pop() || '').replace(/^[a-z0-9]{10,}_/, '');
async function shrinkPhoto(file) {
  let src;
  try { src = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
  catch { src = await new Promise((ok, bad) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => bad(new Error('Poza nu se poate citi.')); im.src = URL.createObjectURL(file); }); }
  const w0 = src.width, h0 = src.height, k = Math.min(1, 1920 / Math.max(w0, h0), 1080 / Math.min(w0, h0));
  const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w0 * k)); c.height = Math.max(1, Math.round(h0 * k));
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(src, 0, 0, c.width, c.height);
  let q = 0.72, blob;
  do { blob = await new Promise(r => c.toBlob(r, 'image/jpeg', q)); q -= 0.12; } while (blob && blob.size > 300000 && q > 0.3);
  if (!blob) throw new Error('Poza nu se poate pregăti.');
  return blob;
}
const stamp = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
const safeName = n => String(n || 'fisier').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9._-]+/g, '_').slice(-80);
async function uploadFiles(ticketId, input) {
  const files = [...(input?.files || [])].slice(0, FILE_MAX), paths = [];
  for (const f of files) {
    const img = /^image\//.test(f.type) && !/gif|svg/.test(f.type) || /\.(heic|heif)$/i.test(f.name);
    if (!img && f.size > FILE_MB * 1048576) throw new Error(`Fișierul ${f.name} are peste ${FILE_MB} MB.`);
    const body = img ? await shrinkPhoto(f) : f, name = img ? safeName(f.name).replace(/\.[^.]*$/, '') + '.jpg' : safeName(f.name);
    const path = `${ticketId}/${stamp()}_${name}`;
    const { error } = await sb.storage.from('tichete').upload(path, body, { contentType: img ? 'image/jpeg' : (f.type || 'application/octet-stream') });
    if (error) throw error;
    paths.push(path);
  }
  return paths;
}
const filePicker = id => `<div class="photopick"><label class="btn quiet sm" for="${id}" tabindex="0">${ic('clip')} Atașează fișiere</label><input type="file" id="${id}" accept="${FILE_ACCEPT}" multiple class="vh"><span class="muted small" id="${id}-n"></span></div><div class="thumbs" id="${id}-prev"></div>`;
function onFilesPicked(e) {
  const inp = e.target, n = inp.files.length, prev = document.getElementById(inp.id + '-prev'), lbl = document.getElementById(inp.id + '-n');
  prev.innerHTML = [...inp.files].slice(0, FILE_MAX).map(f => /^image\//.test(f.type) ? `<img src="${URL.createObjectURL(f)}" alt="">` : `<span class="fchip" data-notr>${ic('doc')}${esc(f.name)}</span>`).join('');
  lbl.textContent = !n ? '' : n > FILE_MAX ? `Maximum ${FILE_MAX} fișiere; se trimit primele ${FILE_MAX}.` : n === 1 ? '1 fișier ales' : `${n} fișiere alese`;
}
function ticketForm() {
  return `<form class="card stack" id="nt-form"><div class="row between"><h3>Tichet nou</h3><button type="button" class="btn quiet sm" data-act="cancel-ticket">Renunță</button></div>
   <fieldset class="tk-pick"><legend>Cât de urgent e?</legend><div class="seg seg3">${TK_PRIO.map(([k, l]) => `<label><input type="radio" name="nt-prio" value="${k}" ${k === 'medie' ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div>
    <p class="muted small tk-hint">Urgentă = risc sau pagube acum (inundație, fără curent, lift blocat).</p></fieldset>
   <fieldset class="tk-pick"><legend>Despre ce e?</legend><div class="row chips-wrap">${TK_CATS.map((c, i) => `<label class="chip pick"><input type="radio" name="nt-cat" value="${c}" ${i === 0 ? 'checked' : ''}><span>${c}</span></label>`).join('')}</div></fieldset>
   <div class="form-grid">
    <label class="f full">Pe scurt, care e problema?<input id="nt-title" required maxlength="140" placeholder="ex. Becul de pe scară nu merge"></label>
    <label class="f full">Unde?<select id="nt-unit">${S.units.map(u => `<option>${esc(u.code)}</option>`).join('')}<option value="">Spațiu comun / fără unitate</option></select></label>
    <label class="f full">Detalii<textarea id="nt-body" class="bigtext" required placeholder="Unde exact, de când, ce ai observat"></textarea></label>
    <div class="full stack" style="gap:6px">${filePicker('nt-photos')}</div>
   </div>
   <div class="row"><button class="btn" type="submit">Trimite tichetul</button><span class="muted small">Administrația primește tichetul imediat.</span><span class="err" id="nt-err"></span></div></form>`;
}
async function ticketDetail(id) {
  const [{ data: t }, { data: msgs }, { data: asg }] = await Promise.all([sb.from('tickets').select('*').eq('id', id).maybeSingle(), sb.from('ticket_messages').select('*').eq('ticket_id', id).order('created_at'),
    isAdmin() ? sb.from('ticket_assignees').select('person_id, people:people!ticket_assignees_person_id_fkey(first_name, last_name, access)').eq('ticket_id', id) : Promise.resolve({ data: [] })]);
  if (!t) return `<div class="card"><p class="muted">Tichetul nu există sau nu ai acces la el.</p></div>`;
  // cine a scris tichetul și cine e în unitate (nume, email, telefon) – pentru admin și personal
  let contact = '';
  if (isAdmin() || isStaff()) {
    const { data: ct } = await sb.rpc('contacte', { p_people: t.created_by ? [t.created_by] : [], p_units: t.unit_code ? [t.unit_code] : [] });
    const author = (ct || []).find(c => !c.unit_code), unitP = (ct || []).filter(c => c.unit_code && c.person_id !== t.created_by);
    const line = c => `<div class="ctl"><b>${esc(c.nume)}</b>${c.relatie ? ` <span class="muted small">· ${esc(REL[c.relatie] || c.relatie)}</span>` : ''}${c.phone ? ` · ${ic('phone')} ${telLink(c.phone)}` : ' · <span class="muted small">fără telefon</span>'}${c.email ? ` · <a href="mailto:${esc(c.email)}">${esc(c.email)}</a>` : ''}</div>`;
    if (author || unitP.length) contact = `<div class="ctbox">${author ? `<div class="muted small">Trimis de${t.unit_code ? ' · ' + esc(t.unit_code) : ''}</div>${line(author)}` : ''}${unitP.length ? `<div class="muted small" style="margin-top:6px">În unitatea ${esc(t.unit_code)}</div>${unitP.map(line).join('')}` : ''}</div>`;
  }
  const fwd = isAdmin() ? `<div class="row" style="gap:6px;flex-wrap:wrap"><span class="muted small">Trimis către:</span>${(asg || []).map(a => `<span class="chip line">${esc(fullName(a.people))} <span class="muted">· ${esc(ROLE_L[a.people?.access] || '')}</span> <button type="button" class="xbtn" data-act="tk-unassign" data-id="${t.id}" data-p="${a.person_id}" aria-label="Retrage">×</button></span>`).join('') || '<span class="muted small">nimeni</span>'}<button type="button" class="btn ghost sm" data-act="tk-forward" data-id="${t.id}">${ic('users')} Trimite mai departe</button></div>` : '';
  const allP = (msgs || []).flatMap(m => m.attachments || []), urls = {};
  if (allP.length) { const { data: su } = await sb.storage.from('tichete').createSignedUrls(allP, 3600); (su || []).forEach(x => { if (x.signedUrl) urls[x.path] = x.signedUrl; }); }
  const att = m => (m.attachments || []).length ? `<div class="att">${m.attachments.map((p, i) => !urls[p] ? '' : isImgPath(p) ? `<a href="${urls[p]}" target="_blank" rel="noopener"><img src="${urls[p]}" alt="Poză ${i + 1}" loading="lazy"></a>` : `<a class="fchip" data-notr href="${urls[p]}" target="_blank" rel="noopener">${ic('doc')}${esc(fileName(p))}</a>`).join('')}</div>` : '';
  const thread = (msgs || []).map(m => {
    if (m.kind !== 'mesaj' && m.kind !== 'nota') return `<div class="msg sys">${fmtDT(m.created_at)} · ${esc(m.author_name || '')}: ${m.kind === 'status' ? 'status → ' : m.kind === 'trimis' ? 'trimis către ' : esc(m.kind) + ' → '}${esc(m.body)}</div>`;
    const mine = isAdmin() ? m.from_admin : m.author_id === S.me.id, role = ROLE_L[m.author_role];
    return `<div class="msg ${mine ? 'me' : ''} ${m.from_admin || role ? 'adm' : 'loc'} ${m.internal ? 'internal' : ''}"><div class="who">${m.from_admin ? 'Administrație' : role ? esc(m.author_name || '') + ' · ' + role : esc(m.author_name || (t.unit_code ? 'Ap. ' + t.unit_code : ''))}${m.internal ? ' · notă internă' : ''} · ${fmtDT(m.created_at)}</div>${esc(String(m.body || '').replace(/\r/g, '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim())}${att(m)}</div>`;
  }).join('');
  return `<div class="card stack" id="ticket-detail"><div class="row between"><div class="stack" style="gap:2px"><h3>${esc(t.title)}</h3><span class="muted small">${esc(t.code || '')} · ${esc(t.category || '')}${isUrgent(t) && !isAdmin() ? ' · <b class="tk-urg">Urgentă</b>' : ''} · deschis ${fmtDT(t.created_at)}${t.unit_code ? ' · ' + esc(t.unit_code) : ''}${t.author_name ? ' · ' + esc(t.author_name) : ''}</span></div>
   <div class="row">${isAdmin() || isStaff() ? `<label class="f" style="flex-direction:row;align-items:center;gap:6px">Status <select id="tk-status" data-id="${t.id}">${Object.entries(TICKET_ST).filter(([k]) => isAdmin() || k === t.status || ['in_lucru', 'in_asteptare', 'rezolvat'].includes(k)).map(([k, [l]]) => `<option value="${k}" ${t.status === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>` : stChip(t.status)}${isAdmin() ? `<label class="f" style="flex-direction:row;align-items:center;gap:6px">Prioritate <select id="tk-prio" data-id="${t.id}">${TK_PRIO.map(([k, l]) => `<option value="${k}" ${t.priority === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>` : ''}<button class="btn quiet sm" data-act="tk-unread" data-id="${t.id}" title="Tichetul apare din nou ca necitit în listă">${ic('mail')} Marchează ca necitit</button><a class="btn quiet sm" href="#tichete" aria-label="Închide">${ic('x')}</a></div></div>
   ${contact}${fwd}
   <div class="thread">${thread || '<p class="muted">Niciun mesaj.</p>'}</div>
   <form class="stack" id="reply-form" data-id="${t.id}" style="gap:8px"><label class="f"><span class="muted small">Răspuns</span><textarea id="reply-text" class="bigtext" placeholder="Scrie un mesaj"></textarea></label>${filePicker('reply-photos')}
    <div class="row"><button class="btn" type="submit">Trimite</button>${isAdmin() || isStaff() ? `<label class="row small"><input type="checkbox" id="reply-int"> notă internă (${isAdmin() ? 'doar administrația și cei cărora le-ai trimis tichetul o văd' : 'locatarul nu o vede'})</label>` : '<span class="muted small">Caseta se poate mări trăgând de colțul din dreapta jos.</span>'}</div></form></div>`;
}
// adminul trimite tichetul către personal (unul sau mai mulți)
async function forwardModal(id) {
  const { data: staff, error } = await sb.from('people').select('id, first_name, last_name, access, status').in('access', STAFF).neq('status', 'fost').order('last_name');
  if (error) return toast(errMsg(error));
  const grp = STAFF.map(r => [r, (staff || []).filter(p => p.access === r)]);
  openModal(`<form class="modal" id="fw-form" role="dialog" aria-modal="true" aria-labelledby="fw-h"><div class="row between"><h2 id="fw-h">Trimite tichetul</h2><button type="button" class="btn quiet sm" data-act="m-close" aria-label="Închide">${ic('x')}</button></div>
    <p class="muted small">Alege unul sau mai mulți. Ei văd doar tichetele trimise lor, pot răspunde și pot schimba statusul.</p>
    ${grp.map(([r, l]) => `<div class="stack" style="gap:4px"><b>${ROLE_L[r]}</b>${l.length ? l.map(p => `<label class="sw small"><span>${esc(fullName(p))}${p.status !== 'inregistrat' ? ' <span class="muted">(nu s-a logat încă)</span>' : ''}</span><input type="checkbox" class="fw-p" value="${p.id}"></label>`).join('') : `<span class="muted small">Nimeni cu acest rol. Îl adaugi din Utilizatori, cu accesul „${ROLE_L[r]}”.</span>`}</div>`).join('')}
    <p class="err" id="fw-err"></p>
    <div class="row" style="justify-content:flex-end"><button type="button" class="btn ghost" data-act="m-close">Renunță</button><button class="btn" type="submit">Trimite</button></div></form>`, w => {
    w.querySelector('#fw-form').addEventListener('submit', oData(async ev => {
      ev.preventDefault(); const ids = [...w.querySelectorAll('.fw-p:checked')].map(i => i.value);
      if (!ids.length) { w.querySelector('#fw-err').textContent = 'Alege cel puțin o persoană.'; return; }
      const { error: e2 } = await sb.rpc('trimite_tichet', { p_id: id, p_people: ids });
      if (e2) { w.querySelector('#fw-err').textContent = errMsg(e2); return; }
      closeModal(); toast('Tichetul a fost trimis.'); render();
    }));
  });
}
async function onReply(e) {
  e.preventDefault();
  const id = e.target.dataset.id, body = document.getElementById('reply-text').value.trim(), pin = document.getElementById('reply-photos');
  if (!body && !pin?.files.length) return toast('Scrie un mesaj sau atașează un fișier.');
  const internal = !!document.getElementById('reply-int')?.checked, btn = e.target.querySelector('button[type="submit"]');
  let attachments = [];
  if (pin?.files.length) {
    btn.disabled = true; btn.textContent = 'Se trimit fișierele…';
    try { attachments = await uploadFiles(id, pin); } catch (x) { btn.disabled = false; btn.textContent = 'Trimite'; return toast('Nu am putut urca fișierele: ' + errMsg(x)); }
  }
  const { error } = await sb.from('ticket_messages').insert({ ticket_id: id, author_id: S.me.id, from_admin: isAdmin(), body, attachments: attachments.length ? attachments : null, kind: internal ? 'nota' : 'mesaj', internal, author_name: fullName(S.me), author_role: isAdmin() ? 'A' : isStaff() ? S.me.access : 'T' });
  if (error) { btn.disabled = false; btn.textContent = 'Trimite'; return toast(errMsg(error)); }
  if (isAdmin()) await sb.from('tickets').update({ updated_at: new Date().toISOString() }).eq('id', id);
  toast('Mesaj trimis.'); render();
}
async function onNewTicket(e) {
  e.preventDefault();
  const unit = document.getElementById('nt-unit').value || null, err = document.getElementById('nt-err');
  const { data, error } = await sb.from('tickets').insert({ unit_code: unit, created_by: S.me.id, author_name: fullName(S.me), category: document.querySelector('input[name="nt-cat"]:checked')?.value || 'Altele', priority: document.querySelector('input[name="nt-prio"]:checked')?.value || 'medie', title: document.getElementById('nt-title').value.trim(), status: 'nou', building: unit ? blockOf(unit) : null }).select('id').single();
  if (error) { err.textContent = errMsg(error); return; }
  const pin = document.getElementById('nt-photos'), btn = e.target.querySelector('button[type="submit"]');
  let attachments = [], photoErr = '';
  if (pin?.files.length) {
    btn.disabled = true; btn.textContent = 'Se trimit fișierele…';
    try { attachments = await uploadFiles(data.id, pin); } catch (x) { photoErr = errMsg(x); }
  }
  await sb.from('ticket_messages').insert({ ticket_id: data.id, author_id: S.me.id, from_admin: isAdmin(), body: document.getElementById('nt-body').value.trim(), attachments: attachments.length ? attachments : null, kind: 'mesaj', author_name: fullName(S.me), author_role: isAdmin() ? 'A' : 'T' });
  S.cache.newTicket = false; toast(photoErr ? 'Tichetul a fost trimis, dar fișierele nu: ' + photoErr : 'Tichetul a fost trimis.'); location.hash = `#tichete/${data.id}`;
}

/* documente */
const DCATS = ['Toate', 'Regulamente', 'Ghiduri', 'Adunări Generale', 'Decizii CEX', 'Formulare'];
async function pageDocs() {
  const { data, error } = await sb.from('documents').select('*').order('created_at', { ascending: false }); if (error) throw error;
  const cat = S.cache.dcat || 'Toate', q = norm(S.cache.dq || '');
  const m = (data || []).filter(d => (cat === 'Toate' || d.category === cat) && (!q || q.split(' ').every(w => norm(`${d.name} ${d.tags || ''} ${d.category}`).includes(w))))
    // documentele puse în aceeași zi: după număr, cel mai mare primul (deciziile CEX)
    .sort((a, b) => b.created_at.localeCompare(a.created_at) || b.name.localeCompare(a.name, 'ro', { numeric: true }));
  return `<div class="head"><div class="stack" style="gap:4px"><h1>Documente</h1><p class="muted">Regulamente, ghiduri, procese-verbale, decizii CEX și formulare. Aici le găsești după nume.</p></div>${isAdmin() && !S.cache.newDoc ? `<button class="btn" data-act="new-doc">${ic('plus')} Adaugă document</button>` : ''}</div>
  ${S.cache.newDoc ? `<form class="card stack" id="doc-form"><div class="row between"><h3>Document nou</h3><button type="button" class="btn quiet sm" data-act="cancel-doc">Renunță</button></div>
   <div class="form-grid"><label class="f full">Nume<input id="dc-name" required placeholder="ex. Proces-verbal AG – noiembrie 2026"></label>
   <label class="f">Categorie<select id="dc-cat">${DCATS.slice(1).map(c => `<option>${c}</option>`).join('')}</select></label>
   <label class="f">Fișier (PDF, max 50 MB)<input id="dc-file" type="file" accept=".pdf,.doc,.docx,.xls,.xlsx,.jpg,.png"></label>
   <label class="f">sau link (Google Drive / OneDrive)<input id="dc-link" type="url" placeholder="https://..."></label>
   <label class="f full">Cuvinte-cheie (opțional, ajută la căutare)<input id="dc-tags" placeholder="ex. pv adunare generala"></label></div>
   <div class="row"><button class="btn" type="submit">Salvează</button><span class="err" id="dc-err"></span></div></form>` : ''}
  <div class="card stack">
   <label class="gsearch" style="max-width:none" for="doc-q">${ic('search')}<input id="doc-q" type="search" placeholder="Caută după nume, ex. ROI, Decizie CEX, Cerere adeziune" value="${esc(S.cache.dq || '')}" autocomplete="off"></label>
   <div class="row chips">${DCATS.map(c => `<button class="chip pick" aria-pressed="${cat === c}" data-act="dcat" data-c="${c}">${c}</button>`).join('')}</div>
   <div class="list" id="doc-list">${m.map(docRow).join('') || `<p class="muted" style="padding:12px 4px">${(data || []).length ? 'Niciun document pentru căutarea ta.' : 'Documentele din arhiva Sigtree vor fi încărcate aici în curând.'}</p>`}</div></div>`;
}
async function onDoc(e) {
  e.preventDefault(); const v = id => document.getElementById(id).value.trim() || null;
  const errEl = document.getElementById('dc-err'), f = document.getElementById('dc-file').files[0];
  let url = v('dc-link');
  if (f) {
    if (f.size > 50 * 1024 * 1024) { errEl.textContent = 'Fișierul are peste 50 MB.'; return; }
    const ext = (f.name.match(/\.[a-z0-9]+$/i) || ['.pdf'])[0].toLowerCase();
    const base = norm(v('dc-name') || f.name).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80) || 'document';
    const path = `${new Date().toISOString().slice(0, 10)}_${base}_${Date.now().toString(36)}${ext}`;
    errEl.textContent = 'Se încarcă...';
    const up = await sb.storage.from('documente').upload(path, f, { contentType: f.type || 'application/pdf' });
    if (up.error) { errEl.textContent = errMsg(up.error); return; }
    url = 'storage:' + path;
  }
  if (!url) { errEl.textContent = 'Alege un fișier sau pune un link.'; return; }
  const { error } = await sb.from('documents').insert({ name: v('dc-name'), category: v('dc-cat'), url, tags: v('dc-tags'), created_by: S.me.id });
  if (error) { errEl.textContent = errMsg(error); if (f) await sb.storage.from('documente').remove([url.slice(8)]); return; }
  S.cache.newDoc = false; toast('Document adăugat.'); render();
}

/* contacte */
async function pageContacts() {
  const { data, error } = await sb.from('contacts').select('*').order('sort').order('role'); if (error) throw error;
  S.cache.contacts = data || [];
  const groups = [...new Set(S.cache.contacts.map(c => c.section))];
  const card = c => `<div class="card contact"><span class="role-l">${esc(c.role)}</span><span class="name">${esc(c.name)}</span>
   ${c.phone ? `<span class="cline">${ic('phone')}<a class="v" href="tel:${esc(c.phone.replace(/\s/g, ''))}">${esc(c.phone)}</a><button class="btn quiet sm" data-act="copy-t" data-t="${esc(c.phone)}" aria-label="Copiază">${ic('copy')}<span class="d-only">Copiază</span></button></span>` : ''}
   ${c.email ? `<span class="cline">${ic('mail')}<a class="v" style="overflow-wrap:anywhere" href="mailto:${esc(c.email)}">${esc(c.email)}</a><button class="btn quiet sm" data-act="copy-t" data-t="${esc(c.email)}" aria-label="Copiază">${ic('copy')}<span class="d-only">Copiază</span></button></span>` : ''}
   ${c.note ? `<span class="muted small">${esc(c.note)}</span>` : ''}
   ${isAdmin() ? `<div class="row" style="gap:6px;margin-top:auto;padding-top:6px"><button class="btn quiet sm" data-act="c-edit" data-id="${c.id}">Editează</button><button class="btn quiet sm" data-act="ct-del" data-id="${c.id}" aria-label="Șterge ${esc(c.role)}">${ic('trash')}</button></div>` : ''}</div>`;
  return `<div class="head"><div class="stack" style="gap:4px"><h1>Contacte</h1><p class="muted">Persoanele și serviciile importante ale asociației.${isAdmin() ? ' Ce modifici aici apare imediat la toți locatarii.' : ''}</p></div>${isAdmin() ? `<button class="btn" data-act="c-edit" data-id="new">${ic('plus')} Adaugă contact</button>` : ''}</div>
  ${groups.map(g => `<section class="stack"><h2>${esc(g)}</h2><div class="grid g3">${S.cache.contacts.filter(c => c.section === g).map(card).join('')}</div></section>`).join('') || '<p class="muted">Contactele vor fi adăugate în curând.</p>'}`;
}
/* ---------- întreținere (plata se face în Platformis sau prin bancă) ---------- */
const PLATFORMIS = 'https://www.platformis.ro/autentificare-s', PLATFORMIS_FARA_CONT = 'https://www.platformis.ro/plata-intretinere-online-s';
const CONT_ASOC = { nume: 'Asociația de Proprietari Avalon Estate', cui: '49339736', iban: 'RO18 RNCB 0072 1779 5113 0001', banca: 'BCR' };
function pageDues() {
  const line = (l, v, copy) => `<div class="due-l"><span class="muted small">${l}</span><span class="due-v"><span data-notr>${esc(v)}</span>${copy ? `<button class="btn quiet sm" data-act="copy-t" data-t="${esc(copy)}" aria-label="Copiază">${ic('copy')}<span>Copiază</span></button>` : ''}</span></div>`;
  return `<div class="head"><h1>Întreținere</h1></div>
  <div class="grid g2 dues"><section class="due-opt"><h2 class="ct">Plată online</h2><div class="card stack">
   <a class="btn ghost" href="${PLATFORMIS}" target="_blank" rel="noopener">Deschide Platformis</a>
   <a class="btn ghost" href="${PLATFORMIS_FARA_CONT}" target="_blank" rel="noopener">Plătește fără cont Platformis</a>
   <p class="due-note">Fără cont ai nevoie de codul client. Îl găsești pe orice factură de întreținere.</p></div></section>
  <section class="due-opt"><h2 class="ct">Transfer bancar</h2><div class="card stack">
   ${line('Beneficiar', CONT_ASOC.nume, CONT_ASOC.nume)}${line('IBAN', CONT_ASOC.iban, CONT_ASOC.iban.replace(/\s/g, ''))}${line('Banca', CONT_ASOC.banca)}${line('CUI', CONT_ASOC.cui)}
   <p>La detaliile plății scrie numărul facturii și unitatea, de exemplu <b data-notr>Factura 12345 A1b.2.3</b>.</p></div></section></div>`;
}
function contactModal(id) {
  const c = id === 'new' ? { section: '', role: '', name: '', phone: '', email: '', note: '' } : (S.cache.contacts || []).find(x => x.id === id); if (!c) return;
  const groups = [...new Set((S.cache.contacts || []).map(x => x.section))];
  openModal(`<form class="modal pkmodal" id="ct-form" data-id="${id}" role="dialog" aria-modal="true" aria-labelledby="c-h"><div class="row between"><h2 id="c-h">${id === 'new' ? 'Contact nou' : 'Editează contactul'}</h2><button type="button" class="btn quiet sm" data-act="m-close" aria-label="Închide">${ic('x')}</button></div>
   <div class="form-grid">
    <label class="f">Secțiune<input id="ct-sec" list="c-groups" required value="${esc(c.section)}" placeholder="ex. Servicii"><datalist id="c-groups">${groups.map(g => `<option value="${esc(g)}">`).join('')}</datalist></label>
    <label class="f">Rol<input id="ct-role" required value="${esc(c.role)}" placeholder="ex. Instalator"></label>
    <label class="f">Nume<input id="ct-name" required value="${esc(c.name)}" placeholder="ex. Ion Popescu sau firma"></label>
    <label class="f">Telefon<input id="ct-phone" type="tel" value="${esc(c.phone || '')}" placeholder="07xx xxx xxx"></label>
    <label class="f">E-mail<input id="ct-email" type="email" value="${esc(c.email || '')}" placeholder="nume@exemplu.ro"></label>
    <label class="f">Notă (program, când suni)<input id="ct-note" value="${esc(c.note || '')}" placeholder="ex. Luni–vineri, 9:00–17:00"></label></div>
   <p class="err" id="ct-err"></p><p class="muted small">Modificarea apare imediat la toți locatarii.</p>
   <div class="row" style="justify-content:flex-end"><button type="button" class="btn ghost" data-act="m-close">Renunță</button><button class="btn" type="submit">${id === 'new' ? ic('plus') + ' Adaugă contactul' : 'Salvează'}</button></div></form>`, w => w.querySelector('#ct-form').addEventListener('submit', oData(onContact)));
}
async function onContact(e) {
  e.preventDefault(); const id = e.target.dataset.id, v = k => document.getElementById(k).value.trim() || null;
  const row = { section: v('ct-sec'), role: v('ct-role'), name: v('ct-name'), phone: v('ct-phone'), email: v('ct-email'), note: v('ct-note'), updated_at: new Date().toISOString() };
  const { error } = id === 'new' ? await sb.from('contacts').insert(row) : await sb.from('contacts').update(row).eq('id', id);
  if (error) { document.getElementById('ct-err').textContent = errMsg(error); return; }
  closeModal(); toast(id === 'new' ? 'Contact adăugat.' : 'Contact salvat.'); render();
}

/* fereastră (modal) generică */
function openModal(html, after) { closeModal(); const w = document.createElement('div'); w.id = 'm-wrap'; w.innerHTML = `<div class="modal-bg" data-act="m-close"></div>${html}`; document.body.appendChild(w); after?.(w); w.querySelector('input,select,textarea,button')?.focus(); }
function closeModal() { document.getElementById('m-wrap')?.remove(); }
// confirmare în fereastra aplicației (în loc de fereastra browserului)
function askConfirm({ title, html = '', ok = 'Confirmă', danger = false }) {
  return new Promise(res => {
    let done = false; const fin = v => { if (done) return; done = true; closeModal(); res(v); };
    openModal(`<div class="modal" role="alertdialog" aria-modal="true" aria-labelledby="cf-h"><div class="row between"><h2 id="cf-h">${esc(title)}</h2><button type="button" class="btn quiet sm" data-cf="0" aria-label="Închide">${ic('x')}</button></div>${html}
      <div class="row" style="justify-content:flex-end"><button type="button" class="btn ghost" data-cf="0">Renunță</button><button type="button" class="btn ${danger ? 'softbad' : ''}" data-cf="1">${esc(ok)}</button></div></div>`, w => {
      w.querySelectorAll('[data-cf]').forEach(b => b.addEventListener('click', ev => { ev.stopPropagation(); fin(b.dataset.cf === '1'); }));
      w.querySelector('.modal-bg')?.addEventListener('click', () => fin(false));
      w.addEventListener('keydown', ev => { if (ev.key === 'Escape') fin(false); });
      setTimeout(() => w.querySelector('[data-cf="1"]')?.focus(), 0);
    });
  });
}

/* contul meu */
// butoanele de instalare (stil „insignă de magazin”, dar în culorile aplicației – nu sunt logo-urile oficiale Google/Apple)
const installBadges = () => isStandalone() ? '' : `<div class="inst-badges"><span class="small muted">Aplicația pe telefon</span><div class="inst-row">
  <button type="button" class="inst-badge" data-act="inst-android">${ic('mobdl')}<span><small>Instalează pe</small><b data-notr>Android</b></span></button>
  <a class="inst-badge" href="#instalare/ios">${ic('mobnotch')}<span><small>Instalează pe</small><b data-notr>iPhone</b></span></a></div></div>`;
function pageInstall() {
  const step = (n, html) => `<li class="inst-step"><span class="inst-n">${n}</span><span>${html}</span></li>`;
  const only = S.route === 'instalare' ? S.param : null; // ios | android | null (amândouă)
  const ios = isIOS(), and = /android/i.test(navigator.userAgent);
  // pașii de instalare sunt în engleză (așa apar butoanele pe majoritatea telefoanelor); restul paginii e în română
  const iosSteps = `<ol class="inst-steps" data-notr lang="en">${step(1, `Tap the <b>Share</b> button <span class="inst-ico" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 15V3M8 7l4-4 4 4M5 11v9a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-9"/></svg></span> at the bottom of the screen.`)}${step(2, 'Scroll down and tap <b>Add to Home Screen</b>.')}${step(3, 'Tap <b>Add</b> in the top right corner.')}</ol>`;
  const andSteps = `<ol class="inst-steps" data-notr lang="en">${step(1, 'Tap the <b>⋮</b> menu in the top right corner.')}${step(2, 'Tap <b>Install app</b> (or <b>Add to Home screen</b>).')}${step(3, 'Tap <b>Install</b> to confirm.')}</ol>`;
  const body = `${isStandalone() ? `<div class="card"><p><b>Aplicația e deja instalată</b> pe acest dispozitiv.</p></div>` : `
  ${window.__bip && only !== 'ios' ? `<div class="card stack"><h3>Instalare cu un clic</h3><p class="muted">Telefonul tău permite instalarea directă.</p><button class="btn" data-act="pwa-install" style="align-self:flex-start">${ic('install')} Instalează aplicația</button></div>` : ''}
  <div class="${only ? 'stack' : 'grid g2'}">
   ${only !== 'android' ? `<div class="card stack ${ios && !only ? 'inst-mine' : ''}">${only ? '' : '<h3 data-notr>iPhone / iPad</h3>'}${iosSteps}</div>` : ''}
   ${only !== 'ios' ? `<div class="card stack ${and && !only ? 'inst-mine' : ''}">${only ? '' : '<h3 data-notr>Android</h3>'}${andSteps}</div>` : ''}
  </div>`}`;
  return S.session ? `<div class="head"><div class="stack" style="gap:4px"><h1>Instalează aplicația</h1></div></div>${body}` : body;
}
/* ---------- notificări pe telefon (Web Push, gratuite) ----------
   Trimite funcția Edge „push” (migrația 55). Cât e în probă, cardul apare doar conturilor din settings.push.permise. */
const pushOk = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const pushSub = async () => pushOk() && Notification.permission === 'granted' ? (await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription()) || null : null;
async function pushSave(sub) {
  const j = sub.toJSON(), aparat = isIOS() ? 'iPhone / iPad' : /android/i.test(navigator.userAgent) ? 'Android' : 'Calculator';
  const { error } = await sb.rpc('push_activeaza', { p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth, p_lang: isEN() ? 'en' : 'ro', p_aparat: aparat });
  if (error) throw error;
}
// întrebarea de la prima intrare, o singură dată pe fiecare telefon; fereastra telefonului apare abia după „Da” (așa cere iPhone-ul).
// Pe iPhone apare la prima deschidere de pe ecranul principal, pentru că în Safari notificările nu merg.
let pushAsking = false;
async function pushAsk() {
  const K = 'avalon-push-intrebat';
  if (pushAsking || !pushOk() || Notification.permission !== 'default' || !(isIOS() ? isStandalone() : /android/i.test(navigator.userAgent))) return;
  try { if (localStorage.getItem(K)) return; } catch { return; }
  pushAsking = true;
  try {
    if (!S.cache.push) S.cache.push = (await sb.rpc('push_stare')).data;
    if (!S.cache.push?.permis || !S.cache.push.cheie) return;
    await new Promise(r => setTimeout(r, 1200)); // întâi se vede pagina
    if (!S.me || document.getElementById('m-wrap') || document.getElementById('pk-wrap') || document.getElementById('gdpr')) return;
    openModal(`<div class="modal" role="dialog" aria-modal="true" aria-labelledby="pa-h"><h2 id="pa-h">Vrei să primești notificări din aplicație?</h2>
     <p class="muted">${pushWhat()}</p><p class="muted small">Le poți opri oricând din Contul meu.</p>
     <div class="row" style="justify-content:flex-end"><button type="button" class="btn ghost" data-act="m-close">Nu acum</button><button type="button" class="btn" data-act="push-on">${ic('bell')} Da, activează</button></div></div>`);
    localStorage.setItem(K, '1');
  } finally { pushAsking = false; }
}
async function pushOn(btn) {
  btn.disabled = true;
  try {
    // cererea de permisiune trebuie să pornească direct din apăsare (altfel iPhone-ul o refuză)
    if (await Notification.requestPermission() !== 'granted') return pushCard();
    const reg = await navigator.serviceWorker.ready, key = S.cache.push?.cheie;
    if (!key) throw new Error('Notificările nu sunt gata încă. Încearcă mai târziu.');
    (await reg.pushManager.getSubscription())?.unsubscribe();
    await pushSave(await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }));
    await sb.rpc('push_proba'); toast('Notificările sunt pornite.');
  } catch (e) { toast(errMsg(e)); }
  finally { if (document.querySelector('#m-wrap #pa-h')) closeModal(); }
  pushCard();
}
async function pushOff() {
  const sub = await pushSub().catch(() => null); if (!sub) return;
  await sb.rpc('push_opreste', { p_endpoint: sub.endpoint }); await sub.unsubscribe().catch(() => {});
}
// la pornire: ține la zi legătura telefon – cont (cont nou pe același telefon, limbă schimbată)
async function pushSync() { try { const sub = await pushSub(); if (sub) await pushSave(sub); } catch { /* încercăm la următoarea pornire */ } }
const pushWhat = () => isAdmin() ? 'Primești un mesaj pe ecran când vine un tichet, un răspuns sau o cerere de aprobat.' : 'Primești un mesaj pe ecran când ai un răspuns la tichet, un anunț nou sau când îți intră vizitatorul.';
async function pushCard() {
  if (!document.getElementById('push-card')) return;
  if (!S.cache.push) S.cache.push = (await sb.rpc('push_stare')).data;
  const sub = await pushSub().catch(() => null), el = document.getElementById('push-card'); if (!el) return;
  el.hidden = !S.cache.push?.permis; if (el.hidden) return;
  const body = isIOS() && !isStandalone() ? '<p class="muted small">Pe iPhone, notificările merg doar din aplicația pusă pe ecranul principal.</p><div class="row"><a class="btn quiet" href="#instalare/ios">Vezi cum o instalezi</a></div>'
    : !pushOk() ? '<p class="muted small">Browserul acesta nu poate primi notificări.</p>'
    : Notification.permission === 'denied' ? '<p class="muted small">Notificările sunt blocate pe acest aparat. Le poți permite din setările telefonului sau ale browserului, la Notificări, apoi revino aici.</p>'
    : sub ? `<p class="small"><span class="chip ok">Pornite pe acest aparat</span></p><div class="row"><button class="btn quiet" data-act="push-test">Trimite o probă</button><button class="btn quiet" data-act="push-off">Oprește</button></div>`
    : `<div class="row"><button class="btn" data-act="push-on">${ic('bell')} Activează notificările</button></div>`;
  el.innerHTML = `<h2 class="ct">Notificări din aplicație</h2><p class="muted small">${pushWhat()}</p>${body}`;
}
// cererea mea de schimbare a numelui / emailului (member_requests kind 'date', migrația 63); administrația își schimbă direct datele
async function dateReq() {
  if (isAdmin()) return {};
  const { data } = await sb.from('member_requests').select('*').eq('requested_by', S.me.id).eq('kind', 'date').order('updated_at', { ascending: false }).limit(20);
  const all = data || [], pend = all.find(x => x.status === 'in_asteptare'), ok = all.filter(x => x.status === 'aprobat').sort((x, y) => (y.decided_at || '').localeCompare(x.decided_at || ''))[0];
  return { pend, ok: ok && ok.email.toLowerCase() !== S.me.email.toLowerCase() ? ok : null, no: !pend && all[0]?.status === 'respins' && Date.now() - new Date(all[0].updated_at) < 30 * 864e5 ? all[0] : null };
}
const dateNote = ({ pend, ok, no }) => {
  const me = S.me, nm = pend && fullName(pend) !== fullName(me), em = pend && pend.email.toLowerCase() !== me.email.toLowerCase() && pend.email !== ok?.email, sent = ok && S.session?.user?.new_email === ok.email;
  return (pend ? `<div class="note" style="background:var(--gold-soft)">${ic('history')}<span class="stack" style="gap:6px"><b>Așteaptă aprobarea administrației</b>${nm ? `<span><span>Nume nou:</span> <b data-notr>${esc(fullName(pend))}</b></span>` : ''}${em ? `<span><span>E-mail nou:</span> <b data-notr style="overflow-wrap:anywhere">${esc(pend.email)}</b></span>` : ''}<span class="row"><button type="button" class="btn quiet sm" data-act="mu-cancel" data-id="${pend.id}">Anulează cererea</button></span></span></div>` : '')
    + (ok ? `<div class="note" style="background:var(--accent-soft)">${ic('mail')}<span class="stack" style="gap:6px"><b>E-mailul nou a fost aprobat</b><b data-notr style="overflow-wrap:anywhere">${esc(ok.email)}</b><span>${sent ? 'Ți-am trimis un link pe adresa nouă. E-mailul se schimbă după ce apeși pe el.' : 'Mai e un pas: îți trimitem un link pe adresa nouă, iar e-mailul se schimbă după ce apeși pe el.'}</span><span class="row"><button type="button" class="btn sm" data-act="em-confirm" data-e="${esc(ok.email)}">${sent ? 'Trimite din nou linkul' : 'Trimite linkul de confirmare'}</button></span></span></div>` : '')
    + (no ? `<div class="note" style="background:var(--gold-soft)">${ic('user')}<span><b>Modificarea cerută nu a fost aprobată.</b>${no.admin_note ? ` <span data-notr>${esc(no.admin_note)}</span>` : ''}</span></div>` : '');
};
// codul de interfon (units.interfon, migrația 73): cu # de la porțile exterioare, cu - între locatari
const interfonCard = () => {
  const us = S.units.filter(u => u.interfon); if (isAdmin() || !us.length) return '';
  return `<div class="card stack"><h2 class="ct">Cod interfon</h2>
    ${us.map(u => `<div class="ifon">${us.length > 1 ? `<b class="u" data-notr>${esc(u.code)}</b>` : ''}<div><span class="muted small">De la porțile exterioare</span><b class="cod" data-notr>${esc(u.interfon)}</b></div><div><span class="muted small">Între locatari</span><b class="cod" data-notr>${esc(u.interfon.replace(/#/g, '-'))}</b></div></div>`).join('')}
    <p class="muted small">Formezi codul, apoi apeși tasta Apelare. Vizitatorii tăi folosesc codul de la porțile exterioare.</p></div>`;
};
async function pageProfile() {
  const dr = await dateReq(), me = S.me, ACC = { locatar: 'Locatar', admin: 'Admin', paza: 'Pază' };
  return `<div class="head"><div class="stack" style="gap:4px"><h1>Contul meu</h1><p class="muted">Datele tale și parola.</p></div></div>
  <div class="grid g2"><div class="stack" style="gap:16px">
   <form class="card stack" id="pf-form"><h2 class="ct">Date de contact</h2>
    <div class="form-grid"><label class="f">Prenume<input id="pf-fn" value="${esc(me.first_name)}" required autocomplete="given-name"></label><label class="f">Nume<input id="pf-ln" value="${esc(me.last_name)}" required autocomplete="family-name"></label>
    <label class="f full">Telefon<input id="pf-ph" type="tel" value="${esc(me.phone || '')}" autocomplete="tel"></label></div>
    <div class="stack" style="gap:6px"><span class="muted small">E-mail (contul de logare)</span>
     <div class="row between" style="gap:8px"><b style="overflow-wrap:anywhere">${esc(me.email)}</b><button type="button" class="btn quiet sm" data-act="em-open">Schimbă e-mailul</button></div>
     ${!dr.ok && S.session?.user?.new_email ? `<div class="note" style="background:var(--gold-soft)">${ic('mail')}<span>Am trimis un link de confirmare la <b>${esc(S.session.user.new_email)}</b>. E-mailul se schimbă după ce apeși pe link.</span></div>` : ''}</div>
    <div class="row"><button class="btn" type="submit">Salvează</button><span class="muted small">${isAdmin() ? 'Numele și telefonul se schimbă imediat.' : 'Telefonul se schimbă imediat. Numele și e-mailul se schimbă după ce aprobă administrația.'}</span></div>${dateNote(dr)}</form>
   ${isAdmin() ? '' : `<div class="card stack"><h2 class="ct">Apartament și acces</h2>
    ${S.units.map(u => `<div class="form-grid"><label class="f">Unitate<input value="${esc(u.code)}" disabled></label><label class="f">Relația cu unitatea<input value="${esc(REL[u.relation] || '')}" disabled></label></div>`).join('') || '<p class="muted small">Nicio unitate legată.</p>'}
    <label class="f">Acces în aplicație<input value="${ACC[me.access] || me.access}" disabled></label>
    <p class="muted small">Le poate schimba doar administrația. Dacă ceva nu e corect, deschide un tichet.</p></div>`}
  </div><div class="stack" style="gap:16px">
   ${interfonCard()}
   <div class="card stack" id="push-card" hidden></div>
   <div class="card stack"><h2 class="ct">Datele tale personale</h2><p class="muted small">Cum folosim datele tale: ${gdprLink()}</p></div>
   <div class="card stack"><h2 class="ct">Parolă</h2><p class="muted small">Îți alegi o parolă nouă aici, fără email.</p><div class="row"><button class="btn quiet" data-act="pw">Schimbă parola</button><button class="btn quiet" data-act="logout">${ic('out')} Deconectare</button></div></div>
  </div></div>`;
}
async function onProfile(e) {
  e.preventDefault();
  const fn = document.getElementById('pf-fn').value.trim(), ln = document.getElementById('pf-ln').value.trim(), upd = { phone: document.getElementById('pf-ph').value.trim() || null };
  if (isAdmin()) Object.assign(upd, { first_name: fn, last_name: ln });
  const { error } = await sb.from('people').update(upd).eq('id', S.me.id);
  if (error) return toast(errMsg(error));
  Object.assign(S.me, upd);
  if (!isAdmin() && (fn !== S.me.first_name || ln !== S.me.last_name)) {
    const { error: e2 } = await sb.rpc('cere_date', { p_first: fn, p_last: ln });
    if (e2) return toast(errMsg(e2));
    toast('Cererea a fost trimisă administrației.');
  } else toast('Salvat.');
  render();
}
async function sendEmailLink(a) {
  const { data, error } = await sb.auth.updateUser({ email: a }, { emailRedirectTo: location.origin + location.pathname });
  if (!error && data?.user) S.session.user = data.user;
  return error;
}
function emailModal() {
  openModal(`<form class="modal" id="em-form" role="dialog" aria-modal="true" aria-labelledby="em-h"><div class="row between"><h2 id="em-h">Schimbă e-mailul</h2><button type="button" class="btn quiet sm" data-act="m-close" aria-label="Închide">${ic('x')}</button></div>
   <p class="muted small">${isAdmin() ? 'E-mailul e și contul tău de logare. Îți trimitem un link de confirmare pe adresa nouă; schimbarea intră în vigoare după ce apeși pe el.' : 'E-mailul e și contul tău de logare. Schimbarea o aprobă administrația. După aprobare, confirmi adresa nouă din „Contul meu”; până atunci intri cu adresa de acum.'}</p>
   <label class="f">E-mail actual<input value="${esc(S.me.email)}" disabled></label>
   <label class="f">E-mail nou<input id="em-new" type="email" required autocomplete="email" placeholder="nume@exemplu.ro"></label>
   <label class="f">Scrie-l încă o dată<input id="em-new2" type="email" required autocomplete="off"></label>
   <p class="err" id="em-err"></p>
   <div class="row" style="justify-content:flex-end"><button type="button" class="btn ghost" data-act="m-close">Renunță</button><button class="btn" type="submit">${isAdmin() ? 'Trimite linkul de confirmare' : 'Trimite cererea'}</button></div></form>`, w => w.querySelector('#em-form').addEventListener('submit', oData(async ev => {
    ev.preventDefault(); const a = document.getElementById('em-new').value.trim().toLowerCase(), b = document.getElementById('em-new2').value.trim().toLowerCase(), err = document.getElementById('em-err');
    if (a !== b) { err.textContent = 'Cele două adrese nu sunt la fel.'; return; }
    if (a === S.me.email.toLowerCase()) { err.textContent = 'Aceasta e deja adresa ta.'; return; }
    if (!isAdmin()) { const { error } = await sb.rpc('cere_date', { p_email: a }); if (error) { err.textContent = errMsg(error); return; } closeModal(); toast('Cererea a fost trimisă administrației.'); render(); return; }
    const error = await sendEmailLink(a); if (error) { err.textContent = errMsg(error); return; }
    closeModal(); toast('Ți-am trimis linkul de confirmare la ' + a + '.'); render();
  })));
}

/* utilizatori */
const accOpts = cur => Object.entries(ACCESS).filter(([k]) => isSuper() || k !== 'admin' || cur === 'admin');
const ACCESS = { locatar: ['Locatar', 'line'], admin: ['Admin', 'ok'], administrator: ['Administrator', 'ok'], paza: ['Pază', 'gold'], handyman: ['Handyman', 'gold'], facility: ['Facility Manager', 'gold'], contabilitate: ['Contabilitate', 'gold'] };
const USTAT = { neinvitat: ['Fără cont', 'line'], invitat: ['Fără cont', 'line'], inregistrat: ['Înregistrat', 'ok'], in_asteptare: ['În așteptare', 'warn'], dezactivat: ['Dezactivat', 'line'], fost: ['Fost locatar', 'line'] };
const uStatus = p => { const v = USTAT[p.status] || [p.status, 'line']; return `<span class="chip ${v[1]}">${v[0]}</span>`; };
const activeUnits = p => (p.unit_members || []).filter(m => !m.until || new Date(m.until) >= dayStart(new Date()));
const miniPlates = l => l.length ? `<div class="mplates">${l.map(x => `<span class="mplate" title="${esc(x)}">${esc(x)}</span>`).join('')}</div>` : '<span class="muted small">—</span>';
async function loadPeople(force) {
  if (S.cache.people && !force) return S.cache.people;
  const [{ data, error }, { data: veh }] = await Promise.all([
    sb.from('people').select('id, first_name, last_name, email, phone, access, status, until_date, added_by_unit, auth_user_id, unit_members(id, unit_code, relation, until), parking_accounts(id, location, spaces, metrici_name, spots)').order('last_name').limit(3000),
    sb.from('vehicles').select('person_id, plate, active').eq('active', true).limit(5000)
  ]);
  if (error) throw error;
  const cars = {}; (veh || []).forEach(v => (cars[v.person_id] ||= []).push(v.plate));
  data.forEach(p => { p.cars = cars[p.id] || []; });
  return (S.cache.people = data);
}
async function audit(personId, field, from, to) { await sb.from('audit_log').insert({ person_id: personId, field, old_value: from ?? null, new_value: to ?? null, actor_id: S.me.id, actor_label: fullName(S.me), at: new Date().toISOString() }); }
// conturile de parcare din Metrici ale unei persoane: unde, câte locuri, numele locurilor
const PKLOC = { 'Avalon-Exterior': 'Afară', 'Avalon-Interior': 'Subteran', 'Avalon-Interior (faza 2)': 'Subsol faza 2' };
const pkCell = acc => (acc || []).length ? (acc || []).slice().sort((a, b) => (a.location || '').localeCompare(b.location || '')).map(a => `<div class="pkc"><b>${esc(PKLOC[a.location] || a.location || '')}</b> · ${a.spaces ?? '?'} ${a.spaces === 1 ? 'loc' : 'locuri'}${(a.spots || []).length ? `<span class="muted small" data-notr>${esc(a.spots.join(', '))}</span>` : ''}</div>`).join('') : '<span class="muted small">—</span>';
const pkOpt = a => `${a.metrici_name}${a.spots?.length ? '' : ''} · ${a.spaces ?? '?'} ${a.spaces === 1 ? 'loc' : 'locuri'}`;
// cine nu mai are nicio unitate activă: în tabel apare ce a fost și pe ce unități
const fostL = k => REL[k] && REL[k] !== '–' ? 'Fost ' + REL[k].toLowerCase() : 'Fost locatar';
const fostRel = p => [...new Set((p.unit_members || []).map(m => m.relation))];
const fostTxt = p => fostRel(p).map(k => `<span>${fostL(k)} pe</span> <span data-notr>${(p.unit_members || []).filter(m => m.relation === k).map(m => esc(m.unit_code)).join(', ')}</span>`).join('<br>');
async function pageUsers() {
  if (!isAdmin()) return pageMyUnits();
  const [all, reqs, ul] = await Promise.all([loadPeople(), loadReqs(), unitsList()]), bld = new Map(ul.map(u => [u.code, u.building])), userBlock = c => bld.get(c) || blockOf(c), q = norm(S.cache.uq || ''), b = S.cache.ublock || 'Toate', st = S.cache.ustat || 'toate', ac = S.cache.uacc || 'toate', rl = S.cache.urel || 'toate';
  // relația se caută pe apartamente și case; parcările și boxele contează doar la cine nu are locuință sau când e aleasă zona lor
  const homes = p => activeUnits(p).filter(m => !isAnexa(m.unit_code) && m.relation !== 'fara_apartament');
  const relOk = p => rl === 'toate' || (rl === 'fara_apartament' ? !homes(p).length : (b !== 'Toate' ? activeUnits(p).filter(m => userBlock(m.unit_code) === b) : homes(p).length ? homes(p) : activeUnits(p)).some(m => m.relation === rl));
  const blocks = [...new Set(all.flatMap(p => activeUnits(p).map(m => userBlock(m.unit_code))))].filter(Boolean).sort((x, y) => BLKO.indexOf(x) - BLKO.indexOf(y) || x.localeCompare(y));
  const list = all.filter(p => (b === 'Toate' || activeUnits(p).some(m => userBlock(m.unit_code) === b)) && (st === 'toate' || p.status === st || (st === 'neinvitat' && p.status === 'invitat')) && (ac === 'toate' || p.access === ac) && relOk(p)
    && (!q || norm([p.first_name, p.last_name, p.email, p.phone, ...(p.unit_members || []).map(m => m.unit_code), ...p.cars, ...(p.parking_accounts || []).flatMap(a => a.spots || [])].join(' ')).includes(q)))
    .sort((x, y) => (activeUnits(x)[0]?.unit_code || '~').localeCompare(activeUnits(y)[0]?.unit_code || '~', 'ro', { numeric: true }) || (x.last_name || '').localeCompare(y.last_name || ''));
  const pend = all.filter(p => p.status === 'in_asteptare');
  const shown = list;
  const rows = shown.map(p => { const um = activeUnits(p), res = um.filter(m => !isAnexa(m.unit_code)), anx = um.filter(m => isAnexa(m.unit_code)), m0 = res[0] || um[0] || (p.unit_members || [])[0];
    return `<tr><td class="ucell"><b>${esc(fullName(p))}</b><span class="muted small">${esc(p.email)}</span>${p.phone ? `<span class="muted small">${esc(p.phone)}</span>` : ''}</td>
    <td>${um.length ? res.map(m => esc(m.unit_code)).join('<br>') : fostTxt(p) || '<span class="muted">—</span>'}${anx.length ? `<div class="muted small" data-notr>${anx.map(m => esc(m.unit_code)).join(', ')}</div>` : ''}${p.until_date ? `<div class="muted small">până la ${fmtDate(p.until_date)}</div>` : ''}</td>
    <td>${p.status === 'fost' ? '<span class="muted small">—</span>' : miniPlates(p.cars)}</td>
    <td>${pkCell(p.parking_accounts)}</td>
    <td>${!um.length && m0 ? `<span class="muted small">${fostRel(p).map(k => `<span>${fostL(k)}</span>`).join('<br>')}</span>` : m0 ? `<select class="rolesel" data-mid="${m0.id}" data-pid="${p.id}" aria-label="Relația cu unitatea pentru ${esc(fullName(p))}">${Object.entries(REL).map(([k, l]) => `<option value="${k}" ${m0.relation === k ? 'selected' : ''}>${l === '–' ? 'Fără apartament' : l}</option>`).join('')}</select>` : '<span class="muted small">Fără apartament</span>'}</td>
    <td><select class="accsel acc-${p.access}" data-pid="${p.id}" aria-label="Acces în aplicație pentru ${esc(fullName(p))}" ${p.access === 'admin' && !isSuper() ? 'disabled' : ''}>${accOpts(p.access).map(([k, v]) => `<option value="${k}" ${p.access === k ? 'selected' : ''}>${v[0]}</option>`).join('')}</select></td>
    <td>${uStatus(p)}</td>
    <td><div class="row" style="gap:6px;flex-wrap:nowrap"><button class="btn quiet sm" data-act="u-units" data-id="${p.id}">Unități</button><button class="btn quiet sm" data-act="au-open" data-id="${p.id}">Istoric</button>
     ${p.status === 'in_asteptare' ? `<button class="btn sm" data-act="u-approve" data-id="${p.id}">Aprobă</button><button class="btn quiet sm" data-act="u-reject" data-id="${p.id}">Respinge</button>`
      : p.status === 'dezactivat' || p.status === 'fost' ? `<button class="btn sm grey" data-act="u-activate" data-id="${p.id}">Reactivează</button>`
      : p.id === S.me.id ? '' : `<button class="btn sm softbad" data-act="u-deact" data-id="${p.id}" title="Persoana nu se mai poate loga. Se poate reactiva oricând.">Dezactivează</button>`}</div></td></tr>`; }).join('');
  const opt = (v, cur, l) => `<option value="${v}" ${cur === v ? 'selected' : ''}>${l}</option>`;
  return `<div class="head"><div class="stack" style="gap:4px"><h1>Utilizatori</h1><p class="muted">Toți cei din lista asociației. <b>Relația cu apartamentul</b> spune cine e persoana (proprietar, chiriaș, familie). <b>Accesul în aplicație</b> spune ce poate face: Locatar, Admin sau Pază. Le schimbi direct din tabel.</p></div>
   <div class="row"><button class="btn" data-act="u-add">${ic('plus')} Adaugă utilizator</button><button class="btn ghost" data-act="sale-open">${ic('home')} Schimbare proprietar</button></div></div>
  ${reqCard(reqs)}
  ${pend.length ? `<div class="card stack" style="border-color:var(--warn)"><h3>Cereri de aprobat (${pend.length})</h3><p class="muted small">Persoanele adăugate de locatari în apartamentul lor (familie, chiriași) au nevoie de aprobare. După aprobare își fac singure cont, cu emailul din cerere.</p>
   <div class="list">${pend.map(p => `<div class="item">${ic('user')}<span class="grow stack" style="gap:2px"><span><b>${esc(fullName(p))}</b> · ${esc(REL[(p.unit_members || [])[0]?.relation] || '')}</span><span class="muted small">${esc((p.unit_members || []).map(m => m.unit_code).join(', '))} · ${esc(p.email)} · adăugat de ${esc(p.added_by_unit || 'locatari')}</span></span><button class="btn sm" data-act="u-approve" data-id="${p.id}">Aprobă</button><button class="btn quiet sm" data-act="u-reject" data-id="${p.id}">Respinge</button></div>`).join('')}</div></div>` : ''}
  <div class="card stack">
   <label class="gsearch" style="max-width:none" for="u-q">${ic('search')}<input id="u-q" type="search" value="${esc(S.cache.uq || '')}" placeholder="Caută după nume, e-mail, apartament, telefon sau număr de mașină" autocomplete="off"></label>
   <div class="form-grid u-f">
    <label class="f">Zonă<select id="u-block">${['Toate', ...blocks].map(x => opt(x, b, BLKL[x] || x)).join('')}</select></label>
    <label class="f">Relație<select id="u-rel">${opt('toate', rl, 'Toate')}${Object.entries(REL).map(([k, l]) => opt(k, rl, l === '–' ? 'Fără apartament' : l)).join('')}</select></label>
    <label class="f">Acces<select id="u-acc">${opt('toate', ac, 'Toate')}${Object.entries(ACCESS).map(([k, v]) => opt(k, ac, v[0])).join('')}</select></label>
    <label class="f">Status<select id="u-stat">${opt('toate', st, 'Toate')}${Object.entries(USTAT).filter(([k]) => !['invitat', 'in_asteptare'].includes(k)).map(([k, v]) => opt(k, st, v[0])).join('')}</select></label></div>
   <p class="muted small">${list.length} utilizatori</p>
   <div class="tablewrap"><table class="rep users"><thead><tr><th>Nume și contact</th><th>Apartament</th><th>Mașini</th><th>Parcare</th><th>Relația cu apartamentul</th><th>Acces în aplicație</th><th>Status</th><th></th></tr></thead><tbody>${rows || '<tr><td colspan="8" class="muted">Niciun utilizator găsit.</td></tr>'}</tbody></table></div></div>`;
}
async function pageMembers() {
  const codes = S.units.map(u => u.code);
  if (!codes.length) return `<div class="head"><h1>Utilizatori</h1></div><p class="muted">Nu ai nicio unitate legată.</p>`;
  const unit = S.cache.memUnit || codes[0];
  const { data, error } = await sb.from('unit_members').select('id, relation, until, person_id, people(id, first_name, last_name, email, status)').eq('unit_code', unit); if (error) throw error;
  const mine = (data || []).filter(m => !m.until || new Date(m.until) >= dayStart(new Date()));
  return `<div class="head"><div class="stack" style="gap:4px"><h1>Utilizatori</h1><p class="muted">Persoanele cu cont pentru ${esc(unit)}. Poți adăuga familia sau chiriașul. Administrația aprobă contul nou.</p></div>
   ${codes.length > 1 ? `<label class="f">Unitatea<select id="mem-unit">${codes.map(c => `<option ${c === unit ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></label>` : ''}</div>
  <div class="card stack"><div class="list">${mine.map(m => { const p = m.people || {}, me = p.id === S.me.id; return `<div class="item">${ic('user')}<span class="grow stack" style="gap:2px"><span><b>${esc(fullName(p))}</b>${me ? ' <span class="chip ok">tu</span>' : ''}</span><span class="muted small">${esc(REL[m.relation] || '')} · ${esc(p.email || '')}</span></span>${uStatus(p)}
   ${!me && ['membru_familie', 'chirias'].includes(m.relation) ? `<button class="btn quiet sm" data-act="mem-remove" data-id="${p.id}" data-u="${esc(unit)}">Scoate din apartament</button>` : ''}</div>`; }).join('') || '<p class="muted">Nicio persoană.</p>'}</div></div>
  <form class="card stack" id="mem-form" data-u="${esc(unit)}"><h3>Adaugă o persoană în apartament</h3>
   <div class="form-grid"><label class="f">Prenume<input id="um-first" required></label><label class="f">Nume<input id="um-last" required></label>
   <label class="f">E-mail<input id="um-email" type="email" required></label><label class="f">Cine este<select id="um-role"><option value="membru_familie">Membru de familie</option><option value="chirias">Chiriaș</option></select></label></div>
   <div class="row"><button class="btn" type="submit">${ic('plus')} Trimite cererea</button><span class="muted small">După ce administrația aprobă, persoana își face singură cont, cu acest email.</span><span class="err" id="um-err"></span></div></form>`;
}
async function addUserModal() {
  const ctx = await unitCtx(), free = ctx.acc.filter(a => !a.person_id);
  openModal(`<form class="modal pkmodal" id="ua-form" role="dialog" aria-modal="true" aria-labelledby="ua-h"><div class="row between"><h2 id="ua-h">Utilizator nou</h2><button type="button" class="btn quiet sm" data-act="m-close" aria-label="Închide">${ic('x')}</button></div>
   <div class="form-grid"><label class="f">Prenume<input id="ua-first" required></label><label class="f">Nume<input id="ua-last" required></label>
   <label class="f">E-mail<input id="ua-email" type="email" required></label><label class="f">Telefon<input id="ua-phone" type="tel"></label>
   ${unitPickers('ua', ctx)}
   <label class="f">Relația cu unitățile alese<select id="ua-rel">${Object.entries(REL).filter(([k]) => k !== 'fara_apartament').map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select></label>
   <label class="f">Acces în aplicație<select id="ua-acc">${accOpts().map(([k, v]) => `<option value="${k}">${v[0]}</option>`).join('')}</select></label>
   <label class="f full">Alt cont Metrici (dacă nu a apărut mai sus)<select id="ua-alt"><option value="">—</option>${free.map(a => `<option value="${a.id}">${esc(pkOpt(a))}</option>`).join('')}</select></label>
   <p class="muted small full" style="margin:0">Scrie câteva caractere și alege din listă; poți alege mai multe. Lângă fiecare cod scrie cine îl ocupă acum. Fără apartament: personal / pază.</p></div>
   <p class="err" id="ua-err"></p>
   <div class="row" style="justify-content:flex-end"><button type="button" class="btn ghost" data-act="m-close">Renunță</button><button class="btn" type="submit">Adaugă</button></div></form>`, w => {
    const pk = wireUnitPickers(w, 'ua', ctx);
    w.querySelector('#ua-form').addEventListener('submit', oData(async ev => {
      ev.preventDefault(); const v = id => document.getElementById(id).value.trim(), err = document.getElementById('ua-err');
      if (pk.pending()) { err.textContent = 'Ai scris un cod care nu e ales din listă. Alege-l din listă sau șterge-l.'; return; }
      const codes = pk.codes(), rel = v('ua-rel'), accs = [...new Set([...pk.accounts(), v('ua-alt')].filter(Boolean))];
      const { data: p, error } = await sb.from('people').insert({ first_name: v('ua-first'), last_name: v('ua-last'), email: v('ua-email').toLowerCase(), phone: v('ua-phone') || null, access: v('ua-acc'), status: 'neinvitat' }).select('*').single();
      if (error) { err.textContent = /duplicate|unique/i.test(error.message) ? 'Există deja o persoană cu acest email.' : errMsg(error); return; }
      if (codes.length) { const { error: e2 } = await sb.from('unit_members').insert(codes.map(c => ({ unit_code: c, person_id: p.id, relation: rel, since: dateInput(new Date()) }))); if (e2) { err.textContent = errMsg(e2); return; } }
      if (accs.length) { const { error: e4 } = await sb.from('parking_accounts').update({ person_id: p.id }).in('id', accs).is('person_id', null); if (e4) { err.textContent = errMsg(e4); return; }
        await audit(p.id, 'Cont de parcare', null, ctx.acc.filter(a => accs.includes(a.id)).map(pkOpt).join('; ')); }
      await audit(p.id, 'Cont nou', null, codes.length ? `${REL[rel]} ${codes.join(', ')}` : 'fără apartament');
      closeModal(); S.cache.people = null; toast('Utilizator adăugat.'); render();
    }));
  });
}
// unitățile unui utilizator existent: ce are acum (apartamente, parcări, boxe, conturi Metrici) + adăugare / scoatere
/* unitățile mele – locatarul își vede unitățile și cere adăugarea unui chiriaș / membru de familie (aprobă administrația) */
const KINDL = { apartament: 'Apartament', townhouse: 'Casă', vila: 'Vilă', comercial: 'Spațiu comercial', parcare: 'Loc de parcare', boxa: 'Boxă', bicicleta: 'Boxă', alta: 'Unitate' };
const REQST = { in_asteptare: ['În așteptare', 'warn'], aprobat: ['Aprobată', 'ok'], respins: ['Respinsă', 'bad'], anulat: ['Anulată', 'line'] };
const relTxt = r => (REL[r] || '').toLowerCase();
const DAT = 'Dat unui chiriaș: cât timp e la el, doar chiriașul pune mașini pe acest loc.';
async function pageMyUnits() {
  const mine = [...S.units, ...(S.anexe || [])];
  const head = `<div class="head"><div class="stack" style="gap:4px"><h1>Unitățile mele</h1><p class="muted">${[...S.units, ...(S.anexe || [])].some(u => u.relation !== 'chirias') ? 'Apartamentul, locurile de parcare și boxele tale. Poți adăuga un chiriaș sau un membru de familie și poți scoate pe oricine, inclusiv un coproprietar: cererea ajunge la administrație, iar până la aprobare o poți modifica sau anula. Rolul cuiva pe apartament sau casă îl schimbi cu „Modifică”.' : 'Unitățile în care stai cu chirie, adăugate de proprietar.'}</p></div></div>`;
  if (!mine.length) return head + `<div class="card"><p class="muted">Nu ai nicio unitate legată. Dacă e o greșeală, scrie-ne dintr-un tichet.</p></div>`;
  const codes = mine.map(u => u.code);
  const [{ data: mem, error }, { data: req, error: e2 }, { data: fam }] = await Promise.all([
    sb.from('unit_members').select('id, unit_code, relation, until, person_id, people(id, first_name, last_name, email, status)').in('unit_code', codes),
    sb.from('member_requests').select('*').eq('requested_by', S.me.id).neq('kind', 'date').order('updated_at', { ascending: false }).limit(50),
    sb.rpc('parcarea_familiei')]);
  if (error) throw error; if (e2) throw e2;
  S.cache.myReq = req || [];
  const today = dayStart(new Date());
  const act = (mem || []).filter(m => (!m.until || new Date(m.until) >= today) && m.people && m.people.status !== 'fost');
  const pend = S.cache.myReq.filter(r => r.status === 'in_asteptare');
  const rmq = (pid, code, kind = 'stergere') => pend.find(r => r.kind === kind && r.person_id === pid && (r.units || []).includes(code));
  const recent = S.cache.myReq.filter(r => ['aprobat', 'respins'].includes(r.status) && Date.now() - new Date(r.updated_at) < 30 * 864e5);
  // pe locul meu de parcare au acces și proprietarii / membrii de familie din apartamentul meu (private.familia_mea)
  const homes = S.units.filter(u => ['proprietar', 'membru_familie'].includes(u.relation)).map(u => u.code);
  const dat = u => u.kind === 'parcare' && u.relation === 'proprietar' && act.some(m => m.unit_code === u.code && m.relation === 'chirias'); // loc dat unui chiriaș
  const famOn = u => u.kind !== 'parcare' || u.relation !== 'proprietar' ? [] : act.filter((m, k) => homes.includes(m.unit_code) && ['proprietar', 'membru_familie'].includes(m.relation) && m.person_id !== S.me.id
    && !act.some(x => x.unit_code === u.code && x.person_id === m.person_id) && act.findIndex(x => x.person_id === m.person_id && homes.includes(x.unit_code) && ['proprietar', 'membru_familie'].includes(x.relation)) === k);
  const card = u => {
    const ppl = act.filter(m => m.unit_code === u.code).sort((a, b) => (a.person_id === S.me.id ? -1 : b.person_id === S.me.id ? 1 : 0)), rq = pend.filter(r => r.kind === 'adaugare' && (r.units || []).includes(u.code));
    const owner = u.relation === 'proprietar', res = !isAnexa(u.code) && !['parcare', 'boxa', 'bicicleta'].includes(u.kind);
    return `<div class="card stack" style="gap:10px"><div class="row between" style="flex-wrap:wrap;gap:8px"><span class="stack" style="gap:2px"><b data-notr style="font-size:18px">${esc(u.code)}</b><span class="muted small">${esc(KINDL[u.kind] || 'Unitate')} · tu: ${esc(relTxt(u.relation))}</span></span>
      ${owner || (res && u.relation !== 'chirias') ? `<button class="btn ghost sm" data-act="mu-add" data-u="${esc(u.code)}">${ic('plus')} ${owner ? 'Adaugă chiriaș sau membru de familie' : 'Adaugă membru de familie'}</button>` : ''}</div>
     ${dat(u) ? `<p class="note" style="margin:0"><span>${DAT}</span></p>` : ''}
     <div class="list">${ppl.map(m => { const p = m.people, me = p.id === S.me.id, can = !me && owner && ['proprietar', 'membru_familie', 'chirias'].includes(m.relation), chg = can && rmq(p.id, u.code, 'schimbare'); return `<div class="item" style="flex-wrap:wrap">${ic('user')}<span class="grow stack" style="gap:2px"><span><b>${esc(fullName(p))}</b>${me ? ' <span class="chip ok">tu</span>' : ''}</span><span class="muted small">${esc(REL[m.relation] || '')}${p.email && !me ? ' · ' + esc(p.email) : ''}</span></span>
       ${chg ? `<span class="chip warn">Schimbare în așteptare: ${esc(relTxt(chg.relation))}</span><button class="btn quiet sm" data-act="mu-cancel" data-id="${chg.id}">Anulează</button>` : can ? (rmq(p.id, u.code) ? `<span class="chip warn">Scoatere în așteptare</span><button class="btn quiet sm" data-act="mu-cancel" data-id="${rmq(p.id, u.code).id}">Anulează</button>` : `${res ? `<button class="btn quiet sm" data-act="rel-ask" data-id="${p.id}" data-u="${esc(u.code)}" data-r="${m.relation}" data-n="${esc(fullName(p))}">Modifică</button>` : ''}<button class="btn quiet sm" data-act="mem-remove" data-id="${p.id}" data-u="${esc(u.code)}" data-r="${m.relation}" data-n="${esc(fullName(p))}">Scoate</button>`) : ''}</div>`; }).join('')}
      ${famOn(u).map(m => `<div class="item">${ic('user')}<span class="grow stack" style="gap:2px"><b data-notr>${esc(fullName(m.people))}</b><span class="muted small"><span>${m.relation === 'proprietar' ? 'Coproprietar' : 'Membru de familie'}</span> · <span>acces prin</span> <span data-notr>${esc(m.unit_code)}</span></span></span></div>`).join('')}
      ${rq.map(r => `<div class="item" style="background:var(--warn-soft, #fff6e0)">${ic('user')}<span class="grow stack" style="gap:2px"><span><b>${esc(r.first_name + ' ' + r.last_name)}</b> <span class="chip warn">În așteptare</span></span><span class="muted small">${esc(REL[r.relation] || '')} · ${esc(r.email)}${(r.units || []).length > 1 ? ' · și pe ' + esc(r.units.filter(c => c !== u.code).join(', ')) : ''}${r.edits ? ' · modificată ' + fmtDT(r.updated_at) : ' · trimisă ' + fmtDT(r.created_at)}</span></span>
       <button class="btn quiet sm" data-act="mu-edit" data-id="${r.id}">Modifică</button><button class="btn quiet sm" data-act="mu-cancel" data-id="${r.id}">Anulează</button></div>`).join('')}
      ${!ppl.length && !rq.length ? '<p class="muted small">Nicio persoană.</p>' : ''}</div></div>`; };
  const grp = (t, list, extra = '') => list.length || extra ? `<h2 class="ct" style="margin:18px 0 6px">${t}</h2><div class="stack">${list.map(card).join('')}${extra}</div>` : '';
  // locul de parcare al altcuiva din familie arată la fel ca la proprietar, inclusiv când e dat unui chiriaș
  const pers = (n, sub, me) => `<div class="item">${ic('user')}<span class="grow stack" style="gap:2px"><span><b data-notr>${esc(n)}</b>${me ? ' <span class="chip ok">tu</span>' : ''}</span><span class="muted small">${sub}</span></span></div>`;
  const myHome = S.units.find(u => homes.includes(u.code));
  const famSpots = (fam?.locuri || []).map(l => `<div class="card stack" style="gap:10px"><span class="stack" style="gap:2px"><b data-notr style="font-size:18px">${esc(l.code)}</b><span class="muted small"><span>Loc de parcare trecut pe</span> <span data-notr>${esc(l.owner)}</span></span></span>
    ${l.dat ? `<p class="note" style="margin:0"><span>${DAT}</span></p>` : ''}
    <div class="list">${(l.oameni || []).map(o => pers(o.nume, `<span>${esc(REL[o.rel] || '')}</span>`)).join('')}${myHome ? pers(fullName(S.me), `<span>${myHome.relation === 'proprietar' ? 'Coproprietar' : 'Membru de familie'}</span> · <span>acces prin</span> <span data-notr>${esc(myHome.code)}</span>`, true) : ''}</div></div>`).join('');
  return head + `${recent.length ? `<div class="card stack" style="gap:6px"><b>Răspunsuri recente de la administrație</b>${recent.map(r => `<div class="row" style="gap:8px;flex-wrap:wrap"><span class="chip ${REQST[r.status][1]}">${REQST[r.status][0]}</span><span>${r.kind === 'stergere' ? 'Scoatere: ' : r.kind === 'schimbare' ? 'Schimbare de rol: ' : ''}${esc(r.first_name + ' ' + r.last_name)} · ${esc(relTxt(r.relation))} · ${esc((r.units || []).join(', '))}</span>${r.admin_note ? `<span class="muted small">„${esc(r.admin_note)}”</span>` : ''}${r.status === 'aprobat' ? `<span class="muted small">${r.kind === 'stergere' ? 'Persoana a fost scoasă de pe unitate.' : r.kind === 'schimbare' ? 'Rolul a fost schimbat.' : 'Primește invitația pe email.'}</span>` : ''}</div>`).join('')}</div>` : ''}
   ${grp('Apartament / casă', S.units)}${grp('Locuri de parcare', (S.anexe || []).filter(u => u.kind === 'parcare'), famSpots)}${grp('Boxe', (S.anexe || []).filter(u => u.kind !== 'parcare'))}`;
}
function muModal(unit, rid) {
  const r = rid ? (S.cache.myReq || []).find(x => x.id === rid) : null; if (rid && !r) return;
  const mine = [...S.units, ...(S.anexe || [])], canTen = mine.filter(u => u.relation === 'proprietar'), canFam = S.units.filter(u => u.relation !== 'chirias'); // chiriașul nu adaugă membri de familie
  const sel0 = new Set(r ? r.units : [unit]);
  const rel0 = r?.relation || (canTen.some(u => u.code === unit) ? 'chirias' : 'membru_familie');
  openModal(`<form class="modal" id="mu-form" role="dialog" aria-modal="true" aria-labelledby="mu-h"><div class="row between"><h2 id="mu-h">${r ? 'Modifică cererea' : 'Adaugă o persoană'}</h2><button type="button" class="btn quiet sm" data-act="m-close" aria-label="Închide">${ic('x')}</button></div>
    ${r ? '<p class="note"><span>Cererea e încă în așteptare. Ce modifici aici se actualizează în aceeași cerere la administrație.</span></p>' : ''}
    <div class="form-grid"><label class="f">Cine este<select id="mu-rel">${canTen.length ? '<option value="chirias">Chiriaș</option>' : ''}${canFam.length ? '<option value="membru_familie">Membru de familie</option>' : ''}</select></label>
     <label class="f">Prenume<input id="mu-first" required autocomplete="off"></label><label class="f">Nume<input id="mu-last" required autocomplete="off"></label>
     <label class="f">E-mail<input id="mu-email" type="email" required autocomplete="off"></label><label class="f">Telefon (opțional)<input id="mu-phone" type="tel" autocomplete="off"></label></div>
    <div class="stack" style="gap:6px"><b>Pe ce unități</b><div id="mu-units" class="stack" style="gap:4px"></div></div>
    <p class="muted small" style="margin:0">Cererea ajunge la administrație. După aprobare, persoana își face singură cont, cu acest email.</p><p class="err" id="mu-err"></p>
    <div class="row" style="justify-content:flex-end"><button type="button" class="btn ghost" data-act="m-close">Renunță</button><button class="btn" type="submit">${r ? 'Salvează modificarea' : 'Trimite cererea'}</button></div></form>`, w => {
    const box = w.querySelector('#mu-units'), relSel = w.querySelector('#mu-rel');
    relSel.value = rel0;
    if (r) { w.querySelector('#mu-first').value = r.first_name; w.querySelector('#mu-last').value = r.last_name; w.querySelector('#mu-email').value = r.email; w.querySelector('#mu-phone').value = r.phone || ''; }
    const draw = () => {
      const list = relSel.value === 'chirias' ? canTen : canFam, cur = new Set([...box.querySelectorAll('input:checked')].map(i => i.value)), keep = box.children.length ? cur : sel0;
      box.innerHTML = list.map(u => `<label class="sw small"><span><b data-notr>${esc(u.code)}</b> · ${esc(KINDL[u.kind] || 'Unitate')}</span><input type="checkbox" class="mu-u" value="${esc(u.code)}" ${keep.has(u.code) ? 'checked' : ''}></label>`).join('') || '<span class="muted small">Nicio unitate potrivită.</span>';
    };
    draw(); relSel.addEventListener('change', draw);
    w.querySelector('#mu-form').addEventListener('submit', oData(async ev => {
      ev.preventDefault(); const v = id => w.querySelector('#' + id).value.trim(), err = w.querySelector('#mu-err'), btn = ev.submitter || w.querySelector('button[type=submit]');
      const units = [...box.querySelectorAll('.mu-u:checked')].map(i => i.value);
      if (!units.length) { err.textContent = 'Alege cel puțin o unitate.'; return; }
      const args = { p_units: units, p_relation: relSel.value, p_first: v('mu-first'), p_last: v('mu-last'), p_email: v('mu-email'), p_phone: v('mu-phone') };
      btn.disabled = true;
      const { error } = r ? await sb.rpc('modifica_cerere', { p_id: r.id, ...args }) : await sb.rpc('cere_persoana', args);
      if (error) { btn.disabled = false; err.textContent = errMsg(error); return; }
      closeModal(); toast(r ? 'Cererea a fost actualizată.' : 'Cererea a fost trimisă la administrație.'); render();
    }));
  });
}
// administrație: cererile de chiriași / familie trimise de locatari
async function loadReqs() {
  const { data, error } = await sb.from('member_requests').select('*, req:people!member_requests_requested_by_fkey(first_name, last_name, email)').eq('status', 'in_asteptare').order('created_at');
  if (error) { console.error(error); return []; }
  return (S.cache.reqs = data || []);
}
const reqOwn = r => !['adaugare', 'date'].includes(r.kind) && (r.old_relation || r.relation) === 'proprietar';
const dateItem = r => { const q = r.req || {}, nm = fullName(q) !== fullName(r), em = (q.email || '').toLowerCase() !== r.email.toLowerCase();
  return `<div class="item" style="flex-wrap:wrap">${ic('user')}<span class="grow stack" style="gap:2px"><span><span class="chip warn">Date de contact</span> <b data-notr>${esc(fullName(q))}</b> · <span data-notr>${esc((r.units || []).join(', '))}</span></span>
   ${nm ? `<span><span>Nume:</span> <span data-notr>${esc(fullName(q))} → <b>${esc(fullName(r))}</b></span></span>` : ''}${em ? `<span style="overflow-wrap:anywhere"><span>E-mail:</span> <span data-notr>${esc(q.email || '')} → <b>${esc(r.email)}</b></span></span>` : ''}
   <span class="muted small">${fmtDT(r.created_at)}${em ? ' · <span>E-mailul se schimbă după ce persoana confirmă adresa nouă.</span>' : ''}</span></span>
   <span class="row" style="gap:6px"><button class="btn sm" data-act="mr-approve" data-id="${r.id}" data-dt="1">Aprobă</button><button class="btn quiet sm" data-act="mr-reject" data-id="${r.id}">Respinge</button></span></div>`; };
const reqCard = reqs => reqs.length ? `<div class="card stack" style="border-color:var(--warn)"><h3>Cereri de la locatari (${reqs.length})</h3><p class="muted small">Persoane adăugate, scoase sau cu rolul schimbat de proprietari pe unitățile lor și modificări de nume sau e-mail. Dacă locatarul modifică o cerere, se actualizează aici, în aceeași cerere.</p>
  <div class="list">${reqs.map(r => r.kind === 'date' ? dateItem(r) : `<div class="item" style="flex-wrap:wrap">${ic('user')}<span class="grow stack" style="gap:2px"><span>${r.kind === 'stergere' ? '<span class="chip bad">Scoatere</span> ' : r.kind === 'schimbare' ? '<span class="chip warn">Schimbare de rol</span> ' : '<span class="chip ok">Adăugare</span> '}<b>${esc(r.first_name + ' ' + r.last_name)}</b> · ${r.kind === 'schimbare' ? `${esc(REL[r.old_relation] || REL[r.relation === 'chirias' ? 'membru_familie' : 'chirias'])} → ` : ''}${esc(REL[r.relation] || '')} · <span data-notr>${esc((r.units || []).join(', '))}</span></span>
   <span class="muted small">${esc(r.email)}${r.phone ? ' · ' + esc(r.phone) : ''} · cerută de ${esc(fullName(r.req || {}))} · ${fmtDT(r.created_at)}${r.edits ? ` · <b>modificată de ${r.edits} ${r.edits === 1 ? 'dată' : 'ori'}</b>, ultima ${fmtDT(r.updated_at)}` : ''}</span>${reqOwn(r) ? '<span class="chip bad" style="align-self:flex-start;white-space:normal">E coproprietar: verifică actele înainte de aprobare</span>' : ''}</span>
   <span class="row" style="gap:6px">${r.kind === 'stergere' ? `<button class="btn sm" data-act="mr-approve" data-id="${r.id}" data-rm="1" data-own="${reqOwn(r) ? 1 : ''}" data-n="${esc(r.first_name + ' ' + r.last_name)}">Aprobă scoaterea</button>` : r.kind === 'schimbare' ? `<button class="btn sm" data-act="mr-approve" data-id="${r.id}" data-ch="1" data-own="${reqOwn(r) ? 1 : ''}" data-n="${esc(r.first_name + ' ' + r.last_name)}">Aprobă schimbarea</button>` : `<button class="btn sm" data-act="mr-approve" data-id="${r.id}">Aprobă</button>`}<button class="btn quiet sm" data-act="mr-reject" data-id="${r.id}">Respinge</button></span></div>`).join('')}</div></div>` : '';
async function unitsModal(id) {
  const p = (S.cache.people || []).find(x => x.id === id); if (!p) return;
  const ctx = await unitCtx(), cur = activeUnits(p), myAcc = ctx.acc.filter(a => a.person_id === id), yday = dateInput(new Date(Date.now() - 86400000));
  openModal(`<form class="modal pkmodal" id="un-form" role="dialog" aria-modal="true" aria-labelledby="un-h"><div class="row between"><h2 id="un-h">Unități · ${esc(fullName(p))}</h2><button type="button" class="btn quiet sm" data-act="m-close" aria-label="Închide">${ic('x')}</button></div>
   <div class="stack" style="gap:6px"><b>Are acum</b>${cur.length ? cur.map(m => `<label class="sw small"><span><b data-notr>${esc(m.unit_code)}</b> · ${esc(REL[m.relation] || '')}</span><span class="row" style="gap:4px"><span class="muted small">scoate</span><input type="checkbox" class="un-rm" value="${m.id}" data-c="${esc(m.unit_code)}"></span></label>`).join('') : '<span class="muted small">Nicio unitate.</span>'}
    ${myAcc.map(a => `<label class="sw small"><span>Cont Metrici <b>${esc(a.metrici_name)}</b> · ${esc(PKLOC[a.location] || a.location || '')}</span><span class="row" style="gap:4px"><span class="muted small">dezleagă</span><input type="checkbox" class="un-unacc" value="${a.id}" data-c="${esc(a.metrici_name)}"></span></label>`).join('')}</div>
   <div class="stack" style="gap:6px;margin-top:8px"><b>Adaugă</b><div class="form-grid">${unitPickers('un', ctx)}
    <label class="f">Relația cu unitățile noi<select id="un-rel">${Object.entries(REL).filter(([k]) => k !== 'fara_apartament').map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select></label></div></div>
   <p class="muted small" style="margin:0">Ce scoți rămâne în istoric (cu data de azi). Mașinile din contul Metrici dezlegat nu mai apar la această persoană.</p>
   <p class="err" id="un-err"></p>
   <div class="row" style="justify-content:flex-end"><button type="button" class="btn ghost" data-act="m-close">Renunță</button><button class="btn" type="submit">Salvează</button></div></form>`, w => {
    const pk = wireUnitPickers(w, 'un', ctx, id);
    w.querySelector('#un-form').addEventListener('submit', oData(async ev => {
      ev.preventDefault(); const err = document.getElementById('un-err'), rel = document.getElementById('un-rel').value;
      if (pk.pending()) { err.textContent = 'Ai scris un cod care nu e ales din listă. Alege-l din listă sau șterge-l.'; return; }
      const add = pk.codes().filter(c => !cur.some(m => m.unit_code === c)), rm = [...w.querySelectorAll('.un-rm:checked')], un = [...w.querySelectorAll('.un-unacc:checked')], accs = pk.accounts();
      if (!add.length && !rm.length && !un.length && !accs.length) { closeModal(); return; }
      if (rm.length) { const { error } = await sb.from('unit_members').update({ until: yday }).in('id', rm.map(x => x.value)); if (error) { err.textContent = errMsg(error); return; } await audit(id, 'Unități scoase', rm.map(x => x.dataset.c).join(', '), null); }
      if (add.length) { const { error } = await sb.from('unit_members').insert(add.map(c => ({ unit_code: c, person_id: id, relation: rel, since: dateInput(new Date()) }))); if (error) { err.textContent = errMsg(error); return; } await audit(id, 'Unități adăugate', null, `${REL[rel]} ${add.join(', ')}`); }
      if (un.length) { const { error } = await sb.from('parking_accounts').update({ person_id: null }).in('id', un.map(x => x.value)).eq('person_id', id); if (error) { err.textContent = errMsg(error); return; } await audit(id, 'Cont de parcare dezlegat', un.map(x => x.dataset.c).join('; '), null); }
      if (accs.length) { const { error } = await sb.from('parking_accounts').update({ person_id: id }).in('id', accs).is('person_id', null); if (error) { err.textContent = errMsg(error); return; } await audit(id, 'Cont de parcare', null, ctx.acc.filter(a => accs.includes(a.id)).map(pkOpt).join('; ')); }
      closeModal(); S.cache.people = null; toast('Unități salvate.'); render();
    }));
  });
}
async function auditModal(id) {
  const p = (S.cache.people || []).find(x => x.id === id);
  const { data } = await sb.from('audit_log').select('*').eq('person_id', id).order('at', { ascending: false }).limit(100);
  openModal(`<div class="modal pkmodal" role="dialog" aria-modal="true" aria-labelledby="au-h"><div class="row between"><h2 id="au-h">Istoric · ${esc(fullName(p))}</h2><button type="button" class="btn quiet sm" data-act="m-close" aria-label="Închide">${ic('x')}</button></div>
   ${(data || []).length ? `<div class="list">${data.map(a => `<div class="item"><span class="grow stack" style="gap:2px"><span><b>${esc(a.field)}</b>: ${esc(a.old_value || '—')} → <b>${esc(a.new_value || '—')}</b></span><span class="muted small">${fmtDT(a.at)} · ${esc(a.actor_label || '')}</span></span></div>`).join('')}</div>` : '<p class="muted">Nicio modificare încă.</p>'}</div>`);
}
function deactModal(id) {
  const p = (S.cache.people || []).find(x => x.id === id); if (!p) return;
  openModal(`<div class="modal" role="alertdialog" aria-modal="true" aria-labelledby="dc-h"><h2 id="dc-h">Dezactivezi contul?</h2>
   <p><b>${esc(fullName(p))}</b> · ${esc(activeUnits(p).map(m => m.unit_code).join(', '))}<br><span class="muted small">Persoana nu se va mai putea loga în aplicație. Mașinile, linkul de vizitatori și rezervările apartamentului rămân neschimbate. Poți reactiva contul oricând.</span></p>
   <div class="row" style="justify-content:flex-end"><button class="btn ghost" data-act="m-close">Renunță</button><button class="btn danger" data-act="u-deactivate" data-id="${p.id}">Da, dezactivează</button></div></div>`);
}
async function saleModal(st = {}) {
  const units = (await unitsList()).filter(u => u.kind !== 'parcare'), all = await loadPeople(), unit = st.unit || '', d = st.date || dateInput(new Date());
  const people = all.filter(p => p.status !== 'fost' && activeUnits(p).some(m => m.unit_code === unit));
  openModal(`<form class="modal pkmodal" id="sale-form" role="dialog" aria-modal="true" aria-labelledby="sl-h"><div class="row between"><h2 id="sl-h">Schimbare proprietar</h2><button type="button" class="btn quiet sm" data-act="m-close" aria-label="Închide">${ic('x')}</button></div>
   <div class="form-grid"><label class="f">Unitate<input id="sl-unit" list="sl-units" required value="${esc(unit)}" placeholder="ex. A1b.3.12"><datalist id="sl-units">${units.map(u => `<option value="${esc(u.code)}">`).join('')}</datalist></label>
   <label class="f">Data vânzării<input type="date" id="sl-date" value="${d}" required></label></div>
   ${unit ? `<div class="stack" style="gap:6px"><b>Cine pleacă din apartament</b>${people.length ? people.map(p => `<label class="sw" for="sl-p-${p.id}"><span>${esc(fullName(p))} <span class="muted small">· ${esc(REL[activeUnits(p).find(m => m.unit_code === unit)?.relation] || '')}${p.access !== 'locatar' ? ' · ' + ACCESS[p.access][0] : ''}</span></span><input type="checkbox" id="sl-p-${p.id}" class="sl-p" data-id="${p.id}" checked></label>`).join('') : '<p class="muted small">Nicio persoană în această unitate.</p>'}
    <p class="muted small">Debifează pe cine rămâne (de exemplu un chiriaș care continuă cu noul proprietar).</p></div>
   <div class="stack" style="gap:6px"><b>Noul proprietar</b><div class="form-grid"><label class="f">Prenume<input id="sl-first" required></label><label class="f">Nume<input id="sl-last" required></label>
    <label class="f">E-mail<input id="sl-email" type="email" required></label><label class="f">Telefon<input id="sl-phone" type="tel"></label></div></div>
   <div class="note" style="background:var(--gold-soft)">${ic('gate')}<span><b>Ce se întâmplă la confirmare:</b><br>• Persoanele bifate trec pe „Fost locatar”, nu se mai pot loga, dar rămân în istoric.<br>• Mașinile lor sunt șterse din aplicație și scoase din barieră.<br>• Linkul de vizitatori al apartamentului se schimbă; cel vechi nu mai funcționează.<br>• Rezervările de parcare de la data vânzării se anulează.<br>• Noul proprietar apare ca „Fără cont”; își face singur cont, cu emailul scris aici.</span></div>` : '<p class="muted">Scrie unitatea ca să vezi cine e în ea și ce se schimbă.</p>'}
   <p class="err" id="sl-err"></p>
   <div class="row" style="justify-content:flex-end"><button type="button" class="btn ghost" data-act="m-close">Renunță</button><button class="btn" type="submit" ${unit ? '' : 'disabled'}>Confirmă schimbarea</button></div></form>`, w => {
    const u = w.querySelector('#sl-unit'); u.addEventListener('change', () => { if (units.some(x => x.code === u.value.trim())) saleModal({ unit: u.value.trim(), date: w.querySelector('#sl-date').value }); });
    w.querySelector('#sale-form').addEventListener('submit', oData(async ev => {
      ev.preventDefault(); const v = id => document.getElementById(id).value.trim(), err = document.getElementById('sl-err');
      const leave = [...w.querySelectorAll('.sl-p')].filter(x => x.checked).map(x => x.dataset.id);
      const { data, error } = await sb.rpc('owner_change', { p_unit: v('sl-unit'), p_date: v('sl-date'), p_leave: leave, p_first: v('sl-first'), p_last: v('sl-last'), p_email: v('sl-email'), p_phone: v('sl-phone') });
      if (error) { err.textContent = errMsg(error); return; }
      closeModal(); S.cache.people = null; toast(`Gata: ${v('sl-unit')} are proprietar nou. ${leave.length} ${leave.length === 1 ? 'cont trecut' : 'conturi trecute'} pe „Fost locatar”, ${data.vehicles} mașini scoase, ${data.reservations} rezervări anulate.`); render();
    }));
  });
}

/* pază */
async function pageGuard() {
  const now = new Date(), d0 = dayStart(now), d1 = new Date(d0.getTime() + 86400000);
  const zi = n => { const d = new Date(d0); d.setDate(d.getDate() - n); return d; }, old = zi(3).toISOString(); // încheiatele rămân în listă azi + 3 zile în urmă
  const { data, error } = await sb.from('reservations').select('*').eq('status', 'activa').lt('starts_at', d1.toISOString()).or(`ends_at.gt.${old},exited_at.gt.${old},visitor_inside.eq.true`).order('starts_at');
  if (error) throw error;
  const ids = (data || []).map(r => r.id), { data: marks } = ids.length ? await sb.from('guard_marks').select('*').in('reservation_id', ids) : { data: [] };
  const mk = (r, k) => (marks || []).filter(m => m.reservation_id === r.id && m.kind === k).sort((a, b) => b.at.localeCompare(a.at))[0];
  const units = [...new Set((data || []).map(r => r.unit_code).filter(Boolean))], { data: ct } = units.length ? await sb.rpc('contacte', { p_units: units }) : { data: [] };
  const owners = u => (ct || []).filter(c => c.unit_code === u).sort((a, b) => (a.relatie === 'proprietar' ? 0 : 1) - (b.relatie === 'proprietar' ? 0 : 1));
  // o singură persoană de contact: cine a făcut rezervarea (dacă e din unitate), altfel proprietarul
  const host = r => (ct || []).find(c => c.unit_code === r.unit_code && c.person_id === r.created_by) || owners(r.unit_code)[0];
  const hostTxt = r => { const c = host(r); return c ? `${esc(c.nume)}${c.phone ? ' · ' + telLink(c.phone) : ''}` : ''; };
  const st = r => { const i = r.entered_at || mk(r, 'in')?.at, o = r.exited_at || mk(r, 'out')?.at;
    if (o && new Date(o) <= now) return 'iesit'; if (i) return now > new Date(r.ends_at) ? 'depasit' : 'inauntru';
    if (now < new Date(new Date(r.starts_at).getTime() - 3600000)) return 'urmeaza'; if (now <= new Date(r.ends_at)) return 'poate'; return 'absent'; };
  const abia = r => st(r) === 'inauntru' && r.entered_at && !mk(r, 'in') && now - new Date(r.entered_at) < 4 * 60000; // citit acum la intrare: paza ridică bariera
  const GST = { depasit: ['A depășit intervalul', 'bad'], inauntru: ['În parcare', 'ok'], poate: ['Poate intra acum', 'gold'], urmeaza: ['Urmează', 'line'], iesit: ['A ieșit', 'line'], absent: ['Nu a venit', 'line'] };
  const list = data || [];
  const ora = (d, r) => fmtDate(d) === fmtDate(r.starts_at) ? hhmm(d) : `${fmtDate(d).slice(0, 5)} ${hhmm(d)}`; // altă zi decât sosirea: și data
  const card = r => { const s = st(r), gi = mk(r, 'in'), go = mk(r, 'out');
    return `<article class="gcard ${abia(r) ? 'poate' : s}"><div class="gspot">P</div><div class="grow stack" style="gap:6px;min-width:0">
     <div class="row" style="gap:10px">${plateHTML(r.plate)}${abia(r) ? '<span class="chip gold">Are rezervare, poate intra</span>' : `<span class="chip ${GST[s][1]}">${GST[s][0]}</span>`}${s === 'depasit' ? `<span class="chip bad">+${Math.round((now - new Date(r.ends_at)) / 60000)} min</span>` : ''}</div>
     <div class="gline"><b>${timeTxt(r)}</b> · ${esc(r.unit_code)}</div><div class="small">Vizitator: ${esc(r.guest_name || '—')}${r.guest_phone ? ' · ' + telLink(r.guest_phone) : ''}</div>${host(r) ? `<div class="small muted">La: ${hostTxt(r)}</div>` : ''}
     <div class="gmarks"><span><i>barieră</i> Intrare: <b>${r.entered_at ? ora(r.entered_at, r) : r.barrier_read_at ? 'citit ' + hhmm(r.barrier_read_at) + ', neconfirmat' : '—'}</b> · Ieșire: <b>${r.exited_at ? ora(r.exited_at, r) : '—'}</b></span>${gi || go ? `<span class="gnote"><i>pază</i> ${gi ? `intrare <b>${ora(gi.at, r)}</b>` : ''}${gi && go ? ' · ' : ''}${go ? `ieșire <b>${ora(go.at, r)}</b>` : ''} <span class="muted">(observație)</span> <button class="btn ghost sm gfix" data-act="g-fix" data-id="${r.id}">✎ Corectează</button></span>` : ''}</div></div>
     <div class="gacts">${s === 'poate' ? `<button class="btn" data-act="g-mark" data-k="in" data-id="${r.id}">A intrat</button><span class="ghint">apasă doar dacă mașina a intrat și după 2 minute tot apare aici</span>` : ''}${(s === 'inauntru' || s === 'depasit') && !abia(r) ? `<button class="btn ghost" data-act="g-mark" data-k="out" data-id="${r.id}">A ieșit</button><span class="ghint">doar dacă bariera nu a înregistrat ieșirea</span>` : ''}</div></article>`; };
  const grp = k => list.filter(r => k.includes(abia(r) ? 'sosit' : st(r)));
  const sec = (k, title) => { const g = grp(k); return g.length ? `<section class="stack" style="gap:8px"><h2 class="gh gh-${k[0]}">${title} <span class="muted">(${g.length})</span></h2><div class="glist">${g.map(card).join('')}</div></section>` : ''; };
  // încheiate, pe zile (după ieșire; dacă n-a venit, după sfârșitul rezervării), cele mai noi sus
  const gata = r => new Date(st(r) === 'iesit' ? r.exited_at || mk(r, 'out').at : r.ends_at);
  const incheiate = [0, 1, 2, 3].map(n => { const a = zi(n), b = zi(n - 1), g = grp(['iesit', 'absent']).filter(r => gata(r) >= a && gata(r) < b).sort((x, y) => gata(y) - gata(x));
    return g.length ? `<section class="stack" style="gap:8px"><h2 class="gh gh-iesit"><span>${n > 1 ? 'Încheiate pe' : n ? 'Încheiate ieri' : 'Încheiate azi'}</span>${n > 1 ? ` <span data-notr>${fmtDate(a)}</span>` : ''} <span class="muted">(${g.length})</span></h2><div class="glist">${g.map(card).join('')}</div></section>` : ''; }).join('');
  const inside = (data || []).filter(r => ['inauntru', 'depasit'].includes(st(r))).length;
  S.cache.gmarks = marks || []; S.cache.gres = data || [];
  return `<div class="head"><div class="stack" style="gap:4px"><h1>Vizitatori azi</h1><p class="muted">${fmtDate(now)} · ora ${hhmm(now)} · ${inside} din ${SPOTS_N} locuri ocupate. Vizitatorii cu rezervare intră pe banda 1: verifică aici rezervarea și ridică bariera.</p></div><span class="chip ok">${ic('gate')} Barieră legată (Metrici)</span></div>
  ${sec(['sosit'], 'La barieră acum')}${sec(['depasit'], 'Au depășit intervalul')}${sec(['poate'], 'Pot intra acum')}${sec(['inauntru'], 'În parcare')}${sec(['urmeaza'], 'Mai târziu azi')}${incheiate}
  ${!list.length ? '<p class="muted">Nicio rezervare de vizitator azi.</p>' : ''}
  <p class="muted small">Lista se actualizează singură la 30 de secunde. Intrarea se notează singură când camera citește numărul, iar ieșirea la fel. Dacă o mașină a intrat și după 2 minute e tot la „Pot intra acum”, camera nu i-a citit numărul: apasă tu „A intrat”.</p>`;
}
// harta pentru pază: doar de văzut, fără rezervări
async function pageGuardMap() {
  const now = new Date();
  const { data: occ, error } = await sb.rpc('spot_occupancy', { p_from: now.toISOString(), p_to: new Date(now.getTime() + 60000).toISOString() });
  if (error) throw error;
  const { busy, free } = spotsNow(occ || [], now);
  return `<div class="head pk-head"><h1>Harta parcării</h1></div>
  <div class="card pk-map"><div class="mapscroll">${mapSVG({ busy })}</div></div>
  <div class="card pkhero">
    <div class="pkcount"><span class="n">${free}<span class="of">/${SPOTS_N}</span></span><span class="l">${free === 1 ? 'loc liber acum' : 'locuri libere acum'}</span></div>
    <p class="pk-note">Vizitatorul poate parca pe orice loc liber marcat cu verde pe hartă. Locurile nu sunt dedicate. Locul marcat cu roșu e doar pentru curier sau taxi.</p>
    <p class="muted small">Numărul de locuri libere e calculat după rezervări. Pe hartă, mașinile sunt puse orientativ, nu exact pe locul unde au parcat.</p>
  </div>`;
}
function guardModal(kind, id) {
  const r = (S.cache.gres || []).find(x => x.id === id); if (!r) return;
  const n = new Date(), marks = (S.cache.gmarks || []).filter(m => m.reservation_id === id);
  if (kind === 'fix') {
    openModal(`<div class="modal" role="dialog" aria-modal="true" aria-labelledby="gm-h"><h2 id="gm-h">Corectează marcajul pazei</h2>
     <div class="row" style="gap:12px"><span class="gspot" style="font-size:36px">P</span><div class="stack" style="gap:4px">${plateHTML(r.plate)}<span class="small muted">${esc(r.unit_code)} · rezervat ${timeTxt(r)}</span></div></div>
     <div class="list">${marks.map(m => `<div class="item"><span class="grow">${m.kind === 'in' ? 'Intrare' : 'Ieșire'} (pază): <b>${fmtDT(m.at)}</b></span><button class="btn danger sm" data-act="g-del" data-id="${m.id}">Șterge</button></div>`).join('') || '<p class="muted">Niciun marcaj.</p>'}</div>
     <div class="row" style="justify-content:flex-end"><button class="btn quiet" data-act="m-close">Închide</button></div></div>`);
    return;
  }
  const inn = kind === 'in';
  openModal(`<form class="modal" id="gm-form" role="dialog" aria-modal="true" aria-labelledby="gm-h"><h2 id="gm-h">${inn ? 'Confirmă intrarea' : 'Confirmă ieșirea'}</h2>
   <div class="row" style="gap:12px"><span class="gspot" style="font-size:36px">P</span><div class="stack" style="gap:4px">${plateHTML(r.plate)}<span class="small muted">${esc(r.unit_code)} · rezervat ${timeTxt(r)}</span></div></div>
   <p class="muted small">${inn ? 'Confirmă că mașina a intrat, dacă nu i-a fost citit numărul la barieră. Modifică ora dacă mașina a intrat mai devreme.' : 'Marchează ieșirea doar dacă bariera nu a înregistrat-o. Modifică ora dacă mașina a ieșit mai devreme.'} Marcajul se salvează ca observație.</p>
   <div class="form-grid"><label class="f">Data<input type="date" id="gm-date" value="${dateInput(n)}" max="${dateInput(n)}"></label><label class="f">Ora ${inn ? 'intrării' : 'ieșirii'}<input type="time" id="gm-time" value="${hhmm(n)}"></label></div>
   <p class="err" id="gm-err"></p>
   <div class="row" style="justify-content:flex-end"><button type="button" class="btn quiet" data-act="m-close">Renunță</button><button class="btn" type="submit">${inn ? 'Confirmă intrarea' : 'Confirmă ieșirea'}</button></div></form>`, w => w.querySelector('#gm-form').addEventListener('submit', oData(async ev => {
    ev.preventDefault(); const at = new Date(`${document.getElementById('gm-date').value}T${document.getElementById('gm-time').value}`);
    if (at > new Date()) { document.getElementById('gm-err').textContent = 'Ora nu poate fi în viitor.'; return; }
    const { error } = await sb.from('guard_marks').insert({ reservation_id: id, kind, at: at.toISOString(), created_by: S.me.id });
    if (error) { document.getElementById('gm-err').textContent = errMsg(error); return; }
    closeModal(); toast(inn ? 'Intrare marcată.' : 'Ieșire marcată.'); render();
  })));
}

/* admin: raport parcări vizitatori + toate rezervările */
async function monthRes(m) {
  const [a, b] = monthRange(m);
  const { data, error } = await sb.from('reservations').select('*').eq('status', 'activa').gte('starts_at', a.toISOString()).lt('starts_at', b.toISOString()).order('starts_at').limit(5000);
  if (error) throw error; return data || [];
}
function reportRows(list) {
  const by = {};
  list.forEach(r => { const o = by[r.unit_code] ||= { unit: r.unit_code, visits: 0, hours: 0, real: 0, sum: 0, list: [] }; const x = resHours(r); o.visits++; o.hours += (new Date(r.ends_at) - new Date(r.starts_at)) / 3600000; o.real += x.real ? x.h : 0; o.sum += costParcare(x.h); o.list.push(r); });
  return Object.values(by).sort((a, b) => b.sum - a.sum || a.unit.localeCompare(b.unit));
}
async function pageReport() {
  if (!isAcc()) return pageHome();
  const t = await tarif(), m = S.cache.repMonth || monthKeyOf(new Date()), list = await monthRes(m), rows = reportRows(list), [y, mm] = m.split('-').map(Number);
  const tot = rows.reduce((a, r) => ({ v: a.v + r.visits, h: a.h + r.real, s: a.s + r.sum }), { v: 0, h: 0, s: 0 });
  S.cache.repList = list;
  return `<div class="head"><div class="stack" style="gap:4px"><h1>Raport parcări vizitatori</h1><p class="muted">Cât au stat vizitatorii fiecărui apartament în parcare, pentru lista de întreținere. Orele vin de la barieră (Metrici).</p></div><div class="row"><button class="btn" data-act="xlsx-report">${ic('doc')} Descarcă Excel</button></div></div>
  <div class="card stack"><div class="form-grid fg4">
   <label class="f">Luna<input type="month" id="rep-month" value="${m}"></label>
   <label class="f">Tarif (lei / oră, nu se aplică TVA)<input type="number" id="rep-rate" min="0" step="0.5" ${isAdmin() ? '' : 'readonly'} value="${t.lei_pe_ora ?? 5}"></label>
   <label class="f">Ore taxate maxim la 24 h<input type="number" id="rep-cap" min="1" max="24" step="1" ${isAdmin() ? '' : 'readonly'} value="${t.ore_plafon ?? 10}"></label>
   <div class="f"><span>&nbsp;</span>${isAdmin() ? '<button class="btn quiet" data-act="tarif-save">Salvează tariful</button>' : ''}</div></div>
   <p class="muted small">Regula: fiecare oră începută, maximum ${(t.lei_pe_ora ?? 5) * (t.ore_plafon ?? 10)} lei pentru fiecare 24 de ore; după 24 h taxarea reîncepe. Vizitatorul care nu a venit: se plătesc orele rezervate.</p></div>
  <div class="grid g3 stats rpt-stats">
   <div class="card stat"><span class="muted small">Vizite în ${LUNI[mm - 1]} ${y}</span><span class="n">${tot.v}</span></div>
   <div class="card stat"><span class="muted small">Ore în parcare (barieră)</span><span class="n">${fh(tot.h)}</span></div>
   <div class="card stat rpt-tot" style="background:var(--accent-soft)"><span class="small" style="color:var(--accent);font-weight:700">Total de trecut pe întreținere</span><span class="n" style="font-size:38px;font-weight:800;color:var(--accent)">${lei(tot.s)}</span></div></div>
  <div class="card stack"><div class="tablewrap"><table class="rep rpt"><thead><tr><th>Apartament</th><th class="num">Vizite</th><th class="num">Ore rezervate</th><th class="num">Ore în parcare</th><th class="num"><span>Sumă</span><span class="m-lei" data-notr> (lei)</span></th><th></th></tr></thead><tbody>
   ${rows.map(r => `<tr><td><b>${esc(r.unit)}</b></td><td class="num">${r.visits}</td><td class="num">${fh(r.hours)}</td><td class="num">${fh(r.real)}</td><td class="num"><b data-notr>${lei(r.sum).replace(' lei', '')}<span class="d-lei"> lei</span></b></td><td><button class="btn quiet sm" data-act="rep-open" data-a="${esc(r.unit)}" aria-expanded="${S.cache.repOpen === r.unit}"><span>${S.cache.repOpen === r.unit ? 'Ascunde' : 'Detalii'}</span></button></td></tr>
    ${S.cache.repOpen === r.unit ? `<tr class="det"><td colspan="6"><div class="list">${r.list.map(x => `<div class="item"><b style="font-family:var(--display);font-size:16px;width:44px">P</b><span class="grow stack" style="gap:2px"><span>rezervat ${timeTxt(x)}${x.entered_at ? ` · în parcare ${hhmm(x.entered_at)}–${x.exited_at ? hhmm(x.exited_at) : 'acum'}` : resHours(x).noShow ? ' · nu a venit' : ''} · ${lei(resCost(x))}${overMin(x) ? ` <span class="chip warn">depășit cu ${overMin(x)} min</span>` : ''}</span><span class="muted small">${esc(x.guest_name || 'Vizitator')} · ${SRC[x.source] || x.source}${x.corectat_la ? ' · <span>corectată de administrație</span>' : ''}</span></span>${plateHTML(x.plate)}${isAdmin() ? `<span class="row" style="gap:6px;flex-wrap:nowrap">${resBtns(x)}</span>` : ''}</div>`).join('')}</div></td></tr>` : ''}`).join('') || '<tr><td colspan="6" class="muted">Nicio vizită în luna aleasă.</td></tr>'}
  </tbody></table></div>
  <div class="note">${ic('gate')}<span>Orele în parcare sunt intrarea și ieșirea reală citite de barieră. Unde mașina nu a intrat încă se arată orele rezervate, ca estimare.${isAdmin() ? ' <span>Din „Detalii” poți modifica sau șterge orice rezervare; Excelul ia datele corectate.</span>' : ''}</span></div></div>`;
}
const resBtns = r => `<button class="btn quiet sm" data-act="res-edit" data-id="${r.id}" aria-label="Modifică rezervarea ${esc(r.plate)}">${ic('edit')}<span class="d-only">Modifică</span></button><button class="btn quiet sm" data-act="res-del" data-id="${r.id}" data-p="${esc(r.plate)}"${r.entered_at && !r.exited_at ? ' data-in="1"' : ''} aria-label="Șterge rezervarea ${esc(r.plate)}">${ic('trash')}<span class="d-only">Șterge</span></button>`;
// administrația corectează o rezervare (raport / rezervări); orele puse aici nu mai sunt suprascrise de barieră
async function resEditModal(id) {
  const [{ data: r, error }, us] = await Promise.all([sb.from('reservations').select('*').eq('id', id).maybeSingle(), unitsList(), tarif()]);
  if (error || !r) return toast(error ? errMsg(error) : 'Rezervarea nu mai există.');
  const loc = d => d ? `${dateInput(new Date(d))}T${pad(new Date(d).getHours())}:${pad(new Date(d).getMinutes())}` : '';
  const dt = (i, l, v, req) => `<label class="f">${l}<input type="datetime-local" id="${i}" value="${loc(v)}"${req ? ' required' : ''}></label>`;
  openModal(`<form class="modal pkmodal" id="re-form" role="dialog" aria-modal="true" aria-labelledby="re-h"><div class="row between"><h2 id="re-h">Modifică rezervarea</h2><button type="button" class="btn quiet sm" data-act="m-close" aria-label="Închide">${ic('x')}</button></div>
   <div class="form-grid">
    <label class="f">Apartament<input id="re-unit" list="re-units" required value="${esc(r.unit_code)}"><datalist id="re-units">${(Array.isArray(us) ? us : S.cache.unitsAll || []).filter(u => !['parcare', 'boxa', 'bicicleta'].includes(u.kind)).map(u => `<option value="${esc(u.code)}">`).join('')}</datalist></label>
    <label class="f">Număr de înmatriculare<input id="re-plate" required value="${esc(r.plate)}" autocapitalize="characters" autocomplete="off"></label>
    <label class="f">Vizitator<input id="re-guest" value="${esc(r.guest_name || '')}" autocomplete="off"></label></div>
   <b>Rezervat</b><div class="form-grid">${dt('re-s', 'De la', r.starts_at, 1)}${dt('re-e', 'Până la', r.ends_at, 1)}</div>
   <b>În parcare</b><div class="form-grid">${dt('re-in', 'Intrare', r.entered_at)}${dt('re-out', 'Ieșire', r.exited_at)}</div>
   <p class="muted small">Se plătește timpul din parcare. Lasă ambele ore goale dacă vizitatorul nu a venit: atunci se plătesc orele rezervate.</p>
   <p>Cost: <b id="re-cost" data-notr></b></p><p class="err" id="re-err"></p>
   <div class="row" style="justify-content:flex-end"><button type="button" class="btn ghost" data-act="m-close">Renunță</button><button class="btn" type="submit">Salvează</button></div></form>`, w => {
    const v = i => w.querySelector('#' + i).value, iso = i => v(i) ? new Date(v(i)).toISOString() : null;
    // ora neschimbată se trimite exact cum era (cu secunde)
    const val = (i, old) => v(i) === loc(old) ? old : iso(i);
    const cost = () => { const n = { ...r, starts_at: val('re-s', r.starts_at), ends_at: val('re-e', r.ends_at), entered_at: val('re-in', r.entered_at), exited_at: val('re-out', r.exited_at) };
      w.querySelector('#re-cost').textContent = n.starts_at && n.ends_at && n.ends_at > n.starts_at && !(n.exited_at && (!n.entered_at || new Date(n.exited_at) < new Date(n.entered_at))) ? lei(resCost(n)) : '–'; };
    cost(); w.querySelector('#re-form').addEventListener('input', cost);
    w.querySelector('#re-form').addEventListener('submit', oData(async e => {
      e.preventDefault();
      const { error } = await sb.rpc('corecteaza_rezervare', { p_id: id, p_unit: v('re-unit'), p_plate: v('re-plate'), p_guest: v('re-guest'), p_start: val('re-s', r.starts_at), p_end: val('re-e', r.ends_at), p_in: val('re-in', r.entered_at), p_out: val('re-out', r.exited_at) });
      if (error) { w.querySelector('#re-err').textContent = errMsg(error); return; }
      closeModal(); toast('Rezervarea a fost modificată.'); render();
    }));
  });
}
async function pageReservations() {
  if (!isAcc()) return pageHome();
  const m = S.cache.rzMonth || monthKeyOf(new Date()), q = norm(S.cache.rq || ''), src = S.cache.rzSrc || 'toate', stf = S.cache.rzSt || 'toate', now = new Date();
  const state = r => new Date(r.starts_at) > now ? 'viitoare' : (r.entered_at && !r.exited_at) || (new Date(r.ends_at) > now) ? 'acum' : 'incheiata';
  const RST = { viitoare: ['Urmează', 'line'], acum: ['În desfășurare', 'ok'], incheiata: ['Încheiată', 'line'] };
  const list = (await monthRes(m)).filter(r => (src === 'toate' || r.source === src) && (stf === 'toate' || (stf === 'depasite' ? overMin(r) > 0 : state(r) === stf)) && (!q || norm([r.unit_code, r.plate, r.guest_name, r.spot_code].join(' ')).includes(q))).reverse();
  const opt = (v, cur, l) => `<option value="${v}" ${cur === v ? 'selected' : ''}>${l}</option>`;
  return `<div class="head"><div class="stack" style="gap:4px"><h1>Rezervări parcare</h1><p class="muted">Toate rezervările făcute de locatari și de vizitatori prin linkuri, cu intrarea și ieșirea citite de barieră.</p></div></div>
  <div class="card stack">
   <label class="gsearch" style="max-width:none" for="rz-q">${ic('search')}<input id="rz-q" type="search" value="${esc(S.cache.rq || '')}" placeholder="Caută după apartament, număr de mașină sau vizitator" autocomplete="off"></label>
   <div class="form-grid rz-f">
    <label class="f">Luna<input type="month" id="rz-month" value="${m}"></label>
    <label class="f">Cine a rezervat<select id="rz-src">${opt('toate', src, 'Toate')}${opt('app', src, 'Locatarul (din aplicație)')}${opt('link', src, 'Vizitatorul (prin link)')}${opt('admin', src, 'Administrația')}</select></label>
    <label class="f">Stare<select id="rz-st">${opt('toate', stf, 'Toate')}${opt('viitoare', stf, 'Urmează')}${opt('acum', stf, 'În desfășurare')}${opt('incheiata', stf, 'Încheiate')}${opt('depasite', stf, 'Au depășit intervalul')}</select></label></div>
   <p class="muted small">${list.length} rezervări · ${lei(list.reduce((a, r) => a + resCost(r), 0))}</p>
   <div class="tablewrap"><table class="rep rez"><thead><tr><th>Rezervat</th><th>Apartament</th><th>Vizitator</th><th>Număr</th><th>Rezervat de</th><th>Intrare–ieșire (barieră)</th><th class="num">Cost</th><th></th>${isAdmin() ? '<th class="stick"></th>' : ''}</tr></thead><tbody>
    ${list.map(r => { const s = state(r); return `<tr><td style="white-space:nowrap">${timeTxt(r)}</td><td>${esc(r.unit_code)}</td><td>${esc(r.guest_name || '—')}${r.guest_phone ? `<div class="muted small">${esc(r.guest_phone)}</div>` : ''}</td><td>${plateHTML(r.plate)}</td><td>${SRC[r.source] || r.source}</td>
     <td style="white-space:nowrap">${r.entered_at ? `${hhmm(r.entered_at)}–${r.exited_at ? (dateInput(new Date(r.exited_at)) !== dateInput(new Date(r.entered_at)) ? fmtDT(r.exited_at) : hhmm(r.exited_at)) : 'acum'}${overMin(r) ? ` <span class="chip warn">+${overMin(r)} min</span>` : ''}` : resHours(r).noShow ? '<span class="muted">nu a venit</span>' : `<span class="chip ${RST[s][1]}">${RST[s][0]}</span>`}</td><td class="num">${lei(resCost(r))}</td><td>${isAdmin() ? `${s !== 'incheiata' || (r.entered_at && !r.exited_at) ? `<button class="btn quiet sm" data-act="res-cancel" data-id="${r.id}" data-p="${esc(r.plate)}"${r.entered_at && !r.exited_at ? ' data-in="1"' : ''}>Anulează</button>` : ''}</td><td class="stick">${resBtns(r)}` : ''}</td></tr>`; }).join('') || '<tr><td colspan="9" class="muted">Nicio rezervare pentru filtrele alese.</td></tr>'}
   </tbody></table></div></div>`;
}
async function downloadReportXLSX() {
  const list = S.cache.repList || [], m = S.cache.repMonth || monthKeyOf(new Date());
  if (!list.length) return toast('Nu există rezervări în luna aleasă.');
  if (!window.XLSX) { await new Promise((ok, ko) => { const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js'; s.onload = ok; s.onerror = ko; document.head.appendChild(s); }).catch(() => null); }
  if (!window.XLSX) return toast('Nu s-a putut încărca generatorul de Excel. Încearcă din nou.');
  const t = TARIF || {}, X = window.XLSX, d = v => v ? new Date(v) : '';
  const det = [['Unitate', 'Nr. înmatriculare', 'Vizitator', 'Telefon', 'Sursă', 'Început rezervare', 'Sfârșit rezervare', 'Ore rezervate', 'Intrare (barieră)', 'Ieșire (barieră)', 'Ore în parcare', 'Depășire (min)', 'Total (lei)']];
  list.forEach(r => { const x = resHours(r); det.push([r.unit_code, r.plate, r.guest_name || '', r.guest_phone || '', SRC[r.source] || r.source, d(r.starts_at), d(r.ends_at), Math.round((new Date(r.ends_at) - new Date(r.starts_at)) / 36e3) / 100, d(r.entered_at), d(r.exited_at), x.real ? Math.round(x.h * 100) / 100 : '', overMin(r) || '', resCost(r)]); });
  const wsD = X.utils.aoa_to_sheet(det, { cellDates: true }); wsD['!cols'] = [12, 6, 14, 22, 14, 18, 17, 17, 10, 17, 17, 10, 10, 10].map(w => ({ wch: w }));
  const rows = reportRows(list), cen = [[`Parcare vizitatori – ${LUNI[Number(m.slice(5)) - 1]} ${m.slice(0, 4)}`], ['Unitate', 'Nr. vizite', 'Ore în parcare', `Total (lei, ${t.lei_pe_ora ?? 5} lei/oră, nu se aplică TVA)`], ...rows.map(r => [r.unit, r.visits, Math.round(r.real * 100) / 100, Math.round(r.sum * 100) / 100]), ['TOTAL', rows.reduce((a, r) => a + r.visits, 0), Math.round(rows.reduce((a, r) => a + r.real, 0) * 100) / 100, Math.round(rows.reduce((a, r) => a + r.sum, 0) * 100) / 100], [], [`Regula: ${t.lei_pe_ora ?? 5} lei pentru fiecare oră începută, maximum ${(t.lei_pe_ora ?? 5) * (t.ore_plafon ?? 10)} lei la fiecare 24 de ore. Orele sunt intrarea și ieșirea reală de la barieră.`]];
  const wsC = X.utils.aoa_to_sheet(cen); wsC['!cols'] = [{ wch: 24 }, { wch: 12 }, { wch: 16 }, { wch: 34 }];
  const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, wsC, 'Centralizator'); X.utils.book_append_sheet(wb, wsD, 'Detaliu');
  X.writeFile(wb, `${m.slice(5, 7)}.${m.slice(0, 4)}_Avalon_Parcare_vizitatori.xlsx`); toast('Excel salvat.');
}

/* evenimente pentru paginile noi */
function bindPages() {
  pushCard().catch(() => {});
  const on = (id, ev, fn) => { const el = document.getElementById(id); if (el) el.addEventListener(ev, fn); };
  bindSearch('aq', 'ann-q'); bindSearch('dq', 'doc-q'); bindSearch('rq', 'rz-q');
  on('doc-form', 'submit', oData(onDoc));
  on('mem-unit', 'change', e => { S.cache.memUnit = e.target.value; render(); });
  on('mem-form', 'submit', oData(async e => { e.preventDefault(); const v = id => document.getElementById(id).value.trim();
    const { error } = await sb.rpc('request_member', { p_unit: e.target.dataset.u, p_first: v('um-first'), p_last: v('um-last'), p_email: v('um-email'), p_relation: v('um-role') });
    if (error) { document.getElementById('um-err').textContent = errMsg(error); return; } toast('Cererea a fost trimisă administrației.'); render(); }));
  document.querySelectorAll('.an-f').forEach(el => el.addEventListener('input', () => { readAnnDraft(); if (el.classList.contains('an-en-f')) annDraft().enManual = true; else if (el.id === 'an-title' || el.id === 'an-body') annTrSoon(); }));

  [['u-block', 'ublock'], ['u-acc', 'uacc'], ['u-rel', 'urel'], ['u-stat', 'ustat'], ['rz-src', 'rzSrc'], ['rz-st', 'rzSt'], ['rz-month', 'rzMonth'], ['rep-month', 'repMonth']].forEach(([id, k]) => on(id, 'change', e => { S.cache[k] = e.target.value; render(); }));
  document.querySelectorAll('.accsel[data-pid]').forEach(el => el.addEventListener('change', async e => {
    const p = S.cache.people.find(x => x.id === el.dataset.pid), v = e.target.value;
    if (p.id === S.me.id && v !== 'admin' && v !== 'administrator' && !confirm('Îți scoți singur accesul de administrație. Continui?')) { e.target.value = p.access; return; }
    const { error } = await sb.from('people').update({ access: v }).eq('id', p.id); if (error) { e.target.value = p.access; return toast(errMsg(error)); }
    await audit(p.id, 'Acces în aplicație', ACCESS[p.access][0], ACCESS[v][0]); p.access = v; e.target.className = `accsel acc-${v}`; toast('Acces actualizat.');
    if (p.id === S.me.id) { S.me.access = v; render(); }
  }));
  document.querySelectorAll('.rolesel[data-mid]').forEach(el => el.addEventListener('change', async e => {
    const p = S.cache.people.find(x => x.id === el.dataset.pid), m = p.unit_members.find(x => x.id === el.dataset.mid), v = e.target.value;
    const { error } = await sb.from('unit_members').update({ relation: v }).eq('id', m.id); if (error) { e.target.value = m.relation; return toast(errMsg(error)); }
    await audit(p.id, 'Relația cu ' + m.unit_code, REL[m.relation], REL[v]); m.relation = v; toast('Relația a fost schimbată.');
  }));
}
async function pagesClick(a, b) {
  const pid = b.dataset.id, P = () => (S.cache.people || []).find(x => x.id === pid);
  switch (a) {
    case 'm-close': closeModal(); return true;
    case 'veh-new': vehModal(); return true;
    case 'veh-edit': vehModal(b.dataset.id); return true;
    case 'new-ticket': S.cache.newTicket = true; if (S.route !== 'tichete') location.hash = '#tichete'; else render(); return true;
    case 'cancel-ticket': S.cache.newTicket = false; render(); return true;
    case 'tfilter': S.cache.tf2 = b.dataset.k; render(); return true;
    case 'tk-unread': { const { error } = await sb.from('ticket_reads').upsert({ ticket_id: b.dataset.id, person_id: S.me.id, unread: true }, { onConflict: 'ticket_id,person_id' }); if (error) { toast(errMsg(error)); return true; } toast('Tichetul apare ca necitit.'); location.hash = '#tichete'; return true; }
    case 'dcat': S.cache.dcat = b.dataset.c; render(); return true;
    case 'new-doc': S.cache.newDoc = true; render(); return true;
    case 'cancel-doc': S.cache.newDoc = false; render(); return true;
    case 'doc-del': if (!confirm('Ștergi documentul? Se șterge și fișierul.')) return true; { const { error } = await sb.from('documents').delete().eq('id', pid); if (error) toast(errMsg(error)); else { if (b.dataset.p) await sb.storage.from('documente').remove([b.dataset.p]); render(); } } return true;
    case 'doc-open': { const w = window.open('', '_blank'); const { data, error } = await sb.storage.from('documente').createSignedUrl(b.dataset.p, 600); if (error || !data?.signedUrl) { if (w) w.close(); toast('Nu am putut deschide documentul.'); } else if (w) w.location = data.signedUrl; else location.href = data.signedUrl; } return true;
    case 'copy-t': try { await navigator.clipboard.writeText(b.dataset.t); toast('Copiat.'); } catch { prompt('Copiază:', b.dataset.t); } return true;
    case 'c-edit': contactModal(pid); return true;
    case 'ann-del': if (!confirm('Ștergi anunțul? Dispare pentru toți locatarii.')) return true; { const { error } = await sb.from('announcements').delete().eq('id', pid); if (error) toast(errMsg(error)); else render(); } return true;
    case 'ann-tr': readAnnDraft(); annTranslate(true); return true;
    case 'emoji-toggle': S.cache.emojiOpen = !S.cache.emojiOpen; document.getElementById('emojis')?.toggleAttribute('hidden', !S.cache.emojiOpen); b.setAttribute('aria-expanded', !!S.cache.emojiOpen); return true;
    case 'emoji': { const t = document.getElementById('an-body'); if (t) insertAt(t, b.dataset.e); } return true;
    case 'fmt': { const t = document.getElementById('an-body'); if (!t) return true; const f = b.dataset.f; if (f === 'b') insertAt(t, '**', '**', 'text'); else if (f === 'i') insertAt(t, '*', '*', 'text'); else insertAt(t, '\n- ', '', 'element'); } return true;
    case 'em-open': emailModal(); return true;
    case 'em-confirm': { b.disabled = true; const error = await sendEmailLink(b.dataset.e); if (error) { b.disabled = false; toast(errMsg(error)); return true; } toast('Ți-am trimis linkul de confirmare la ' + b.dataset.e + '.'); render(); } return true;
    case 'pw': S.mustSetPassword = true; render(); return true;
    case 'u-add': addUserModal(); return true;
    case 'sale-open': saleModal(); return true;
    case 'au-open': auditModal(pid); return true;
    case 'u-units': unitsModal(pid); return true;
    case 'u-deact': deactModal(pid); return true;
    case 'u-deactivate': case 'u-activate': case 'u-approve': case 'u-reject': {
      const p = P(), to = a === 'u-deactivate' || a === 'u-reject' ? (a === 'u-reject' ? 'fost' : 'dezactivat') : a === 'u-approve' ? 'neinvitat' : (p.auth_user_id ? 'inregistrat' : 'neinvitat');
      if (a === 'u-activate') { const un = activeUnits(p).map(m => m.unit_code).join(', ');
        if (!await askConfirm({ title: 'Reactivezi contul?', html: `<p data-notr><b>${esc(fullName(p))}</b>${un ? ' · ' + esc(un) : ''}</p><p>${p.auth_user_id ? 'Persoana se va putea loga din nou în aplicație, cu parola pe care o avea.' : 'Persoana își va putea face cont în aplicație.'}</p>${un ? '' : '<p>Acum nu are nicio unitate. După reactivare, adaugă-i una din butonul „Unități”.</p>'}`, ok: 'Da, reactivează' })) return true; }
      const { error } = await sb.from('people').update({ status: to, ...(a === 'u-activate' ? { until_date: null } : {}) }).eq('id', p.id); if (error) { toast(errMsg(error)); return true; }
      await audit(p.id, 'Status', USTAT[p.status]?.[0], USTAT[to][0]); p.status = to; closeModal();
      toast({ 'u-deactivate': 'Cont dezactivat.', 'u-activate': 'Cont reactivat.', 'u-approve': 'Cerere aprobată. Persoana își poate face cont.', 'u-reject': 'Cerere respinsă.' }[a]); render(); } return true;
    case 'mu-add': muModal(b.dataset.u); return true;
    case 'mu-edit': muModal(null, pid); return true;
    case 'mu-cancel': if (!confirm('Anulezi cererea? Administrația nu o mai vede.')) return true; { const { error } = await sb.rpc('anuleaza_cerere', { p_id: pid }); if (error) toast(errMsg(error)); else { toast('Cererea a fost anulată.'); render(); } } return true;
    case 'mr-approve': { if (b.dataset.own && !await askConfirm({ title: 'Aprobi pentru un coproprietar?', html: `<p data-notr><b>${esc(b.dataset.n)}</b></p><p>Persoana nu va mai apărea ca proprietar pe unitate. Aprobă doar dacă ai verificat actele.</p>`, ok: 'Aprobă', danger: true })) return true;
      b.disabled = true; const { data: np, error } = await sb.rpc('aproba_cerere', { p_id: pid }); if (error) { b.disabled = false; toast(errMsg(error)); return true; }
      S.cache.people = null; let msg = b.dataset.rm ? 'Scoatere aprobată. Persoana nu mai apare pe unitate.' : b.dataset.ch ? 'Rolul a fost schimbat.' : b.dataset.dt ? 'Modificarea a fost aprobată.' : 'Cerere aprobată. Persoana apare acum la Utilizatori.';
      toast(msg); render(); } return true;
    case 'mr-reject': { const note = prompt('Motivul respingerii (îl vede locatarul, opțional):', ''); if (note === null) return true; const { error } = await sb.rpc('respinge_cerere', { p_id: pid, p_note: note }); if (error) toast(errMsg(error)); else { toast('Cerere respinsă.'); render(); } } return true;
    case 'tk-forward': forwardModal(b.dataset.id); return true;
    case 'tk-unassign': { const { error } = await sb.rpc('retrage_tichet', { p_id: b.dataset.id, p_person: b.dataset.p }); if (error) toast(errMsg(error)); else { toast('Retras.'); render(); } } return true;
    case 'rel-ask': {
      const opts = ['chirias', 'membru_familie'].filter(r => r !== b.dataset.r), own = b.dataset.r === 'proprietar'; let to = opts[0];
      const wait = askConfirm({ title: 'Schimbi rolul?', html: `<p data-notr><b>${esc(b.dataset.n)}</b> · ${esc(b.dataset.u)}</p><p><span>${esc(REL[b.dataset.r])}</span> → ${opts.length > 1 ? `<select id="rel-to" aria-label="Rolul nou" style="width:auto;display:inline-block">${opts.map(r => `<option value="${r}">${esc(REL[r])}</option>`).join('')}</select>` : `<b>${esc(REL[to])}</b>`}</p>${own ? '<p class="muted small">Schimbarea e doar pentru această unitate. Locurile de parcare și boxele rămân cum sunt.</p>' : ''}<p class="muted small">Cererea ajunge la administrație. Rolul se schimbă doar după aprobare.</p>`, ok: 'Trimite cererea' });
      document.getElementById('rel-to')?.addEventListener('change', e => { to = e.target.value; });
      if (!await wait) return true;
      const { error } = await sb.rpc('cere_schimbare', { p_unit: b.dataset.u, p_person: pid, p_relation: to }); if (error) toast(errMsg(error)); else { toast('Cererea a fost trimisă la administrație.'); render(); } } return true;
    case 'mem-remove': {
      const own = b.dataset.r === 'proprietar';
      if (!await askConfirm({ title: own ? 'Scoți coproprietarul?' : 'Scoți persoana?', html: `<p data-notr><b>${esc(b.dataset.n)}</b> · ${esc(b.dataset.u)}</p><p class="muted small">Cererea ajunge la administrație. Persoana rămâne pe unitate până la aprobare.</p>${own ? '<p class="muted small">Scoaterea e doar din aplicație și doar de pe această unitate. Nu schimbă actele de proprietate.</p>' : ''}`, ok: 'Trimite cererea', danger: true })) return true;
      const { error } = await sb.rpc('cere_stergere', { p_unit: b.dataset.u, p_person: pid }); if (error) toast(errMsg(error)); else { toast('Cererea de scoatere a fost trimisă la administrație.'); render(); } } return true;
    case 'g-mark': guardModal(b.dataset.k, pid); return true;
    case 'g-fix': guardModal('fix', pid); return true;
    case 'g-del': if (!confirm('Ștergi marcajul pazei?')) return true; { const { error } = await sb.from('guard_marks').delete().eq('id', pid); if (error) toast(errMsg(error)); else { closeModal(); render(); } } return true;
    case 'rep-open': S.cache.repOpen = S.cache.repOpen === b.dataset.a ? null : b.dataset.a; render(); return true;
    case 'xlsx-report': downloadReportXLSX(); return true;
    case 'tarif-save': { const v = { ...(TARIF || {}), lei_pe_ora: +document.getElementById('rep-rate').value || 0, ore_plafon: Math.min(24, Math.max(1, +document.getElementById('rep-cap').value || 10)), tva_inclus: false };
      const { error } = await sb.from('settings').update({ value: v, updated_at: new Date().toISOString() }).eq('key', 'tarif'); if (error) { toast(errMsg(error)); return true; } TARIF = v; toast('Tariful a fost salvat.'); render(); } return true;
  }
  return false;
}
async function guardRefresh() {
  if (!S.me || !['paza', 'harta'].includes(S.route) || document.getElementById('m-wrap') || document.activeElement?.id === 'g-q') return;
  const x = document.querySelector('.mapscroll')?.scrollLeft; await render();
  const m = document.querySelector('.mapscroll'); if (x && m) m.scrollLeft = x; // harta glisată pe telefon rămâne unde era
}
setInterval(guardRefresh, 30000);


/* ---------- randare ---------- */
let renderSeq = 0, lastPage = '';
// căutare: se schimbă doar rezultatele; câmpul în care scrii rămâne pe loc (nu pierde cursorul și nu se închide tastatura telefonului)
function bindSearch(key, id) {
  const el = document.getElementById(id); if (!el) return;
  el.oninput = () => { S.cache[key] = el.value; clearTimeout(S.cache['_t' + key]); S.cache['_t' + key] = setTimeout(() => render(id), 300); };
}
// înlocuiește tot ce e în pagină, în afară de câmpul de căutare; false = structura s-a schimbat, pagina se desenează din nou
function swapAround(id, html) {
  const box = root.querySelector('.content'), tpl = document.createElement('div'); tpl.innerHTML = html;
  const path = (el, top) => { const r = []; for (; el && el !== top; el = el.parentElement) r.push(el); return el ? r : null; };
  const a = box && path(box.querySelector('#' + id), box), b = path(tpl.querySelector('#' + id), tpl);
  if (!a?.length || !b?.length || a.length !== b.length || a.some((x, i) => x.tagName !== b[i].tagName)) return false;
  a.forEach((x, i) => {
    const y = b[i], before = [], after = []; let seen = false;
    for (const n of [...y.parentNode.childNodes]) { if (n === y) seen = true; else (seen ? after : before).push(n); }
    for (const n of [...x.parentNode.childNodes]) if (n !== x) n.remove();
    x.before(...before); x.after(...after);
  });
  return true;
}
async function render(searchId) {
  const seq = ++renderSeq;
  if (S.route.startsWith('v-')) { S.param = S.route.slice(2); await tarif().catch(() => {}); const h = await pagePublic(S.param); if (seq !== renderSeq) return; root.innerHTML = h; bind(); return; }
  if (!S.session && S.route === 'instalare') { root.innerHTML = `<div class="login inst-public"><div class="card login-card"><div class="login-lang">${langBtn()}</div><div class="login-side">${brand(52)}</div><div class="login-main"><h2>Instalează aplicația</h2>${pageInstall()}<a class="linkbtn" href="#">← Înapoi la intrare</a></div></div></div>`; bind(); return; }
  if (!S.session) { root.innerHTML = loginView(); bind(); return; }
  if (needsPassword()) { root.innerHTML = setPasswordView(); bind(); return; }
  if (!S.me) {
    root.innerHTML = `<div class="login"><div class="card stack">${brand(52)}<h2>Contul nu e încă activ</h2><p class="muted">Contul tău de login există, dar nu e legat de lista asociației. Scrie-ne la aplicatie.avalonestate@gmail.com.</p><button class="btn quiet" data-act="logout">Ieșire</button></div></div>`;
    bind(); return;
  }
  if (!String(S.me.phone || '').replace(/\D/g, '').length) { root.innerHTML = phoneView(); bind(); return; }
  if (S.route === 'tichet') { location.replace(`#tichete/${S.param || ''}`); return; }
  if (S.route === 'tichet-nou') { S.cache.newTicket = true; location.replace('#tichete'); return; }
  const pages = { instalare: pageInstall, unitati: pageMyUnits, acasa: pageHome, parcare: pageParking, istoric: pageHistory, vehicule: pageVehicles, paza: pageGuard, harta: pageGuardMap, tichete: pageTickets, anunturi: pageAnn, documente: pageDocs, contacte: pageContacts, intretinere: pageDues, profil: pageProfile, utilizatori: pageUsers, raport: pageReport, rezervari: pageReservations };
  let fn = pages[S.route] || pageHome;
  if (S.route === 'paza' && !isGuard()) fn = pageHome;
  if (isAdmin() && ['unitati', 'vehicule', 'istoric', 'paza', 'parcare', 'contacte'].includes(S.route)) { location.replace('#tichete'); return; }
  if (S.route === 'harta' && !isGuardOnly()) { location.replace('#' + menu()[0][0]); return; }
  if (S.route === 'istoric') { location.replace('#parcare'); return; } // rezervările mele sunt acum pe pagina Parcare vizitatori
  if (isTenantOnly() && ['unitati', 'documente'].includes(S.route)) { location.replace('#parcare'); return; }
  if (!isStaff() && (S.route === 'acasa' || !pages[S.route])) { location.replace('#' + menu()[0][0]); return; }
  if (isStaff()) { const ok = menu().map(x => x[0]); if (!ok.includes(S.route)) { location.replace('#' + ok[0]); return; } }
  // „Se încarcă…” apare doar când schimbi pagina; în aceeași pagină, conținutul rămâne până vine cel nou
  const page = S.route + '/' + (S.param || ''), same = page === lastPage && root.querySelector('.content'); lastPage = page;
  if (!root.querySelector('.app')) root.innerHTML = shell(loading());
  else if (!same) root.querySelector('.content').innerHTML = loading();
  let inner;
  try { inner = await fn(); } catch (e) { inner = `<div class="card stack"><h3>A apărut o eroare</h3><p class="err">${esc(errMsg(e))}</p><button class="btn quiet" data-act="reload">Reîncearcă</button></div>`; }
  if (seq !== renderSeq) return;
  if (typeof searchId === 'string' && same && swapAround(searchId, inner)) { bind(); return; }
  root.innerHTML = shell(inner, ['utilizatori', 'rezervari', 'raport'].includes(S.route));
  bind(); pushAsk().catch(() => {});
}

// tabele / hartă mai late decât ecranul: indiciu „glisează” + umbră la margine (dispare când ajungi la capăt)
function scrollHints() {
  document.querySelectorAll('.tablewrap, .mapscroll').forEach(el => {
    const upd = () => {
      const can = el.scrollWidth > el.clientWidth + 4;
      el.classList.toggle('can-scroll', can);
      el.classList.toggle('at-end', el.scrollLeft + el.clientWidth >= el.scrollWidth - 4);
      let h = el.previousElementSibling; if (h?.classList.contains('swipe-line')) h = h.previousElementSibling; if (!h?.classList.contains('swipe-hint')) h = null;
      if (can && !h) { h = document.createElement('div'); h.className = 'swipe-hint'; h.innerHTML = '<span aria-hidden="true">⇆</span> Glisează stânga–dreapta ca să vezi tot'; el.before(h); }
      if (h) h.hidden = !can;
      // linia de derulare (iPhone nu arată bara proprie)
      if (el.classList.contains('tablewrap')) {
        let l = h?.nextElementSibling?.classList.contains('swipe-line') ? h.nextElementSibling : null;
        if (can && h && !l) { l = document.createElement('div'); l.className = 'swipe-line'; l.setAttribute('aria-hidden', 'true'); l.innerHTML = '<i></i>'; h.after(l); }
        if (l) { l.hidden = !can; l.firstChild.style.width = `${el.clientWidth / el.scrollWidth * 100}%`; l.firstChild.style.marginLeft = `${Math.max(0, el.scrollLeft) / el.scrollWidth * 100}%`; }
      }
    };
    if (!el.dataset.sh) { el.dataset.sh = '1'; el.addEventListener('scroll', upd, { passive: true }); }
    upd();
  });
}
addEventListener('resize', () => scrollHints());
function bind() {
  const on = (id, ev, fn) => { const el = document.getElementById(id); if (el) el.addEventListener(ev, fn); };
  requestAnimationFrame(scrollHints);
  on('login-form', 'submit', oData(onLoginSubmit));
  on('pw-form', 'submit', oData(onSetPassword));
  on('ph-form', 'submit', oData(onPhone));
  on('pub-form', 'submit', oData(onPubSubmit)); pubFollow();
  on('vl-unit', 'change', e => { S.cache.linkUnit = e.target.value; render(); });
  on('reply-form', 'submit', oData(onReply));
  on('nt-form', 'submit', oData(onNewTicket));
  on('nt-photos', 'change', onFilesPicked);
  on('reply-photos', 'change', onFilesPicked);
  on('an-form', 'submit', oData(onAnn));
  on('ct-form', 'submit', oData(onContact));
  on('pf-form', 'submit', oData(onProfile));
  bindPages();
  bindSearch('tq', 't-q'); bindSearch('uq', 'u-q'); bindSearch('gq', 'g-q');
  on('tk-prio', 'change', async e => {
    const { error } = await sb.from('tickets').update({ priority: e.target.value }).eq('id', e.target.dataset.id);
    if (error) return toast(errMsg(error));
    toast('Prioritate schimbată.'); render();
  });
  on('tk-status', 'change', async e => {
    const { error } = await sb.rpc('tichet_status', { p_id: e.target.dataset.id, p_status: e.target.value });
    if (error) return toast(errMsg(error));
    toast('Status schimbat.'); render();
  });
  document.querySelectorAll('[data-act-change="acc"]').forEach(el => el.addEventListener('change', async e => {
    const { error } = await sb.from('people').update({ access: e.target.value }).eq('id', e.target.dataset.id);
    if (error) return toast(errMsg(error));
    const p = S.cache.people.find(x => x.id === e.target.dataset.id); if (p) p.access = e.target.value;
    e.target.className = `accsel acc-${e.target.value}`; toast('Acces actualizat.');
  }));
}

document.addEventListener('click', async e => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  if (b.dataset.act === 'gdpr') { e.preventDefault(); openGdpr(); return; }
  const a = b.dataset.act;
  if (a === 'push-on') { pushOn(b); return; }
  if (a === 'push-off') { b.disabled = true; await pushOff(); toast('Notificările sunt oprite pe acest aparat.'); pushCard(); return; }
  if (a === 'push-test') { const { error } = await sb.rpc('push_proba'); toast(error ? errMsg(error) : 'Proba a plecat. Ajunge în câteva secunde.'); return; }
  if (await pagesClick(a, b)) return;
  if (a === 'logout') { await Promise.race([pushOff().catch(() => {}), new Promise(r => setTimeout(r, 3000))]); await sb.auth.signOut(); S.me = null; S.units = []; S.cache = {}; location.hash = ''; return; }
  if (a === 'setlang') { setLang(b.dataset.l); return; }
  if (a === 'login-code') { S.loginStep = 'email'; render(); }
  if (a === 'login-signup') { S.loginStep = 'signup'; render(); }
  if (a === 'login-pass') { S.loginStep = 'parola'; render(); }
  if (a === 'reload') render();
  if (a === 'tf') { S.cache.tf = b.dataset.v; render(); }
  if (a === 'uf') { S.cache.uf = b.dataset.v; render(); }
  if (a === 'more') {
    document.querySelector('.sheet')?.remove();
    const sh = document.createElement('div'); sh.className = 'sheet';
    sh.innerHTML = `<nav class="nav">${menu().map(([r, l, i]) => `<a href="#${r}" ${S.route === r ? 'aria-current="page"' : ''}>${ic(i)}<span>${l}</span></a>`).join('')}<a href="#" data-act="logout">${ic('out')}<span data-en="Sign out">Ieșire</span></a></nav>`;
    document.body.appendChild(sh);
    setTimeout(() => document.addEventListener('click', function off(ev) { if (!sh.contains(ev.target) || ev.target.closest('a')) { sh.remove(); document.removeEventListener('click', off); } }), 0);
  }
  if (a === 'copy') { try { await navigator.clipboard.writeText(b.dataset.t); toast('Link copiat. Trimite-l vizitatorului.'); } catch { prompt('Copiază linkul:', b.dataset.t); } return; }
  if (a === 'res-plate') return plateModal(b.dataset.id, b.dataset.p, b.dataset.t ? S.param : null);
  if (a === 'pub-again') { vizSave(S.param); S.pubDone = null; S.pubConf = null; render(); return; }
  if (a === 'b2-ok') { closeModal(); if (S.session && !S.route.startsWith('v-') && S.route !== 'parcare') location.hash = '#parcare'; return; }
  if (a === 'inst-android' || a === 'pwa-install') { b.disabled = true; const ok = await installNow(); b.disabled = false; if (!ok) location.hash = '#instalare/android'; else render(); return; }
  if (a === 'pk-new') { openPk(); return; }
  if (a === 'pk-close') { S.pk = null; pkGone(); return; }
  if (a === 'pk-mode') { if (!S.pk) return; readPk(); S.pk.mode = b.dataset.m; if (S.pk.mode === 'zile' && S.pk.endDate === S.pk.date) { const d = new Date(S.pk.date + 'T00:00'); d.setDate(d.getDate() + 1); S.pk.endDate = dateInput(d); } { const { s, e } = pkRange(); if (e > s) S.pk.dur = e - s; } showPk(); return; }
  if (a === 'pk-dur') {
    if (!S.pk) return; readPk();
    let st = new Date(`${S.pk.date}T${S.pk.from}`); // oră ștearsă sau trecută între timp: se pornește de acum
    if (isNaN(st) || inPast(st)) { st = nowMin(); S.pk.date = dateInput(st); S.pk.from = hhmm(st); }
    pkSetEnd(st, (+b.dataset.h) * 3600000); pkSync(); return;
  }
  if (a === 'pk-plate') { if (!S.pk) return; readPk(); S.pk.plate = b.dataset.p; pkSync(); return; }
  if (a === 'pk-next') { readPk(); const { s: s0, e: e0 } = pkRange(), dur = e0 - s0, ns = new Date(b.dataset.k), ne = new Date(ns.getTime() + dur); S.pk.date = dateInput(ns); S.pk.from = hhmm(ns); S.pk.endDate = dateInput(ne); S.pk.to = hhmm(ne); if (S.pk.endDate !== S.pk.date && dur >= 86400000) S.pk.mode = 'zile'; showPk(); return; }
  if (a === 'veh-del') {
    if (!await askConfirm({ title: 'Ștergi mașina?', html: `<div>${plateHTML(b.dataset.p || '')}</div><p>Numărul se scoate și din barieră, deci mașina nu va mai putea intra în complex. O poți adăuga din nou oricând.</p>`, ok: 'Șterge mașina', danger: true })) return;
    const dv = (S.vehList || []).find(x => x.id === b.dataset.id);
    const { error } = dv && (dv.fam || dv.recs.length > 1) ? await sb.rpc('sterge_masini', { p_ids: dv.recs.map(r => r.id) }) : await sb.from('vehicles').delete().eq('id', b.dataset.id);
    if (error) return toast(errMsg(error));
    S.cache.myPlates = null; toast('Mașina a fost ștearsă.'); render(); return;
  }
  if (a === 'res-edit') return resEditModal(b.dataset.id);
  if (a === 'res-del') {
    if (!await askConfirm({ title: 'Ștergi rezervarea?', html: `<div>${plateHTML(b.dataset.p || '')}</div><p>Rezervarea dispare definitiv din listă și din raportul de parcări, deci nu se mai plătește. Nu se poate recupera. Dacă numărul e încă în barieră, se scoate în cel mult un minut.</p>${b.dataset.in ? '<p class="err">Mașina e acum în parcare. După ștergere, bariera nu o mai recunoaște la ieșire: paza va trebui să ridice bariera manual.</p>' : ''}`, ok: 'Șterge rezervarea', danger: true })) return;
    const { error } = await sb.from('reservations').delete().eq('id', b.dataset.id);
    if (error) return toast(errMsg(error));
    toast('Rezervarea a fost ștearsă.'); render(); return;
  }
  if (a === 'res-cancel') {
    if (!await askConfirm({ title: 'Anulezi rezervarea?', html: `${b.dataset.p ? `<div>${plateHTML(b.dataset.p)}</div>` : ''}<p>Numărul vizitatorului se scoate din barieră în cel mult un minut, iar rezervarea nu se mai plătește.</p>${b.dataset.in ? '<p class="err">Mașina e acum în parcare. După anulare, bariera nu o mai recunoaște la ieșire: paza va trebui să ridice bariera manual.</p>' : ''}`, ok: 'Anulează rezervarea', danger: true })) return;
    const { error } = await sb.from('reservations').update({ status: 'anulata' }).eq('id', b.dataset.id);
    if (error) return toast(errMsg(error));
    toast('Rezervare anulată.'); render();
  }
  if (a === 'ct-del') {
    if (!confirm('Ștergi contactul? Dispare pentru toți locatarii.')) return;
    const { error } = await sb.from('contacts').delete().eq('id', b.dataset.id);
    if (error) return toast(errMsg(error));
    render();
  }
});

document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches?.('tr.v-row')) { e.preventDefault(); vehModal(e.target.dataset.id); } });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && S.pk) { S.pk = null; pkGone(); } });

/* ---------- pornire ---------- */
startI18n();
window.__avalon = { sb, S, isEN }; // pentru asistent.js (asistentul fără AI)
if (/^#(prima-intrare|bun-venit)/.test(location.hash)) { S.loginStep = 'invite'; history.replaceState(null, '', location.pathname); }
parseHash();
let started = false;
// Notă: nu facem apeluri Supabase direct în callback (pot bloca); le amânăm cu setTimeout.
sb.auth.onAuthStateChange((_ev, session) => {
  const changed = !started || (session?.user?.id || null) !== (S.session?.user?.id || null);
  started = true;
  S.session = session;
  if (!changed) return;
  setTimeout(async () => {
    S.me = null; S.units = []; S.cache = {};
    if (session) { try { await loadMe(); } catch (e) { console.error(e); } }
    render();
    if (S.me) pushSync();
  }, 0);
});
// notificare atinsă cât aplicația e deschisă: mergem la pagina ei
navigator.serviceWorker?.addEventListener('message', e => { const h = e.data?.go; if (typeof h !== 'string' || h[0] !== '#') return; if (location.hash === h) render(); else location.hash = h; });

/* ---------- versiune nouă ----------
   Aplicația ținută deschisă în fundal rămâne pe versiunea veche. La revenire (și din 30 în 30 de minute) comparăm versiunea
   din index.html cu cea pornită și arătăm un buton; nu reîncărcăm singuri, ca să nu se piardă ce scrie omul. */
const VER_RE = /app\.js\?v=([\d.]+)/, VER = (document.querySelector('script[src*="app.js?v="]')?.src.match(VER_RE) || [])[1];
let verAt = Date.now();
async function checkVersion() {
  if (!VER || document.hidden || document.getElementById('upd-btn') || Date.now() - verAt < 5 * 60000) return;
  verAt = Date.now();
  try {
    const r = await fetch('/', { cache: 'no-store' }); if (!r.ok) return;
    const v = ((await r.text()).match(VER_RE) || [])[1];
    if (!v || v === VER || document.getElementById('upd-btn')) return;
    const b = document.createElement('button'); b.id = 'upd-btn'; b.type = 'button'; b.setAttribute('role', 'status'); b.textContent = 'Versiune nouă, apasă pentru actualizare';
    b.addEventListener('click', () => location.reload()); document.body.appendChild(b);
  } catch { /* fără internet: încercăm data viitoare */ }
}
document.addEventListener('visibilitychange', checkVersion);
addEventListener('pageshow', checkVersion);
setInterval(checkVersion, 30 * 60000);
