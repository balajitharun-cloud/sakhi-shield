/* ============================================================
   Sakhi Shield - log in page

   Authentication runs entirely on Firebase (the project's own
   auth + Firestore): email/password or Google. The session lives
   in the browser's Firebase storage and is shared by every page
   that loads firebase.js.
   ============================================================ */
(function () {
  'use strict';
  const SS = window.SS, $ = SS.$;
  if (!SS || !$('#loginForm')) return;

  const form = $('#loginForm'), nameBox = $('#loginNameBox'),
        nameIn = $('#login-name'), emailIn = $('#login-email'), passIn = $('#login-pass'),
        eye = $('#login-eye'), status = $('#loginStatus'),
        btn = $('#loginButton'), title = $('#loginTitle'),
        switchLink = $('#loginSwitchLink'), googleBtn = $('#loginGoogle');

  let mode = 'login';

  function say(msg, isErr) {
    status.textContent = msg || '';
    status.classList.toggle('is-err', !!isErr);
  }

  function setMode(next) {
    mode = next;
    const register = mode === 'register';
    nameBox.hidden = !register;
    nameIn.required = register;
    title.textContent = register ? 'Create account' : 'Log in';
    btn.textContent = register ? 'Create account' : 'Log in';
    passIn.setAttribute('autocomplete', register ? 'new-password' : 'current-password');
    switchLink.textContent = register ? 'Log in instead' : 'Register';
    say('');
  }

  switchLink.addEventListener('click', (e) => {
    e.preventDefault();
    setMode(mode === 'login' ? 'register' : 'login');
    nameIn.value = '';
  });

  eye.addEventListener('click', () => {
    const show = passIn.type === 'password';
    passIn.type = show ? 'text' : 'password';
    eye.querySelector('.login__eye-show').hidden = show;
    eye.querySelector('.login__eye-hide').hidden = !show;
    eye.setAttribute('aria-pressed', String(show));
    eye.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
  });

  function nextUrl() {
    try {
      const next = new URLSearchParams(location.search).get('next');
      if (next && next.charAt(0) === '/' && next.charAt(1) !== '/') return next;
    } catch (e) { /* no URLSearchParams */ }
    return 'index.html';
  }

  function bridge() { return window.SSFirebase; }

  // Login check: already signed in on this browser? Go straight to the app.
  (async function alreadySignedIn() {
    if (!SS.fbUser || !SS.fbUser()) return;
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    for (let i = 0; i < 20; i++) {
      if (bridge() && bridge().user) {
        try {
          const u = await bridge().user();
          if (u) { location.replace(nextUrl()); return; }
        } catch (e) { /* fall through */ }
        return;
      }
      await wait(300);
    }
  })();

  async function submit(e) {
    e.preventDefault();
    const email = (emailIn.value || '').trim();
    const pw = passIn.value || '';
    const name = (nameIn.value || '').trim();

    if (mode === 'register' && !name) { say('Enter your name to create an account.', true); return; }
    if (!email) { say('Enter your email.', true); return; }
    if (pw.length < 6) { say('Password must be at least 6 characters.', true); return; }

    const FB = bridge();
    if (!FB || !FB.loginWithEmail) {
      say('Could not reach the sign-in service. Check your connection and refresh.', true);
      return;
    }

    const register = mode === 'register';
    btn.disabled = true;
    say(register ? 'Creating your account\u2026' : 'Signing in\u2026');
    try {
      const u = register ? await FB.registerWithEmail(name, email, pw)
                         : await FB.loginWithEmail(email, pw);
      SS.store.set('ss_fb_user', {
        id: u.uid, email: u.email || '', name: u.displayName || '', photo: u.photoURL || ''
      });
      location.replace(nextUrl());
    } catch (err) {
      say(err && err.message ? err.message : 'Sign-in failed.', true);
      btn.disabled = false;
    }
  }

  if (googleBtn) googleBtn.addEventListener('click', async () => {
    const FB = bridge();
    if (!FB || !FB.loginWithGoogle) {
      say('Google sign-in needs the account service, which did not load. Check your connection and refresh.', true);
      return;
    }
    googleBtn.disabled = true;
    say('Opening Google sign-in\u2026');
    try {
      const u = await FB.loginWithGoogle();
      SS.store.set('ss_fb_user', {
        id: u.uid, email: u.email || '', name: u.displayName || '', photo: u.photoURL || ''
      });
      location.replace(nextUrl());
    } catch (err) {
      say(err && err.message ? err.message : 'Google sign-in failed.', true);
      googleBtn.disabled = false;
    }
  });

  form.addEventListener('submit', submit);
})();
