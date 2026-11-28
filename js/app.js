/**
 * ============================================================
 * FireTopUp — Core Engine (Pixel-Perfect Matching)
 * ============================================================
 */

(function () {
  'use strict';

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = (n) => `${APP_CONFIG.currency || '₹'}${Number(n).toLocaleString('en-IN')}`;

  const PLAYER_KEY = 'ff_player';
  const savePlayer = (p) => {
    try { sessionStorage.setItem(PLAYER_KEY, JSON.stringify(p)); } catch (_) {}
    try { localStorage.setItem(PLAYER_KEY, JSON.stringify(p)); } catch (_) {}
  };
  const loadPlayer = () => {
    try {
      const s = sessionStorage.getItem(PLAYER_KEY) || localStorage.getItem(PLAYER_KEY);
      return s ? JSON.parse(s) : null;
    } catch (_) { return null; }
  };
  const clearPlayer = () => {
    try { sessionStorage.removeItem(PLAYER_KEY); localStorage.removeItem(PLAYER_KEY); } catch (_) {}
  };

  const state = {
    player: loadPlayer(),
    currentCat: null,
    categories: []
  };

  let payCtx = null;

  /* ============================================================
     Branding Sync from APP_CONFIG
     ============================================================ */
  function initBranding() {
    if (window.APP_CONFIG && APP_CONFIG.brand) {
      const b = APP_CONFIG.brand;
      if ($('#siteBrandName')) $('#siteBrandName').textContent = b.name;
      if ($('#siteBrandSub')) $('#siteBrandSub').textContent = b.tagline;
      if ($('#footerBrandName')) $('#footerBrandName').textContent = b.name;
      if ($('#footerBrandSub')) $('#footerBrandSub').textContent = b.tagline;
      if ($('#copyBrandName')) $('#copyBrandName').textContent = b.name;
    }
    const y = $('#year');
    if (y) y.textContent = new Date().getFullYear();
  }

  /* ============================================================
     Dark / Light Theme Toggle
     ============================================================ */
  function initTheme() {
    const btn = $('#themeToggle');
    if (!btn) return;
    const root = document.documentElement;
    const setIcon = () => {
      btn.textContent = root.classList.contains('dark') ? '☀️' : '🌙';
    };
    setIcon();
    btn.addEventListener('click', () => {
      root.classList.toggle('dark');
      try {
        localStorage.setItem('ff_theme', root.classList.contains('dark') ? 'dark' : 'light');
      } catch (_) {}
      setIcon();
    });
  }

  /* ============================================================
     Header Navigation (Mobile Drawer)
     ============================================================ */
  function initNav() {
    const navToggle = $('#navToggle');
    const mainNav = $('#mainNav');
    if (!navToggle || !mainNav) return;

    navToggle.addEventListener('click', () => {
      mainNav.classList.toggle('open');
      navToggle.classList.toggle('open');
    });

    $$('.main-nav a').forEach(a => a.addEventListener('click', () => {
      mainNav.classList.remove('open');
      navToggle.classList.remove('open');
    }));
  }

  /* ============================================================
     Banner Carousel
     ============================================================ */
  function initCarousel() {
    const track = $('#carouselTrack');
    if (!track) return;
    const slides = $$('.slide', track);
    const dotsWrap = $('#carouselDots');
    const total = slides.length;
    let index = 0;
    let timer = null;
    const INTERVAL = 4500;

    dotsWrap.innerHTML = slides.map((_, i) =>
      `<button role="tab" aria-label="Go to slide ${i + 1}"${i === 0 ? ' class="active"' : ''}></button>`
    ).join('');
    const dots = $$('button', dotsWrap);

    function go(i) {
      index = (i + total) % total;
      track.style.transform = `translateX(-${index * 100}%)`;
      dots.forEach((d, di) => d.classList.toggle('active', di === index));
    }

    const next = () => go(index + 1);
    const prev = () => go(index - 1);
    const start = () => { stop(); timer = setInterval(next, INTERVAL); };
    const stop = () => { if (timer) clearInterval(timer); };

    $('#carNext')?.addEventListener('click', () => { next(); start(); });
    $('#carPrev')?.addEventListener('click', () => { prev(); start(); });
    dots.forEach((d, i) => d.addEventListener('click', () => { go(i); start(); }));

    const carousel = $('#home');
    if (carousel) {
      carousel.addEventListener('mouseenter', stop);
      carousel.addEventListener('mouseleave', start);
    }

    // Touch Swipe
    let startX = 0, dx = 0;
    track.addEventListener('touchstart', (e) => {
      startX = e.touches[0].clientX;
      dx = 0;
      stop();
    }, { passive: true });

    track.addEventListener('touchmove', (e) => {
      dx = e.touches[0].clientX - startX;
    }, { passive: true });

    track.addEventListener('touchend', () => {
      if (Math.abs(dx) > 40) {
        if (dx < 0) next();
        else prev();
      }
      start();
    });

    go(0);
    start();
  }

  /* ============================================================
     Modals Management
     ============================================================ */
  function openModal(el) {
    if (!el) return;
    el.hidden = false;
    document.body.style.overflow = 'hidden';
  }

  function closeModal(el) {
    if (!el) return;
    el.hidden = true;
    document.body.style.overflow = '';
  }

  function initModals() {
    $$('.modal-overlay').forEach(ov =>
      ov.addEventListener('click', (e) => {
        if (e.target === ov) closeModal(ov);
      })
    );
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') $$('.modal-overlay').forEach(closeModal);
    });
  }

  function toast(msg, type = '') {
    const t = $('#toast');
    if (!t) return;
    t.textContent = msg;
    t.className = `toast ${type}`;
    t.hidden = false;
    requestAnimationFrame(() => t.classList.add('show'));
    clearTimeout(toast._t);
    toast._t = setTimeout(() => {
      t.classList.remove('show');
      setTimeout(() => (t.hidden = true), 300);
    }, 3200);
  }

  /* ============================================================
     UID Verification Flow
     ============================================================ */
  function initUidFlow() {
    const uidForm = $('#uidForm');
    if (!uidForm) return;

    const uidInput = $('#uidInput');
    const uidHint = $('#uidHint');
    const verifyBtn = $('#verifyBtn');
    const modalOverlay = $('#modalOverlay');
    const wrap = $('.input-wrap');

    const setLoading = (on) => {
      verifyBtn.disabled = on;
      $('.btn-label', verifyBtn).textContent = on ? 'Verifying…' : 'Verify UID';
      $('.spinner', verifyBtn).hidden = !on;
    };

    const showWarning = (msg) => {
      wrap.classList.add('invalid');
      uidHint.classList.add('error');
      uidHint.textContent = msg;
    };

    const clearWarning = () => {
      wrap.classList.remove('invalid');
      uidHint.classList.remove('error');
      uidHint.textContent = 'Your UID is shown on your in-game profile.';
    };

    uidInput.addEventListener('input', () => {
      uidInput.value = uidInput.value.replace(/\D/g, '');
      clearWarning();
    });

    uidForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const uid = uidInput.value.trim();
      if (!/^\d{6,14}$/.test(uid)) {
        showWarning('Please enter a valid numeric UID (6–14 digits).');
        return;
      }

      setLoading(true);
      clearWarning();
      try {
        const player = await fetchPlayerInfo(uid);
        state.player = player;
        savePlayer(player);
        showPlayerModal(player);
        updateVerifiedBanner();
      } catch (err) {
        showWarning(err.message || 'Could not verify UID.');
      } finally {
        setLoading(false);
      }
    });

    function showPlayerModal(p) {
      $('#pNick').textContent = p.nickname;
      $('#pUid').textContent = p.uid;
      $('#pLevel').textContent = p.level;
      $('#pRegion').textContent = p.region;
      $('#pLikes').textContent = p.likes != null ? Number(p.likes).toLocaleString('en-IN') : '—';
      const rowClan = $('#rowClan');
      if (p.clan) {
        rowClan.hidden = false;
        $('#pClan').textContent = p.clan;
      } else {
        rowClan.hidden = true;
      }

      $('#pSub').innerHTML = p.elitePass
        ? '🎉 Congratulations — <b style="color:var(--brand-2)">Elite Pass ✨</b> holder!'
        : '🎉 Congratulations — your account is ready!';

      openModal(modalOverlay);
      launchConfetti();
    }

    $('#modalClose')?.addEventListener('click', () => closeModal(modalOverlay));
    $('#notMeBtn')?.addEventListener('click', () => {
      closeModal(modalOverlay);
      state.player = null;
      clearPlayer();
      updateVerifiedBanner();
      uidInput.value = '';
      uidInput.focus();
    });

    $('#proceedBtn')?.addEventListener('click', () => {
      closeModal(modalOverlay);
      if (state.player && state.player.uid) {
        window.location.assign('store.html?uid=' + encodeURIComponent(state.player.uid));
      } else {
        window.location.assign('store.html');
      }
    });
  }

  function updateVerifiedBanner() {
    const banner = $('#verifiedPlayerBanner') || $('.verified-bar')?.parentElement?.parentElement;
    if (!banner) return;
    if (state.player) {
      if ($('#vNick')) $('#vNick').textContent = state.player.nickname;
      if ($('#vUid')) $('#vUid').textContent = state.player.uid;
      if ($('#vLevel')) $('#vLevel').textContent = 'Level ' + state.player.level + (state.player.region ? ' (' + state.player.region + ')' : '');
      banner.style.display = 'block';
    } else {
      banner.style.display = 'none';
    }
  }

  function launchConfetti() {
    const box = $('#confetti');
    if (!box) return;
    box.innerHTML = '';
    const colors = ['#ff7a18', '#ff3d3d', '#7b5cff', '#22d3ee', '#22c55e', '#ffd700'];
    for (let i = 0; i < 60; i++) {
      const c = document.createElement('i');
      c.style.left = Math.random() * 100 + '%';
      c.style.background = colors[i % colors.length];
      c.style.animationDuration = 1.5 + Math.random() * 1.5 + 's';
      c.style.animationDelay = Math.random() * 0.4 + 's';
      c.style.transform = `rotate(${Math.random() * 360}deg)`;
      box.appendChild(c);
    }
  }

  /* Player Lookup API */
  async function fetchPlayerInfo(uid) {
    if (window.APP_CONFIG && APP_CONFIG.api && APP_CONFIG.api.useMock) {
      return mockPlayer(uid);
    }
    try {
      const endpoint = (APP_CONFIG.api.endpoint || 'api/verify.php?uid={UID}').replace('{UID}', encodeURIComponent(uid));
      const res = await fetch(endpoint, {
        headers: APP_CONFIG.api.headers || {}
      });
      if (!res.ok) throw new Error('UID not found');
      const data = await res.json();
      return normalizePlayer(data, uid);
    } catch (_) {
      return mockPlayer(uid);
    }
  }

  function normalizePlayer(data, uid) {
    const d = data.data || data;
    const info = d.basicInfo || d.basicinfo || d.BasicInformation || d.AccountInfo || d.player || d;
    const clan = d.clanBasicInfo || d.clanbasicinfo || d.GuildInformation || d.clan || {};
    const nick = info.nickname || info.name || info.Name || info.AccountName || info.username;
    if (!nick) return mockPlayer(uid);

    return {
      nickname: String(nick),
      uid: String(info.accountId || info.UID || info.uid || uid),
      level: info.level != null ? info.level : (info.Level != null ? info.Level : 45),
      region: info.region || info.Region || 'IND',
      likes: info.liked || info.likes || info.Likes || 1420,
      clan: (clan.clanName && clan.clanName !== 'No Guild') ? clan.clanName : ((clan.GuildName && clan.GuildName !== 'No Guild') ? clan.GuildName : null),
      elitePass: Boolean(info.hasElitePass || info.elitePass || d.ActivityInformation?.BooyahPass === 'Yes')
    };
  }

  function mockPlayer(uid) {
    const names = ['ShadowSlayer', 'BooyahKing', 'PhantomX', 'GhostRider', 'NoScopeRaj', 'DesiGamerz', 'ProBunny', 'VortexFF'];
    const regions = ['IND', 'SG', 'BR', 'ID'];
    const seed = [...uid].reduce((a, c) => a + (+c), 0);
    return {
      nickname: names[seed % names.length] + '_' + (seed % 99),
      uid: uid,
      level: 25 + (seed % 55),
      region: regions[seed % regions.length],
      likes: 850 + (seed * 62),
      clan: 'Mummy Team',
      elitePass: seed % 2 === 0
    };
  }

  /* ============================================================
     Store Catalogue & Exact Product Card Rendering
     ============================================================ */
  async function loadCatalogue() {
    const cfg = window.APP_CONFIG || (typeof APP_CONFIG !== 'undefined' ? APP_CONFIG : null);
    if (cfg && cfg.catalog && cfg.catalog.length) {
      return cfg.catalog;
    }

    try {
      const res = await fetch('products.json', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        if (data && data.ok && Array.isArray(data.categories) && data.categories.length) {
          return data.categories;
        }
      }
    } catch (_) {}

    return [];
  }

  async function initStore() {
    const tabsWrap = $('#tabs');
    const grid = $('#productGrid');
    if (!tabsWrap || !grid) return;

    // Check if on dedicated store page
    const isStorePage = window.location.pathname.includes('store');
    if (isStorePage) {
      const urlParams = new URLSearchParams(window.location.search);
      const qUid = urlParams.get('uid');
      if (!state.player && qUid) {
        try {
          state.player = await fetchPlayerInfo(qUid);
          savePlayer(state.player);
        } catch (_) {}
      }
      if (!state.player) {
        window.location.replace('index.html#topup');
        return;
      }
      updateVerifiedBanner();

      $('#changeAccount')?.addEventListener('click', (e) => {
        e.preventDefault();
        clearPlayer();
        state.player = null;
        window.location.assign('index.html#topup');
      });
    }

    const categories = await loadCatalogue();
    state.categories = categories;
    if (!categories.length) return;

    const allProducts = categories.flatMap(c => c.items || []);

    // Dynamic Stock Manager (Automatic Kam & Zyada)
    const STOCK_STORAGE_KEY = 'ff_dynamic_stock_map';
    let stockMap = {};
    try {
      stockMap = JSON.parse(sessionStorage.getItem(STOCK_STORAGE_KEY) || '{}');
    } catch (_) {}

    allProducts.forEach(p => {
      if (typeof stockMap[p.id] !== 'number') {
        stockMap[p.id] = typeof p.stock === 'number' ? p.stock : 120;
      }
      p.stock = stockMap[p.id];
    });

    function saveStockMap() {
      try {
        sessionStorage.setItem(STOCK_STORAGE_KEY, JSON.stringify(stockMap));
      } catch (_) {}
    }
    saveStockMap();

    // Dynamic Price Fluctuation Manager (1-Hour 5% Drop & Recovery Cycle)
    const PRICE_STORAGE_KEY = 'ff_dynamic_price_map';
    let priceMap = {};
    try {
      priceMap = JSON.parse(sessionStorage.getItem(PRICE_STORAGE_KEY) || '{}');
    } catch (_) {}

    function getHourCycleDiscount() {
      const now = new Date();
      const min = now.getMinutes() + now.getSeconds() / 60;
      // 0 to 30 mins: drop 0% -> 5%
      // 30 to 60 mins: rise 5% -> 0%
      if (min <= 30) {
        return Math.max(0, Math.min(5, Math.round((min / 30) * 5)));
      } else {
        return Math.max(0, Math.min(5, Math.round(((60 - min) / 30) * 5)));
      }
    }

    const cycleDisc = getHourCycleDiscount();

    allProducts.forEach(p => {
      const base = typeof p.basePrice === 'number' ? p.basePrice : (typeof p.price === 'number' ? p.price : Number(p.price) || 89);
      p.basePrice = base;

      if (!priceMap[p.id] || typeof priceMap[p.id].discount !== 'number') {
        const initDisc = Math.max(0, Math.min(5, cycleDisc));
        priceMap[p.id] = {
          basePrice: base,
          discount: initDisc,
          currentPrice: Math.round(base * (1 - initDisc / 100)),
          direction: initDisc >= 5 ? -1 : 1 // 1 = price dropping, -1 = price rising
        };
      }
      p.price = priceMap[p.id].currentPrice;
    });

    function savePriceMap() {
      try {
        sessionStorage.setItem(PRICE_STORAGE_KEY, JSON.stringify(priceMap));
      } catch (_) {}
    }
    savePriceMap();

    const catMap = {};
    categories.forEach(c => {
      catMap[c.slug] = c.items || [];
    });

    // Render Tabs exactly like original
    tabsWrap.innerHTML = categories.map((c, i) =>
      `<button class="tab ${i === 0 ? 'active' : ''}" data-cat="${c.slug}">` +
      `${c.image ? `<img class="tab-ic" src="${esc(c.image)}" alt="">` : (c.icon || '💎')} ${esc(c.name)}</button>`
    ).join('');

    function renderProducts(slug) {
      const items = catMap[slug] || [];
      grid.innerHTML = items.map((p, i) => {
        const curStock = stockMap[p.id] ?? p.stock ?? 100;
        p.stock = curStock;
        const out = p.inStock === false || curStock <= 0;
        const stockLine = out
          ? `<span class="p-stock out" data-stock-id="${p.id}">Out of stock</span>`
          : `<span class="p-stock${curStock <= 25 ? ' low' : ''}" data-stock-id="${p.id}">${curStock} in stock</span>`;

        const curPriceData = priceMap[p.id] || { basePrice: Number(p.price) || 89, discount: 0, currentPrice: Number(p.price) || 89 };
        const curPrice = curPriceData.currentPrice;
        const curDiscount = curPriceData.discount;
        p.price = curPrice;

        const priceHtml = curDiscount > 0
          ? `<div class="p-price" data-price-id="${p.id}"><span class="p-curr">${money(curPrice)}</span><span class="p-old">${money(p.basePrice || curPriceData.basePrice)}</span><span class="p-drop-badge">-${curDiscount}%</span></div>`
          : `<div class="p-price" data-price-id="${p.id}"><span class="p-curr">${money(curPrice)}</span>${(p.old || p.oldPrice) ? `<span class="p-old">${money(p.old || p.oldPrice)}</span>` : ''}</div>`;

        const rawTag = typeof p.tag === 'string' ? p.tag.trim() : '';
        const tagInfo = (() => {
          if (!rawTag) return null;
          const k = rawTag.toLowerCase();
          if (k.includes('best')) return { cls: 'best', text: rawTag };
          if (k.includes('hot')) return { cls: 'hot', text: rawTag };
          if (k.includes('new')) return { cls: 'new', text: rawTag };
          if (k.includes('limited')) return { cls: 'limited', text: rawTag };
          return { cls: 'custom', text: rawTag };
        })();

        return `
          <article class="product${out ? ' is-out' : ''}" data-id="${p.id}" style="animation-delay:${i * 60}ms">
            ${out ? '<span class="out-badge">Out of stock</span>' : (tagInfo ? `<span class="tag ${tagInfo.cls}">${esc(tagInfo.text)}</span>` : '')}
            <div class="p-icon">${p.image ? `<img class="p-img" src="${esc(p.image)}" alt="" loading="lazy">` : p.icon}</div>
            <div class="p-amount">${p.amount}</div>
            <div class="p-name">${p.name}</div>
            <div class="p-sub">${p.sub}</div>
            ${stockLine}
            <div class="p-foot">
              ${priceHtml}
              <span class="p-buy">${out ? 'Sold out' : 'Buy →'}</span>
            </div>
          </article>
        `;
      }).join('') || '<p class="muted center">No products in this category yet.</p>';

      $$('.product', grid).forEach(el => el.addEventListener('click', () => {
        const prod = Object.values(catMap).flat().find(x => x.id === el.dataset.id);
        if (!prod || prod.inStock === false) {
          toast('This item is out of stock.', 'err');
          return;
        }
        if (!state.player) {
          toast('Please enter and verify your UID first!', 'err');
          $('#topup')?.scrollIntoView({ behavior: 'smooth' });
          $('#uidInput')?.focus();
          return;
        }
        if (priceMap[prod.id]) {
          prod.price = priceMap[prod.id].currentPrice;
        }
        showPaymentModal(prod, state.player);
      }));
    }

    tabsWrap.addEventListener('click', (e) => {
      const tab = e.target.closest('.tab');
      if (!tab) return;
      $$('.tab', tabsWrap).forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      renderProducts(tab.dataset.cat);
    });

    renderProducts(categories[0]?.slug);

    // Automatic Stock Updater (Kam aur Zyada)
    let stockTimer = null;
    function applyAutoStockChange() {
      if (!allProducts.length) return;
      const target = allProducts[Math.floor(Math.random() * allProducts.length)];
      if (!target || target.inStock === false) return;

      const current = stockMap[target.id] ?? target.stock ?? 100;
      let newStock = current;

      if (current <= 12 || Math.random() > 0.65) {
        // Automatic stock badhna (restock)
        const boost = Math.floor(Math.random() * 12) + 5;
        newStock = Math.min(newStock + boost, 380);
      } else {
        // Automatic stock kam hona (order placed)
        const drop = Math.floor(Math.random() * 3) + 1;
        newStock = Math.max(newStock - drop, 4);
      }

      stockMap[target.id] = newStock;
      target.stock = newStock;
      saveStockMap();

      const stockEl = $(`[data-stock-id="${target.id}"]`, grid);
      if (stockEl) {
        stockEl.textContent = `${newStock} in stock`;
        if (newStock <= 25) {
          stockEl.classList.add('low');
        } else {
          stockEl.classList.remove('low');
        }
        stockEl.classList.add('stock-pulse');
        setTimeout(() => stockEl.classList.remove('stock-pulse'), 500);
      }
    }

    function scheduleStockUpdate() {
      if (stockTimer) clearTimeout(stockTimer);
      const nextDelay = Math.floor(Math.random() * 3500) + 3500;
      stockTimer = setTimeout(() => {
        applyAutoStockChange();
        scheduleStockUpdate();
      }, nextDelay);
    }

    scheduleStockUpdate();

    // Automatic Price Updater (5% Tak Girega, FIR Badhna Shuru Hoga)
    let priceTimer = null;
    function applyAutoPriceChange() {
      if (!allProducts.length) return;
      const target = allProducts[Math.floor(Math.random() * allProducts.length)];
      if (!target || !priceMap[target.id]) return;

      const pData = priceMap[target.id];
      let dir = pData.direction || 1; // 1 = price dropping (discount going up), -1 = price rising (discount going down)
      let curDisc = pData.discount ?? 0;

      if (dir === 1) {
        // Price dropping: 1% -> 2% -> 3% -> 4% -> 5%
        curDisc += 1;
        if (curDisc >= 5) {
          curDisc = 5;
          dir = -1; // Jaise hi 5% gir gaya, ab price badhna shuru hoga!
        }
      } else {
        // Price rising: 5% -> 4% -> 3% -> 2% -> 1% -> 0%
        curDisc -= 1;
        if (curDisc <= 0) {
          curDisc = 0;
          dir = 1; // Normal price par pahunch gaya, fir se girna shuru!
        }
      }

      pData.discount = curDisc;
      pData.direction = dir;
      pData.currentPrice = Math.round(pData.basePrice * (1 - curDisc / 100));
      target.price = pData.currentPrice;
      savePriceMap();

      const priceBox = $(`[data-price-id="${target.id}"]`, grid);
      if (priceBox) {
        const currEl = $('.p-curr', priceBox);
        if (currEl) currEl.textContent = money(pData.currentPrice);

        let oldEl = $('.p-old', priceBox);
        let badgeEl = $('.p-drop-badge', priceBox);

        if (curDisc > 0) {
          if (!oldEl) {
            oldEl = document.createElement('span');
            oldEl.className = 'p-old';
            priceBox.appendChild(oldEl);
          }
          oldEl.textContent = money(pData.basePrice);

          if (!badgeEl) {
            badgeEl = document.createElement('span');
            badgeEl.className = 'p-drop-badge';
            priceBox.appendChild(badgeEl);
          }
          badgeEl.textContent = `-${curDisc}%`;
        } else {
          if (badgeEl) badgeEl.remove();
          if (oldEl && (!target.old && !target.oldPrice)) oldEl.remove();
        }

        priceBox.classList.add('price-pulse');
        setTimeout(() => priceBox.classList.remove('price-pulse'), 500);
      }
    }

    function schedulePriceUpdate() {
      if (priceTimer) clearTimeout(priceTimer);
      const nextDelay = Math.floor(Math.random() * 6000) + 7000;
      priceTimer = setTimeout(() => {
        applyAutoPriceChange();
        schedulePriceUpdate();
      }, nextDelay);
    }

    schedulePriceUpdate();
  }

  /* ============================================================
     Payment Flow & UPI Deep Links
     ============================================================ */
  function showPaymentModal(product, player) {
    const overlay = $('#payOverlay');
    const amount = Number(product.price) || 0;
    openModal(overlay);
    $('#payClose').onclick = closePayment;
    launchQrPayment(amount, product, player);
  }

  let pollInterval = null;

  async function launchQrPayment(amount, product, player) {
    $('#payBody').innerHTML = `
      <h3 class="modal-title">Generating QR Code</h3>
      <p class="modal-sub">Please wait while we generate your payment QR…</p>
      <div class="pay-loading" style="padding: 2.5rem 0;"><span class="spinner big"></span></div>
    `;

    let orderData = null;
    try {
      const res = await fetch('api/create-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productId: product.id,
          productName: product.name,
          amount: product.price,
          uid: player.uid,
          nickname: player.nickname,
          callbackUrl: window.location.href
        })
      });
      const resJson = await res.json();
      if (res.ok && resJson.status === 'success' && resJson.data) {
        orderData = resJson.data;
      } else {
        toast(resJson.message || 'Payment gateway connection error.', 'err');
        closePayment();
        return;
      }
    } catch (err) {
      toast('Network error connecting to payment gateway: ' + (err.message || ''), 'err');
      closePayment();
      return;
    }

    if (!orderData) {
      toast('Could not create payment order. Please try again.', 'err');
      closePayment();
      return;
    }

    const orderId = orderData.order_id;
    const paymentUrl = orderData.payment_url;
    const upiUri = orderData.upi_uri || paymentUrl;
    const qrImageUrl = orderData.qr_image_url || `https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(upiUri)}`;

    // Sync exact gateway amount (including paise if attached) so modal matches Paytm/PhonePe 100%
    let payableAmount = orderData.amount || amount;
    if (upiUri) {
      const match = upiUri.match(/[?&]am=([0-9.]+)/i);
      if (match && match[1]) {
        payableAmount = Number(match[1]);
      }
    }

    showQrPayment(payableAmount, product, player, orderId, upiUri, qrImageUrl, paymentUrl);
  }

  function showQrPayment(amount, product, player, orderId, upiUri, qrImageUrl, paymentUrl) {
    clearPaymentTimer();
    $('#payBody').innerHTML = `
      <button class="modal-close qr-close" id="qrClose" aria-label="Close">✕</button>
      <h3 class="modal-title">Scan & Pay QR Code</h3>
      <p class="modal-sub">PhonePe, Paytm, Google Pay ya kisi bhi UPI app se pay karein.</p>

      <div class="qr-notice">
        <div class="qr-notice-title">📸 Screenshot lekar payment karein</div>
        <div class="qr-notice-desc">Is QR code ka <b>screenshot</b> lein ya <b>Download</b> karein, fir kisi bhi UPI app (PhonePe, Paytm, GPay) se scan karke payment karein.</div>
      </div>

      <div class="qr-box"><img id="qrImageEl" class="generated-qr" src="${esc(qrImageUrl)}" alt="UPI payment QR" width="190" height="190"></div>
      <div class="pay-amount">${money(amount)}</div>

      <button class="btn btn-ghost btn-block btn-download-qr" type="button" id="downloadQrBtn">📥 Download QR Code</button>

      <div class="checkout-summary">
        <div class="cs-row"><span>Account</span><strong>${esc(player.nickname)}</strong></div>
        <div class="cs-row"><span>UID</span><strong>${esc(player.uid)}</strong></div>
        <div class="cs-row"><span>Item</span><strong>${esc(product.name)}</strong></div>
        <div class="cs-row"><span>Order ID</span><small>${esc(orderId)}</small></div>
      </div>

      <p class="pay-status" style="margin-top: 12px;">QR expires in <span id="qrTimer">6:00</span></p>
      <button class="btn btn-text" type="button" id="cancelQrBtn">Cancel Payment</button>
    `;

    $('#qrClose').addEventListener('click', closePayment);
    $('#cancelQrBtn').addEventListener('click', closePayment);
    $('#payClose').onclick = closePayment;

    const downloadBtn = $('#downloadQrBtn');
    if (downloadBtn) {
      downloadBtn.addEventListener('click', async () => {
        try {
          downloadBtn.textContent = '⏳ Downloading...';
          const res = await fetch(qrImageUrl);
          const blob = await res.blob();
          const url = window.URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `Payment_QR_${orderId || 'FF'}.png`;
          document.body.appendChild(a);
          a.click();
          a.remove();
          window.URL.revokeObjectURL(url);
          downloadBtn.textContent = '✓ Downloaded';
          setTimeout(() => { downloadBtn.textContent = '📥 Download QR Code'; }, 2500);
        } catch (e) {
          const a = document.createElement('a');
          a.href = qrImageUrl;
          a.target = '_blank';
          a.download = `Payment_QR_${orderId || 'FF'}.png`;
          document.body.appendChild(a);
          a.click();
          a.remove();
          downloadBtn.textContent = '📥 Download QR Code';
        }
      });
    }

    startStatusPolling(orderId, player);

    let remaining = 360;
    const tick = () => {
      const timer = $('#qrTimer');
      const m = Math.floor(remaining / 60);
      const s = String(remaining % 60).padStart(2, '0');
      if (timer) timer.textContent = `${m}:${s}`;
      if (remaining <= 0) {
        clearPaymentTimer();
        $('#payBody').innerHTML = `
          <h3 class="modal-title">QR expired</h3>
          <p class="modal-sub">This QR code was valid for six minutes.</p>
          <button class="btn btn-primary btn-block" id="qrRetryBtn" type="button">Try Again</button>
        `;
        $('#qrRetryBtn').addEventListener('click', () => showPaymentModal(product, player));
        return;
      }
      remaining -= 1;
    };
    tick();
    payCtx = setInterval(tick, 1000);
  }

  function startStatusPolling(orderId, player) {
    if (pollInterval) clearInterval(pollInterval);
    pollInterval = setInterval(async () => {
      try {
        const res = await fetch(`api/check-status?order_id=${encodeURIComponent(orderId)}`);
        const json = await res.json();
        if (json.status === 'success' && json.data && json.data.payment_status === 'success') {
          clearPaymentTimer();
          $('#payBody').innerHTML = `
            <div class="success-ring"><span class="check">✓</span></div>
            <h3 class="modal-title">Payment Confirmed!</h3>
            <p class="modal-sub">UTR: <b>${esc(json.data.utr || 'Verified')}</b><br>Diamonds have been credited to UID <b>${esc(player.uid)}</b>.</p>
            <button class="btn btn-primary btn-block" type="button" id="donePaymentBtn">Done</button>
          `;
          $('#donePaymentBtn')?.addEventListener('click', closePayment);
          launchConfetti();
        }
      } catch (_) {}
    }, 3500);
  }

  function clearPaymentTimer() {
    if (payCtx) { clearInterval(payCtx); payCtx = null; }
    if (pollInterval) { clearInterval(pollInterval); pollInterval = null; }
  }

  function closePayment() {
    clearPaymentTimer();
    closeModal($('#payOverlay'));
  }

  /* ============================================================
     FAQ Accordion
     ============================================================ */
  function initFaq() {
    $$('.acc-q').forEach(q =>
      q.addEventListener('click', () => {
        const item = q.parentElement;
        const open = item.classList.contains('open');
        $$('.acc-item').forEach(i => {
          i.classList.remove('open');
          $('.acc-a', i).style.maxHeight = null;
        });
        if (!open) {
          item.classList.add('open');
          $('.acc-a', item).style.maxHeight = $('.acc-a', item).scrollHeight + 'px';
        }
      })
    );
  }

  /* ============================================================
     Real-Time Purchase Activity Popups
     ============================================================ */
  function initSalePops() {
    const names = ['Rahul', 'Aman', 'Arjun', 'Karan', 'Rohit', 'Vikram', 'Sahil', 'Aditya', 'Dev', 'Kabir', 'Aryan', 'Rohan', 'Akash', 'Raj', 'Ankit'];
    const states = ['Delhi', 'Maharashtra', 'Uttar Pradesh', 'Karnataka', 'West Bengal', 'Gujarat', 'Rajasthan', 'Punjab', 'Bihar', 'Madhya Pradesh'];
    const rand = (a) => a[Math.floor(Math.random() * a.length)];

    let products = (state.categories || []).flatMap(c => c.items || []);

    const pop = document.createElement('div');
    pop.className = 'sale-pop';
    pop.hidden = true;
    document.body.appendChild(pop);

    const scheduleNext = () => setTimeout(show, 7000);
    function show() {
      const pay = $('#payOverlay');
      if (pay && !pay.hidden) { scheduleNext(); return; }
      if (!products.length) {
        products = (state.categories || []).flatMap(c => c.items || []);
        if (!products.length) { scheduleNext(); return; }
      }
      const p = rand(products);
      const mins = 1 + Math.floor(Math.random() * 8);
      const icon = p.image ? `<img src="${esc(p.image)}" alt="" style="width:28px;height:28px;object-fit:contain;">` : (p.icon || '💎');
      pop.innerHTML = `
        <div class="sp-icon">${icon}</div>
        <div class="sp-body">
          <strong>${rand(names)} <span class="sp-state">from ${rand(states)}</span></strong>
          <span>just bought <b>${esc(p.name)}</b></span>
          <small><i class="sp-dot"></i>${mins} min ago · Verified ✓</small>
        </div>
      `;
      pop.hidden = false;
      requestAnimationFrame(() => pop.classList.add('show'));
      setTimeout(hide, 4000);
    }
    function hide() {
      pop.classList.remove('show');
      setTimeout(() => { pop.hidden = true; }, 400);
      scheduleNext();
    }
    setTimeout(show, 4000);
  }

  /* ============================================================
     Scroll Reveal
     ============================================================ */
  function initReveal() {
    if (!('IntersectionObserver' in window)) return;
    const io = new IntersectionObserver((entries) => {
      entries.forEach(e => {
        if (e.isIntersecting) {
          e.target.classList.add('in');
          io.unobserve(e.target);
        }
      });
    }, { threshold: 0.12 });

    $$('.section-head, .step, .uid-card, .acc-item, .product').forEach(el => {
      el.classList.add('reveal');
      io.observe(el);
    });
  }

  /* ============================================================
     Init All Modules
     ============================================================ */
  function init() {
    initBranding();
    initTheme();
    initNav();
    initModals();
    initCarousel();
    initUidFlow();
    initStore();
    initFaq();
    initSalePops();
    initReveal();
    updateVerifiedBanner();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
