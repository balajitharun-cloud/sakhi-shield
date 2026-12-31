(function () {
  'use strict';
  const SS = window.SS;
  if (!SS) return;
  const nav = document.querySelector('.topbar__inner .nav');
  if (!nav || nav.querySelector('#authNavBtn')) return;

  const button = document.createElement('button');
  button.id = 'authNavBtn';
  button.type = 'button';
  button.className = 'btn btn--sm nav__auth';
  button.hidden = true;
  const helplinesLink = nav.querySelector('a[href="helplines.html"]');
  if (helplinesLink) nav.insertBefore(button, helplinesLink);
  else nav.appendChild(button);

  let currentUser;
  let watching = false;
  let tries = 0;
  let busy = false;

  function storedUser() {
    return SS.fbUser ? SS.fbUser() : SS.store.get('ss_fb_user', null);
  }

  function paint(nextUser) {
    if (arguments.length) currentUser = nextUser;
    else if (currentUser === undefined) currentUser = storedUser();
    const signedIn = !!currentUser;
    button.hidden = false;
    button.textContent = signedIn ? 'Log out' : 'Log in';
    button.dataset.authAction = signedIn ? 'logout' : 'login';
    button.setAttribute('aria-label', signedIn ? 'Log out of Sakhi Shield' : 'Log in to Sakhi Shield');
  }

  function connect() {
    const FB = window.SSFirebase;
    if (FB && FB.watchUser && !watching) {
      watching = true;
      try {
        FB.watchUser((u) => paint(u || null));
      } catch (e) {
        watching = false;
      }
    }
    paint();
    if (!watching && tries++ < 40) setTimeout(connect, 150);
  }

  button.addEventListener('click', async () => {
    if (busy) return;
    if (!currentUser) {
      location.href = 'login.html';
      return;
    }
    busy = true;
    button.disabled = true;
    try {
      const FB = window.SSFirebase;
      if (!FB || !FB.logout) throw new Error('The sign-in service is unavailable. Check your connection and try again.');
      await FB.logout();
    } catch (e) {
      SS.toast(e && e.message ? e.message : 'Could not log out. Try again.', 'err');
      busy = false;
      button.disabled = false;
      return;
    }
    SS.store.set('ss_fb_user', null);
    SS.setSession(null, null);
    currentUser = null;
    location.replace('login.html');
  });

  paint();
  connect();
})();
