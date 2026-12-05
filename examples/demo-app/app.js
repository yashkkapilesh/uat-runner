// Larder: a tiny demo shop for uat-runner. Routes by path; state lives in localStorage.
// It has one deliberate bug for the bundled UAT run to catch: promo codes are case-sensitive.
'use strict';
(function () {
  const PRODUCTS = [
    { id: 'oat', name: 'Oat milk', price: 180, colour: '#efe3c8' },
    { id: 'bread', name: 'Sourdough loaf', price: 320, colour: '#d9b27c' },
    { id: 'eggs', name: 'Free-range eggs', price: 260, colour: '#f3d9a4' },
  ];
  const USER = { email: 'ada@larder.example', password: 'correct horse' };
  const SLOTS = ['Tomorrow, 8 to 10am', 'Tomorrow, 6 to 8pm', 'Saturday, 9 to 11am'];

  const load = () => { try { return JSON.parse(localStorage.getItem('larder') || '{}'); } catch { return {}; } };
  const state = Object.assign({ basket: {}, user: null, promo: null }, load());
  const save = () => localStorage.setItem('larder', JSON.stringify(state));
  const money = (p) => `£${(p / 100).toFixed(2)}`;
  const app = document.getElementById('app');

  /** Tiny element builder: el('p', {class: 'x'}, 'text', child) */
  function el(tag, attrs, ...kids) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (k === 'on') for (const [ev, fn] of Object.entries(v)) n.addEventListener(ev, fn);
      else n.setAttribute(k, v);
    }
    for (const k of kids) n.append(k instanceof Node ? k : document.createTextNode(String(k)));
    return n;
  }
  const go = (path) => { save(); location.assign(path); };
  const count = () => Object.values(state.basket).reduce((a, b) => a + b, 0);
  const subtotal = () => PRODUCTS.reduce((s, p) => s + (state.basket[p.id] || 0) * p.price, 0);
  const discount = () => (state.promo ? Math.round(subtotal() * 0.1) : 0);

  function header() {
    document.getElementById('basket-link').textContent = count() ? `Basket (${count()})` : 'Basket';
    document.getElementById('who').textContent = state.user ? `Signed in as ${state.user}` : '';
    document.getElementById('signin-link').hidden = Boolean(state.user);
  }

  function home() {
    document.title = 'Larder: shop';
    app.append(el('h1', {}, 'Fresh this week'));
    const grid = el('div', { class: 'grid' });
    for (const p of PRODUCTS) {
      grid.append(el('article', { class: 'product' },
        el('div', { class: 'swatch', style: `background:${p.colour}` }),
        el('h2', {}, p.name),
        el('div', { class: 'price' }, money(p.price)),
        el('button', { type: 'button', 'aria-label': `Add ${p.name}`, on: { click: () => { state.basket[p.id] = (state.basket[p.id] || 0) + 1; save(); header(); } } }, 'Add to basket')));
    }
    app.append(grid);
  }

  function basket() {
    document.title = 'Larder: basket';
    app.append(el('h1', {}, 'Your basket'));
    const panel = el('div', { class: 'panel' });
    if (!count()) {
      panel.append(el('p', {}, 'Your basket is empty.'));
      app.append(panel);
      return;
    }
    for (const p of PRODUCTS) if (state.basket[p.id]) panel.append(el('div', { class: 'line' }, el('span', {}, `${state.basket[p.id]} × ${p.name}`), el('span', {}, money(state.basket[p.id] * p.price))));
    panel.append(el('div', { class: 'line' }, el('span', {}, `Subtotal ${money(subtotal())}`), el('span', {}, '')));
    if (state.promo) panel.append(el('div', { class: 'line' }, el('span', {}, `Promo ${state.promo}`), el('span', {}, `−${money(discount())}`)));
    panel.append(el('div', { class: 'total' }, el('span', {}, 'Total'), el('span', {}, money(subtotal() - discount()))));
    const input = el('input', { id: 'promo', name: 'promo', autocomplete: 'off' });
    const msg = el('div', { role: 'status' });
    panel.append(el('div', { class: 'row' },
      el('div', {}, el('label', { for: 'promo' }, 'Promo code'), input),
      el('button', { type: 'button', on: { click: () => {
        const code = input.value.trim();
        // BUG (deliberate): the criteria say codes are not case-sensitive.
        if (code === 'WELCOME10') { state.promo = 'WELCOME10'; save(); go('/basket?applied=1'); }
        else { msg.className = 'msg err'; msg.textContent = 'That code is not valid.'; }
      } } }, 'Apply')));
    if (new URLSearchParams(location.search).has('applied')) { msg.className = 'msg ok'; msg.textContent = `Promo ${state.promo} applied: 10% off.`; }
    panel.append(msg);
    panel.append(el('p', {}, el('a', { class: 'button', href: '/checkout' }, 'Checkout')));
    app.append(panel);
  }

  function checkout() {
    document.title = 'Larder: checkout';
    app.append(el('h1', {}, 'Checkout'));
    const sel = el('select', { id: 'slot' }, el('option', { value: '' }, 'Choose a slot'), ...SLOTS.map((s) => el('option', { value: s }, s)));
    const msg = el('div', { role: 'status' });
    app.append(el('div', { class: 'panel' },
      el('div', { class: 'total' }, el('span', {}, 'To pay'), el('span', {}, money(subtotal() - discount()))),
      el('label', { for: 'slot' }, 'Delivery slot'), sel,
      el('p', {}, el('button', { type: 'button', on: { click: () => {
        if (!sel.value) { msg.className = 'msg err'; msg.textContent = 'Choose a delivery slot.'; return; }
        state.order = { slot: sel.value, total: subtotal() - discount(), id: 'LD-1042' };
        state.basket = {}; state.promo = null; go('/confirmation');
      } } }, 'Place order')), msg));
  }

  function confirmation() {
    document.title = 'Larder: order confirmed';
    const o = state.order || { id: 'LD-0000', slot: 'none' };
    app.append(el('div', { class: 'panel' }, el('p', { class: 'big' }, 'Order confirmed'), el('p', {}, `Order ${o.id}. Delivery: ${o.slot}.`), el('p', {}, 'We have emailed your receipt.')));
  }

  function signIn() {
    document.title = 'Larder: sign in';
    app.append(el('h1', {}, 'Sign in'));
    const email = el('input', { id: 'email', type: 'email', autocomplete: 'username' });
    const pw = el('input', { id: 'password', type: 'password', autocomplete: 'current-password' });
    const msg = el('div', { role: 'alert' });
    app.append(el('form', { class: 'panel', on: { submit: (e) => {
      e.preventDefault();
      if (email.value.trim().toLowerCase() === USER.email && pw.value === USER.password) { state.user = USER.email; go('/'); }
      else { msg.className = 'msg err'; msg.textContent = 'Email or password is incorrect.'; }
    } } }, el('label', { for: 'email' }, 'Email'), email, el('label', { for: 'password' }, 'Password'), pw, el('p', {}, el('button', { type: 'submit' }, 'Sign in')), msg));
  }

  const routes = { '/': home, '/basket': basket, '/checkout': checkout, '/confirmation': confirmation, '/sign-in': signIn };
  (routes[location.pathname.replace(/\/+$/, '') || '/'] || (() => app.append(el('h1', {}, 'Page not found'))))();
  header();
})();
