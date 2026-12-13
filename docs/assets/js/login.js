/* ============================================================
   Sakhi Shield - log in page

   Talks to the backend through the shared API client, so it
   works wherever the site is served from: same origin when the
   backend serves this page, the default Render URL on GitHub
   Pages, or a ?api=<url> override saved on the device.
   ============================================================ */
(function () {
  'use strict';
  const SS = window.SS, $ = SS.$;
  if (!SS || !$('#loginForm')) return;

  const form = $('#loginForm'), nameBox = $('#loginNameBox'),
        nameIn = $('#login-name'), emailIn = $('#login-email'), passIn = $('#login-pass'),
        eye = $('#login-eye'), status = $('#loginStatus'),
        btn = $('#loginButton'), title = $('#loginTitle'),
        switchLink = $('#loginSwitchLink');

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

  // The Node backend is the first choice; when it is not reachable (not
  // deployed, asleep, or a different app lives at that address), fall back
  // to Supabase auth, which works from any host with no server at all.
  function looksLikeNoBackend(err) {
    const m = err && err.message ? err.message : '';
    return /Cannot reach the server|did not answer|No server is connected|Request failed \(/.test(m);
  }

  async function submit(e) {
    e.preventDefault();
    const email = (emailIn.value || '').trim();
    const pw = passIn.value || '';
    const name = (nameIn.value || '').trim();

    if (mode === 'register' && !name) { say('Enter your name to create an account.', true); return; }
    if (!email) { say('Enter your email.', true); return; }
    if (pw.length < 6) { say('Password must be at least 6 characters.', true); return; }

    const register = mode === 'register';
    btn.disabled = true;
    say(register ? 'Creating your account\u2026' : 'Signing in\u2026');
    try {
      const r = await SS.api(register ? '/api/auth/register' : '/api/auth/login', {
        method: 'POST',
        body: register ? { name, email, password: pw } : { email, password: pw },
        timeout: 25000
      });
      if (!r || !r.token || !r.user) throw new Error('Request failed: the server answered with something this page does not understand.');
      SS.setSession(r.token, r.user);
      location.replace(nextUrl());
      return;
    } catch (err) {
      if (!looksLikeNoBackend(err)) {
        say(err && err.message ? err.message : 'Sign-in failed.', true);
        btn.disabled = false;
        return;
      }
    }
    await supabaseFallback(register, email, pw);
  }

  async function supabaseFallback(register, email, pw) {
    if (!SS.cloudReady() || !SS.sbSignIn) {
      say('No server is connected to this site yet, and no account service is available offline. Deploy the backend (see DEPLOY.md) and try again.', true);
      btn.disabled = false;
      return;
    }
    try {
      const u = register ? await SS.sbSignUp(email, pw) : await SS.sbSignIn(email, pw);
      if (!u && register) say('Account created. If email confirmation is on, check your inbox, then log in.', false);
      location.replace(nextUrl());
    } catch (err) {
      say(err && err.message ? err.message : 'Sign-in failed.', true);
      btn.disabled = false;
    }
  }

  form.addEventListener('submit', submit);
})();
