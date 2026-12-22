  'use strict';

  // ================================================
  // FIREBASE CONFIGURATION
  // ================================================

  import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';

  import {
    getAuth,
    signInWithEmailAndPassword,
    onAuthStateChanged,
    signOut,
    EmailAuthProvider,
  reauthenticateWithCredential,
  } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';

  import {
    getFirestore,
    collection,
    addDoc,
    getDocs,
    doc,
    setDoc,
      updateDoc,
    deleteDoc,
    writeBatch,
    onSnapshot,
    query,
    orderBy,
    serverTimestamp,
    runTransaction,
  } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';

  const firebaseConfig = {
    apiKey: 'AIzaSyCypc12rwvptrmaYYWnuTML7aFwP3_EUq0',
    authDomain: 'premiumekran.firebaseapp.com',
    projectId: 'premiumekran',
    storageBucket: 'premiumekran.firebasestorage.app',
    messagingSenderId: '535445955494',
    appId: '1:535445955494:web:8ec6c4695947a66994a567',
    measurementId: 'G-1HYEEQKXWW',
  };

  const app = initializeApp(firebaseConfig);
  const auth = getAuth(app);
  const db = getFirestore(app);

  // Firebase Authentication → Users → UID
  const ADMIN_UID = 'YB8P6SFvvGavEKMlbACeDxFHAds1';

  // ================================================
  // GLOBAL STATE
  // ================================================

  let products = [];
  let cart = [];
  let orders = [];
  let loans = [];

  let currentUser = null;
  let isAdmin = false;

  let latestOrderText = '';

  let unsubscribeProducts = null;
  let unsubscribeOrders = null;
  let unsubscribeLoans = null;

  let toastTimer = null;

  const $ = (selector) => document.querySelector(selector);

  // ================================================
  // ADMIN NAVIGATION
  // ================================================

  function initAdminNavigation() {
    const nav = $('#adminNav');

    if (!nav) return;

    ensureSettingsUI();

    if (nav.dataset.ready === 'true') return;

    nav.dataset.ready = 'true';

    nav.addEventListener('click', async (event) => {
      const button = event.target.closest('[data-admin-tab]');

      if (!button) return;

      const pageName = button.dataset.adminTab;

      if (pageName === 'settings') {
        const unlocked = await unlockSettings();

        if (!unlocked) {
          openAdminPage('home');
          return;
        }
      }

      document.querySelectorAll('[data-admin-tab]').forEach((item) => {
        item.classList.toggle('active', item === button);
      });

      document.querySelectorAll('[data-admin-page]').forEach((page) => {
        page.classList.toggle(
          'active',
          page.dataset.adminPage === pageName,
        );
      });

      if (pageName === 'products') {
        renderAdmin();
      }

      if (pageName === 'loans') {
        renderLoans();
        renderLoanProducts();
      }

      if (pageName === 'settings') {
        renderSettings();
      }
    });
  }

  function openAdminPage(pageName) {
    const button = document.querySelector(`[data-admin-tab="${pageName}"]`);

    button?.click();
  }

  const productCollection = collection(db, 'products');
  const orderCollection = collection(db, 'orders');
  const loanCollection = collection(db, 'loans');
  const DEFAULT_IMAGE = 'https://placehold.co/600x400?text=TOP+MARKET';

  // ================================================
  // ================================================
  // TOP MARKET — SETTINGS
  // ================================================

  let settingsUnlocked = false;

  function ensureSettingsUI() {
    const nav = $('#adminNav');
    const dashboard = $('#adminDashboard');

    if (!nav || !dashboard) return;

    // Sozlamalar tugmasi
  // Sozlamalar tugmasi
  if (!nav.querySelector('[data-admin-tab="settings"]')) {
    const button = document.createElement('button');

    button.type = 'button';
    button.dataset.adminTab = 'settings';
    button.className = 'settings-nav-button';
    button.innerHTML = `
      <span class="settings-nav-icon">⚙️</span>
      <span>Sozlamalar</span>
    `;

    nav.appendChild(button);
  }

    // Sozlamalar sahifasi
    if (!dashboard.querySelector('[data-admin-page="settings"]')) {
      const page = document.createElement('section');

      page.dataset.adminPage = 'settings';
      page.className = 'admin-page';

      page.innerHTML = `
        <div style="
          padding:20px;
          border-radius:16px;
          background:#14243b;
          color:#fff;
        ">
          <h2 style="margin-top:0;">⚙️ Sozlamalar</h2>

          <p style="color:#a9bad2;">
            TOP MARKET boshqaruv sozlamalari
          </p>

          <div id="settingsContent">
            <p>Sozlamalar yuklanmoqda...</p>
          </div>
        </div>
      `;

      dashboard.appendChild(page);
    }
  }

  async function unlockSettings() {
    if (!isAdmin || !currentUser || !currentUser.email) {
      showToast('Admin sifatida tizimga kiring.');
      return false;
    }

    if (settingsUnlocked) {
      renderSettings();
      return true;
    }

    const password = prompt(
      'Sozlamalarni ochish uchun admin Firebase parolini kiriting:',
    );

    if (password === null || !password) {
      showToast('Parol kiritilmadi.');
      return false;
    }

    try {
      const credential = EmailAuthProvider.credential(
        currentUser.email,
        password,
      );

      await reauthenticateWithCredential(currentUser, credential);

      settingsUnlocked = true;

      renderSettings();

      showToast('Sozlamalar ochildi.');

      return true;
    } catch (error) {
      console.error(error);

      showToast('Parol noto‘g‘ri yoki qayta tekshirish amalga oshmadi.');

      return false;
    }
  }

  function renderSettings() {
    const content = $('#settingsContent');

    if (!content) return;

    if (!isAdmin || !settingsUnlocked) {
      content.innerHTML = `
        <p>Sozlamalarni ochish uchun parolni tasdiqlang.</p>
        <button type="button" id="unlockSettingsButton">
          🔐 Parol bilan ochish
        </button>
      `;
  $('#unlockSettingsButton')?.addEventListener('click', async () => {
    await unlockSettings();
  });
      return;
    }

    const closedLoans = loans.filter((loan) => {
      return (
        loan.status === 'Qaytarildi' ||
        getLoanAmounts(loan).remaining <= 0
      );
    });

  content.innerHTML = `
    <div class="settings-wrapper">

      <div class="settings-header">
        <div>
          <span class="settings-eyebrow">TOP MARKET / ADMIN</span>
          <h2>⚙️ Sozlamalar</h2>
          <p>Do‘kon ma’lumotlari va xavfsizlik boshqaruvi</p>
        </div>
        <div class="settings-header-icon">⚙️</div>
      </div>

      <div class="settings-grid">

        <!-- YOPILGAN QARZLAR -->
        <section class="settings-card">
          <div class="settings-card-top">
            <div class="settings-icon purple">📒</div>
            <span class="settings-tag purple-tag">QARZLAR</span>
          </div>

          <h3>Yopilgan qarzlar tarixi</h3>
          <p class="settings-description">
            To‘liq to‘langan yoki mahsuloti qaytarilgan qarzlar tarixi.
          </p>

          <div class="settings-stat">
            <div>
              <span class="settings-stat-label">Yopilgan qarzlar</span>
              <strong>${closedLoans.length}</strong>
            </div>
            <span class="settings-stat-icon">📊</span>
          </div>

          <button
            type="button"
            id="clearClosedLoansButton"
            class="settings-button danger-button"
            ${closedLoans.length ? '' : 'disabled'}
          >
            <span>🗑</span>
            Qarzlar tarixini tozalash
          </button>
        </section>

        <!-- BUYURTMALAR -->
        <section class="settings-card">
          <div class="settings-card-top">
            <div class="settings-icon blue">🛒</div>
            <span class="settings-tag blue-tag">BUYURTMALAR</span>
          </div>

          <h3>Buyurtmalar tarixi</h3>
          <p class="settings-description">
            Tasdiqlangan va bekor qilingan buyurtmalarni boshqarish.
          </p>

          <div class="settings-stat">
            <div>
              <span class="settings-stat-label">Yakunlangan buyurtmalar</span>
              <strong>
                ${orders.filter(order =>
                  ['tasdiqlandi', 'bekor qilindi'].includes(
                    String(order.status || '').trim().toLowerCase()
                  )
                ).length}
              </strong>
            </div>
            <span class="settings-stat-icon">📦</span>
          </div>

          <div class="settings-info">
            <span>ℹ️</span>
            Yangi va Jarayonda buyurtmalar saqlanib qoladi.
          </div>

          <button
            type="button"
            id="clearCompletedOrdersBtn"
            class="settings-button danger-button"
          >
            <span>🗑</span>
            Buyurtmalar tarixini tozalash
          </button>
        </section>

        <!-- XAVFSIZLIK -->
        <section class="settings-card security-card">
          <div class="settings-card-top">
            <div class="settings-icon green">🔐</div>
            <span class="settings-tag green-tag">HIMOYA</span>
          </div>

          <h3>Xavfsizlik</h3>
          <p class="settings-description">
            Admin sozlamalarini ruxsatsiz foydalanishdan himoyalash.
          </p>

          <div class="security-status">
            <span class="security-status-dot"></span>
            <span>Sozlamalar ochiq</span>
          </div>

          <button
            type="button"
            id="lockSettingsButton"
            class="settings-button lock-button"
          >
            <span>🔒</span>
            Sozlamalarni qulflash
          </button>
        </section>

      </div>

      <div class="settings-footer">
        <span>🛡️</span>
        <p>TOP MARKET Admin Panel — Xavfsiz boshqaruv tizimi</p>
      </div>

    </div>
  `;


  $('#clearClosedLoansButton')?.addEventListener(
    'click',
    clearClosedLoanHistory
  );

  $('#clearCompletedOrdersBtn')?.addEventListener(
    'click',
    clearCompletedOrdersHistory
  );

  $('#lockSettingsButton')?.addEventListener('click', () => {
    settingsUnlocked = false;
    renderSettings();
    showToast('Sozlamalar qulflandi.');
  });
  }

  async function clearClosedLoanHistory() {
    if (!isAdmin || !currentUser || !settingsUnlocked) {
      showToast('Sozlamalarga ruxsat yo‘q.');
      return;
    }

    // Faqat yopilgan qarzlar tanlanadi.
    const closedLoans = loans.filter((loan) => {
      return (
        loan.status === 'Qaytarildi' ||
        getLoanAmounts(loan).remaining <= 0
      );
    });

    if (!closedLoans.length) {
      showToast('Tozalanadigan yopilgan qarzlar yo‘q.');
      return;
    }

    const confirmed = confirm(
      `${closedLoans.length} ta yopilgan qarz tarixi o‘chirilsinmi?\n\n` +
      'Ochiq qarzlar va mahsulotlar ombori o‘zgarmaydi. Bu amalni ortga qaytarib bo‘lmaydi.',
    );

    if (!confirmed) return;

    const button = $('#clearClosedLoansButton');

    if (button) {
      button.disabled = true;
      button.textContent = 'Tozalanmoqda...';
    }

    try {
      // Firestore batch limiti 500 ta yozuv.
      // 450 tadan bo‘lib o‘chiramiz.
      for (let i = 0; i < closedLoans.length; i += 450) {
        const chunk = closedLoans.slice(i, i + 450);

        const batch = writeBatch(db);

        chunk.forEach((loan) => {
          batch.delete(doc(db, 'loans', loan.id));
        });

        await batch.commit();
      }

      showToast(`${closedLoans.length} ta yopilgan qarz tarixi tozalandi.`);

      // Listener yangilanishini kutmasdan interfeysni yangilash.
      loans = loans.filter((loan) => {
        return !closedLoans.some((closed) => closed.id === loan.id);
      });

      renderLoans();
      renderSettings();
      updateHomeDashboard();

    } catch (error) {
      console.error(error);
      showError(error, 'Qarzlar tarixini tozalab bo‘lmadi.');
    } finally {
      if ($('#clearClosedLoansButton')) {
        $('#clearClosedLoansButton').disabled = false;
      }
    }
  }async function clearCompletedOrdersHistory() {
    if (!isAdmin || !currentUser || !settingsUnlocked) {
      showToast('Sozlamalarga ruxsat yo‘q.');
      return;
    }

    // Faqat yakunlangan buyurtmalar
    const completedOrders = orders.filter((order) => {
      const status = String(order.status || '').trim().toLowerCase();

      return ['tasdiqlandi', 'bekor qilindi'].includes(status);
    });

    if (!completedOrders.length) {
      showToast('Yakunlangan buyurtmalar mavjud emas.');
      return;
    }

    const confirmed = confirm(
      `${completedOrders.length} ta yakunlangan buyurtma o‘chirilsinmi?\n\n` +
      'Tasdiqlangan va bekor qilingan buyurtmalar o‘chadi.\n' +
      'Yangi va Jarayonda buyurtmalar saqlanadi.\n\n' +
      'Bu amalni ortga qaytarib bo‘lmaydi!'
    );

    if (!confirmed) return;

    const button = $('#clearCompletedOrdersBtn');

    if (button) {
      button.disabled = true;
      button.textContent = 'Tozalanmoqda...';
    }

    try {
      for (let i = 0; i < completedOrders.length; i += 450) {
        const batch = writeBatch(db);
        const chunk = completedOrders.slice(i, i + 450);

        chunk.forEach((order) => {
          batch.delete(doc(db, 'orders', order.id));
        });

        await batch.commit();
      }

      const deletedIds = new Set(completedOrders.map(order => order.id));

      orders = orders.filter(order => !deletedIds.has(order.id));

      renderAdmin();
      renderSettings();
      updateHomeDashboard();

      showToast(`${completedOrders.length} ta buyurtma tarixi tozalandi!`);

    } catch (error) {
      console.error(error);
      showError(error, 'Buyurtmalar tarixini tozalab bo‘lmadi.');
    } finally {
      const currentButton = $('#clearCompletedOrdersBtn');

      if (currentButton) {
        currentButton.disabled = false;
        currentButton.textContent = '🗑 Buyurtmalar tarixini tozalash';
      }
    }
  }
  // INVENTORY / ADMIN UI
  // ================================================

  function getStock(product) {
    return Math.max(0, Math.floor(Number(product?.stock ?? 0) || 0));
  }

  function ensureInventoryAdminUI() {
    const form = $('#productForm');
    const submit = $('#productSubmit');

    if (form && submit && !$('#productStock')) {
      const stockField = document.createElement('label');

      stockField.className = 'form-group inventory-field';

      stockField.innerHTML = `
        <span>Ombordagi mahsulot soni</span>

        <input
          id="productStock"
          name="stock"
          type="number"
          min="0"
          step="1"
          value="0"
          required
          placeholder="Masalan: 25"
        >

        <small>
          Nechta dona mahsulot borligini kiriting.
        </small>
      `;

      submit.parentNode.insertBefore(stockField, submit);

      const totalBox = document.createElement('div');

      totalBox.id = 'productStockValue';
      totalBox.className = 'form-note';

      totalBox.style.cssText =
        'margin:8px 0;padding:12px;border-radius:10px;background:rgba(20,160,110,.10);';

      totalBox.textContent = 'Ombordagi jami qiymat: 0 so‘m';

      stockField.insertAdjacentElement('afterend', totalBox);
    }

    const dashboard = $('#adminDashboard');
    const productList = $('#adminProductList');

    if (dashboard && productList && !$('#inventoryStats')) {
      const stats = document.createElement('div');

      stats.id = 'inventoryStats';

      stats.style.cssText =
        'display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin:14px 0;';

      stats.innerHTML = `
        <div class="admin-product">
          <div>
            <small>Jami mahsulot turi</small>
            <b id="statProductTypes">0</b>
          </div>
        </div>

        <div class="admin-product">
          <div>
            <small>Ombordagi jami dona</small>
            <b id="statStockTotal">0</b>
          </div>
        </div>

        <div class="admin-product">
          <div>
            <small>Ombor qiymati</small>
            <b id="statStockValue">0 so‘m</b>
          </div>
        </div>
      `;

      productList.parentNode.insertBefore(stats, productList);
    }
  }

  function updateStockValuePreview() {
    const priceInput = $('#productPrice');
    const stockInput = $('#productStock');
    const preview = $('#productStockValue');

    if (!priceInput || !stockInput || !preview) return;

    const price = Math.max(0, Number(priceInput.value) || 0);

    const stock = Math.max(0, Math.floor(Number(stockInput.value) || 0));

    preview.textContent = `Ombordagi jami qiymat: ${formatPrice(price * stock)} (${stock} dona × ${formatPrice(price)})`;
  }

  ensureInventoryAdminUI();

  // ================================================
  // HELPER FUNCTIONS
  // ================================================

  function escapeHTML(value) {
    return String(value ?? '').replace(
      /[&<>"']/g,
      (char) =>
        ({
          '&': '&amp;',
          '<': '&lt;',
          '>': '&gt;',
          '"': '&quot;',
          "'": '&#039;',
        })[char],
    );
  }

  function safeURL(value) {
    try {
      const url = new URL(value);

      return ['https:', 'http:'].includes(url.protocol) ? url.href : '';
    } catch {
      return '';
    }
  }

  function formatPrice(price) {
    return Number(price || 0).toLocaleString('uz-UZ') + ' so‘m';
  }
  function showToast(message) {
    const toast = $('#toast');

    if (!toast) {
      console.log(message);
      return;
    }

    toast.textContent = message;
    toast.classList.add('show');

    clearTimeout(toastTimer);

    toastTimer = setTimeout(() => {
      toast.classList.remove('show');
    }, 3000);
  }

  function openModal(id) {
    document.getElementById(id).classList.add('show');
  }

  function closeModal(id) {
    document.getElementById(id).classList.remove('show');
  }

  function makeId() {
    return 'product_' + Date.now();
  }

  function showError(error, fallback = 'Xatolik yuz berdi.') {
    console.error(error);

    const messages = {
      'permission-denied':
        'Ruxsat berilmagan. Firebase Rules sozlamalarini tekshiring.',

      unavailable: 'Internet yoki Firebase serverida vaqtinchalik muammo.',

      unauthenticated: 'Avval admin sifatida tizimga kiring.',
    };

    showToast(messages[error?.code?.split('/').pop()] || fallback);
  }

  // ================================================
  // FIREBASE PRODUCTS — REALTIME
  // ================================================
  function startProductsListener() {
    if (unsubscribeProducts) {
      unsubscribeProducts();
    }

    const q = query(productCollection, orderBy('createdAt', 'desc'));

    unsubscribeProducts = onSnapshot(
      q,
      (snapshot) => {
        products = snapshot.docs.map((item) => ({
          id: item.id,
          ...item.data(),
        }));
  renderProductNameSuggestions();
        renderProducts();
        updateHomeDashboard();

        if (isAdmin) {
          renderAdmin();
          renderLoanProducts();
        }
      },
      (error) => {
        showError(error, 'Mahsulotlarni yuklashda xatolik.');
      },
    );
  }

  // ================================================
  // PRODUCT RENDER
  // ================================================
  let activeCategory = 'Barchasi';

  function renderProducts() {
    const searchInput = $('#searchInput');
    const productGrid = $('#productGrid');
    const heroCount = $('#heroProductCount');
    const emptyState = $('#emptyState');

    if (!productGrid) return;

    const queryText = (searchInput?.value || '').trim().toLowerCase();

    const filtered = products.filter((product) => {
      const categoryMatch =
        activeCategory === 'Barchasi' || product.category === activeCategory;

      const searchable = [product.name, product.category, product.description]
        .join(' ')
        .toLowerCase();

      return categoryMatch && searchable.includes(queryText);
    });

    if (heroCount) {
      heroCount.textContent = products.length;
    }

    productGrid.innerHTML = filtered
      .map((product) => {
        const stock = getStock(product);

        const image = safeURL(product.image) || DEFAULT_IMAGE;

        const imageHTML = `
        <img
          src="${escapeHTML(image)}"
          alt="${escapeHTML(product.name || 'TOP MARKET')}"
          loading="lazy"
          onerror="this.onerror=null;this.src='${DEFAULT_IMAGE}'"
        >
      `;

        return `
        <article class="product-card">

          <div class="product-image">
            ${imageHTML}

            <span class="product-category">
              ${escapeHTML(product.category || 'Boshqa')}
            </span>
          </div>

          <div class="product-info">

            <h3>${escapeHTML(product.name)}</h3>

            <p>
              ${escapeHTML(product.description || 'Raqamli mahsulot.')}
            </p>

            <small class="product-stock">
              ${stock > 0 ? `Mavjud: ${stock} dona` : 'Sotuvda mavjud emas'}
            </small>

            <div class="product-bottom">

              <span class="product-price">
                ${formatPrice(product.price)}
              </span>

              <button
                class="add-btn"
                data-add="${escapeHTML(product.id)}"
                ${stock <= 0 ? 'disabled' : ''}
              >
                ${stock > 0 ? '+ Savatchaga' : 'Mavjud emas'}
              </button>

            </div>
          </div>
        </article>
      `;
      })
      .join('');

    if (emptyState) {
      emptyState.classList.toggle('hidden', filtered.length > 0);
    }
  }
  // ================================================
  // CATEGORY AND SEARCH
  // ================================================

  $('#categories').addEventListener('click', (event) => {
    const button = event.target.closest('[data-category]');

    if (!button) return;

    activeCategory = button.dataset.category;

    document.querySelectorAll('.category').forEach((item) => {
      item.classList.toggle('active', item === button);
    });

    renderProducts();
  });

  $('#searchInput').addEventListener('input', renderProducts);

  // ================================================
  // CART
  // ================================================

  function saveCart() {
    try {
      localStorage.setItem('topmarket_cart_v2', JSON.stringify(cart));
    } catch (error) {
      console.error('Savatchani saqlab bo‘lmadi:', error);
    }
  }

  function loadCart() {
    try {
      const saved = JSON.parse(localStorage.getItem('topmarket_cart_v2') || '[]');

      cart = Array.isArray(saved) ? saved : [];
    } catch {
      cart = [];
    }
  }

  function getCartProducts() {
    return cart
      .map((item) => {
        const product = products.find((p) => p.id === item.id);

        if (!product) return null;

        return {
          ...product,
          quantity: Math.max(1, Number(item.quantity) || 1),
        };
      })
      .filter(Boolean);
  }

  function renderCart() {
    const items = getCartProducts();

    const count = items.reduce((sum, item) => sum + item.quantity, 0);

    const total = items.reduce(
      (sum, item) => sum + Number(item.price) * item.quantity,
      0,
    );

    $('#cartCount').textContent = count;
    $('#cartTotal').textContent = formatPrice(total);

    $('#cartItems').innerHTML = items.length
      ? items
          .map(
            (item) => `
        <div class="cart-row">

          <div>
            <b>${escapeHTML(item.name)}</b>

            <small>
              ${formatPrice(item.price)} × ${item.quantity}
              = ${formatPrice(Number(item.price) * item.quantity)}
            </small>

            <small>
              Qoldiq: ${getStock(item)} dona
            </small>
          </div>

          <button data-remove="${escapeHTML(item.id)}">
            O‘chirish
          </button>

        </div>
      `,
          )
          .join('')
      : `<p class="form-note">Savatchangiz hozircha bo‘sh.</p>`;

    $('#checkoutOpen').disabled = items.length === 0;
  }

  $('#productGrid').addEventListener('click', (event) => {
    const button = event.target.closest('[data-add]');

    if (!button) return;

    const product = products.find((p) => p.id === button.dataset.add);

    if (!product) return;

    const stock = getStock(product);

    if (stock <= 0) {
      showToast('Bu mahsulot hozir mavjud emas.');
      return;
    }

    const existing = cart.find((item) => item.id === product.id);

    if (existing) {
      if (existing.quantity >= stock) {
        showToast('Omborda bundan ortiq mahsulot yo‘q.');
        return;
      }

      existing.quantity++;
    } else {
      cart.push({
        id: product.id,
        quantity: 1,
      });
    }

    saveCart();
    renderCart();

    showToast('Savatchaga qo‘shildi!');
  });

  $('#cartOpen').addEventListener('click', () => {
    renderCart();
    openModal('cartModal');
  });

  $('#cartItems').addEventListener('click', (event) => {
    const button = event.target.closest('[data-remove]');

    if (!button) return;

    cart = cart.filter((item) => item.id !== button.dataset.remove);

    saveCart();
    renderCart();
  });

  $('#checkoutOpen').addEventListener('click', () => {
    if (!getCartProducts().length) return;

    closeModal('cartModal');
    openModal('checkoutModal');
  });
  // ================================================
  // CREATE ORDER — FIRESTORE
  // ================================================

  $('#checkoutForm').addEventListener('submit', async (event) => {
    event.preventDefault();

    const items = getCartProducts();

    if (!items.length) {
      showToast('Savatcha bo‘sh!');
      return;
    }

    const form = event.currentTarget;

    const button = form.querySelector('button[type="submit"]');

    const data = new FormData(form);

    const name = String(data.get('name') || '').trim();

    const phone = String(data.get('phone') || '').trim();

    const note = String(data.get('note') || '').trim();

    if (!name || !phone) {
      showToast('Ism va telefon raqamini kiriting.');
      return;
    }

    const total = items.reduce(
      (sum, item) => sum + Number(item.price) * item.quantity,
      0,
    );

    const orderData = {
      name,
      phone,
      note,

      items: items.map((item) => ({
        productId: item.id,
        name: item.name,
        price: Number(item.price),
        quantity: item.quantity,
      })),

      total,
      status: 'Yangi',
      createdAt: serverTimestamp(),
    };

    button.disabled = true;
    button.textContent = 'Yuborilmoqda...';

  
  try {
    const orderRef = doc(orderCollection);

    // Faqat buyurtmani saqlaymiz, ombor soniga tegmaymiz.
    await setDoc(orderRef, orderData);

    latestOrderText = [
      'TOP MARKET — BUYURTMA',
      'Buyurtma raqami: ' + orderRef.id,
      'Ism: ' + name,
      'Telefon: ' + phone,
      '',
      ...items.map(
        (item) =>
          `${item.name} — ${item.quantity} dona — ${formatPrice(item.price * item.quantity)}`
      ),
      '',
      'Jami: ' + formatPrice(total),
      'Izoh: ' + (note || 'Yo‘q'),
    ].join('\n');

    cart = [];
    saveCart();
    renderCart();

    form.reset();
    closeModal('checkoutModal');

    $('#orderResultText').textContent =
      'Buyurtmangiz yuborildi. Admin tasdiqlashini kuting.';

    $('#orderSummary').value = latestOrderText;

    openModal('resultModal');

  } catch (error) {
    console.error(error);
    showToast(error.message || 'Buyurtmani yuborib bo‘lmadi.');
  } finally {
    button.disabled = false;
    button.textContent = 'Buyurtmani yuborish →';
  }

  });

  // ================================================
  // COPY ORDER
  // ================================================

  $('#copyOrder').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(latestOrderText);

      showToast('Buyurtma nusxalandi!');
    } catch {
      $('#orderSummary').select();

      document.execCommand('copy');

      showToast('Matn belgilandi. Nusxalashingiz mumkin.');
    }
  });

  // ================================================
  // MODAL CLOSE
  // ================================================

  document.querySelectorAll('[data-close]').forEach((button) => {
    button.addEventListener('click', () => {
      closeModal(button.dataset.close);
    });
  });

  document.querySelectorAll('.overlay').forEach((overlay) => {
    overlay.addEventListener('click', (event) => {
      if (event.target === overlay) {
        overlay.classList.remove('show');
      }
    });
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      document.querySelectorAll('.overlay.show').forEach((modal) => {
        modal.classList.remove('show');
      });
    }
  });

  // ================================================
  // ADMIN AUTHENTICATION
  // ================================================

  $('#adminOpen').addEventListener('click', () => {
    $('#adminPassword').value = '';

    $('#adminLogin').classList.toggle('hidden', isAdmin);

    $('#adminDashboard').classList.toggle('hidden', !isAdmin);

    if (isAdmin) {
      renderAdmin();
    }

    openModal('adminModal');
  });

  $('#adminLoginForm').addEventListener('submit', async (event) => {
    event.preventDefault();

    const email = $('#adminEmail').value.trim();
    const password = $('#adminPassword').value;

    const button = event.currentTarget.querySelector('button');

    button.disabled = true;
    button.textContent = 'Tekshirilmoqda...';

    try {
      const credential = await signInWithEmailAndPassword(auth, email, password);

      if (credential.user.uid !== ADMIN_UID) {
        await signOut(auth);

        showToast('Bu hisob admin sifatida ruxsat etilmagan.');

        return;
      }

      isAdmin = true;
      currentUser = credential.user;

      $('#adminLogin').classList.add('hidden');

      $('#adminDashboard').classList.remove('hidden');

      showToast('Admin panelga xush kelibsiz!');
    } catch (error) {
      console.error(error);

      const code = error.code || '';

      if (
        code.includes('invalid-credential') ||
        code.includes('wrong-password') ||
        code.includes('user-not-found')
      ) {
        showToast('Email yoki parol noto‘g‘ri.');
      } else if (code.includes('invalid-email')) {
        showToast('Email manzili noto‘g‘ri.');
      } else {
        showError(error, 'Admin tizimiga kirishda xatolik.');
      }
    } finally {
      button.disabled = false;
      button.textContent = 'Kirish →';
    }
  });

  $('#adminLogout').addEventListener('click', async () => {
    try {
      await signOut(auth);

      showToast('Admin hisobidan chiqildi.');
    } catch (error) {
      showError(error);
    }
  });// ================================================
// AUTH STATE — ADMIN
// ================================================

onAuthStateChanged(auth, (user) => {
  currentUser = user;
  isAdmin = Boolean(user && user.uid === ADMIN_UID);

  if (isAdmin) {
    $('#adminLogin')?.classList.add('hidden');
    $('#adminDashboard')?.classList.remove('hidden');

    initAdminNavigation();
    openAdminPage('home');

    ensureHomeDashboardUI();
    ensureLoanPaymentUI();

    // Admin ma'lumotlarini yuklash
    startOrdersListener();
    startLoansListener();

    renderAdmin();
    updateHomeDashboard();

  } else {
    $('#adminLogin')?.classList.remove('hidden');
    $('#adminDashboard')?.classList.add('hidden');

    // Listenerlarni to‘xtatish
    if (typeof unsubscribeOrders === 'function') {
      unsubscribeOrders();
      unsubscribeOrders = null;
    }

    if (typeof unsubscribeLoans === 'function') {
      unsubscribeLoans();
      unsubscribeLoans = null;
    }

    settingsUnlocked = false;

    orders = [];
    loans = [];

    renderLoans();
  }
});

  // ================================================
  // MAHSULOT NOMI — AVTOMATIK TAKLIFLAR
  // ================================================

  function ensureProductNameAutocomplete() {
    const nameInput = $('#productName');

    if (!nameInput || $('#productNameSuggestions')) return;

    const datalist = document.createElement('datalist');
    datalist.id = 'productNameSuggestions';

    nameInput.setAttribute('list', 'productNameSuggestions');
    nameInput.setAttribute(
      'placeholder',
      'Mahsulot nomini yozing...'
    );

    nameInput.insertAdjacentElement('afterend', datalist);

    const hint = document.createElement('small');
    hint.id = 'productNameHint';
    hint.style.cssText = `
      display:block;
      margin-top:7px;
      color:#64748b;
      font-size:12px;
    `;

    hint.textContent =
      'Yozishni boshlang — mavjud mahsulotlar taklif qilinadi.';

    datalist.insertAdjacentElement('afterend', hint);

    nameInput.addEventListener('input', renderProductNameSuggestions);
    nameInput.addEventListener('change', checkExistingProductName);
  }

  function renderProductNameSuggestions() {
    const input = $('#productName');
    const datalist = $('#productNameSuggestions');

    if (!input || !datalist) return;

    const search = input.value.trim().toLowerCase();

    datalist.innerHTML = '';

    if (search.length < 1) return;

    const matches = products
      .filter(product =>
        String(product.name || '').toLowerCase().includes(search)
      )
      .slice(0, 15);

    datalist.innerHTML = matches.map(product => {
      const option = document.createElement('option');

      option.value = product.name;

      option.label =
        `${product.category || 'Boshqa'} · ` +
        `${getStock(product)} dona · ${formatPrice(product.price)}`;

      return option.outerHTML;
    }).join('');
  }

  function checkExistingProductName() {
    const input = $('#productName');
    const hint = $('#productNameHint');

    if (!input || !hint) return;

    const name = input.value.trim().toLowerCase();

    const existing = products.find(product =>
      String(product.name || '').trim().toLowerCase() === name
    );

    if (existing && !$('#editProductId')?.value) {
      hint.textContent =
        `⚠️ Bu mahsulot bazada mavjud: ${existing.category || 'Boshqa'} · ` +
        `${getStock(existing)} dona · ${formatPrice(existing.price)}`;

      hint.style.color = '#d97706';
    } else {
      hint.textContent =
        'Yozishni boshlang — mavjud mahsulotlar taklif qilinadi.';

      hint.style.color = '#64748b';
    }
  }

  // Sahifa ochilganda qidiruvni tayyorlash
  ensureProductNameAutocomplete();
  // ================================================
  // EXISTING PRODUCT — AUTO LOAD FOR EDIT
  // ================================================

  function autoLoadExistingProduct() {
    const input = $('#productName');
    if (!input) return;

    const typedName = input.value.trim().toLocaleLowerCase();

    if (!typedName) return;

    const product = products.find(
      (p) => (p.name || '').trim().toLocaleLowerCase() === typedName
    );

    if (!product) return;

    // Mavjud mahsulot ID sini belgilaymiz
    $('#editProductId').value = product.id;

    // Ma'lumotlarni avtomatik yuklaymiz
    $('#productName').value = product.name || '';
    $('#productCategory').value = product.category || 'Boshqa';
    $('#productPrice').value = product.price || 0;
    $('#productDescription').value = product.description || '';

    if ($('#productStock')) {
      $('#productStock').value = getStock(product);
    }

    if ($('#productImage')) {
      $('#productImage').value =
        product.image === DEFAULT_IMAGE ? '' : product.image || '';
    }

    // Tahrirlash rejimiga o'tkazamiz
    $('#productFormTitle').textContent = 'Mavjud mahsulotni tahrirlash';
    $('#productSubmit').textContent = 'O‘zgarishlarni saqlash';
    $('#cancelEdit').classList.remove('hidden');

    updateStockValuePreview();

    showToast(`"${product.name}" mahsuloti yuklandi!`);
  }

  // Mahsulot tanlanganda avtomatik yuklash
  $('#productName')?.addEventListener(
    'change',
    autoLoadExistingProduct
  );
  // ================================================
  // ADMIN — PRODUCTS
  // ================================================

  function resetProductForm() {
    $('#productForm').reset();

    $('#editProductId').value = '';

    if ($('#productStock')) {
      $('#productStock').value = 0;
    }

    updateStockValuePreview();

    $('#productFormTitle').textContent = 'Yangi mahsulot qo‘shish';

    $('#productSubmit').textContent = 'Mahsulotni saqlash';

    $('#cancelEdit').classList.add('hidden');
  }

  $('#cancelEdit').addEventListener('click', resetProductForm);

  $('#productPrice')?.addEventListener('input', updateStockValuePreview);

  $('#productStock')?.addEventListener('input', updateStockValuePreview);

  $('#productForm').addEventListener('submit', async (event) => {
    event.preventDefault();

    if (!isAdmin || !currentUser) {
      showToast('Admin huquqi kerak.');
      return;
    }

    const button = $('#productSubmit');

    const fields = {
      id: $('#editProductId'),
      name: $('#productName'),
      category: $('#productCategory'),
      price: $('#productPrice'),
      stock: $('#productStock'),
      image: $('#productImage'),
      description: $('#productDescription'),
      file: $('#productFile'),
    };

    // Faqat zarur HTML elementlari tekshiriladi.
    const requiredFields = [
      'id',
      'name',
      'category',
      'price',
      'stock',
      'description',
    ];

    const missing = requiredFields.filter((key) => !fields[key]);

    if (!button || missing.length) {
      console.error('HTML elementlari topilmadi:', missing);
      showToast('HTML ID xatosi: ' + missing.join(', '));
      return;
    }

    const id = fields.id.value;
    const name = fields.name.value.trim();
    const category = fields.category.value;
    const price = Number(fields.price.value);
    const stock = Number(fields.stock.value);
    const imageRaw = fields.image?.value.trim() || '';
    const description = fields.description.value.trim();
    const fileRaw = fields.file?.value.trim() || '';

    if (
      !name ||
      !Number.isFinite(price) ||
      price < 0 ||
      !Number.isInteger(stock) ||
      stock < 0
    ) {
      showToast('Mahsulot nomi, narxi va sonini tekshiring.');
      return;
    }

    if (imageRaw && !safeURL(imageRaw)) {
      showToast('Rasm URL noto‘g‘ri.');
      return;
    }

    if (fileRaw && !safeURL(fileRaw)) {
      showToast('Fayl URL noto‘g‘ri.');
      return;
    }

    const productData = {
      name,
      category,
      price,
      stock,
      image: safeURL(imageRaw) || DEFAULT_IMAGE,
      description,
      updatedAt: serverTimestamp(),
    };
    button.disabled = true;
    button.textContent = 'Saqlanmoqda...';

    try {
      if (id) {
        await setDoc(doc(db, 'products', id), productData, { merge: true });

        showToast('Mahsulot yangilandi!');
      } else {
        await addDoc(productCollection, {
          ...productData,
          createdAt: serverTimestamp(),
        });

        showToast('Yangi mahsulot qo‘shildi!');
      }

      resetProductForm();
    } catch (error) {
      showError(error, 'Mahsulotni saqlab bo‘lmadi.');
    } finally {
  button.disabled = false;

  button.textContent = $('#editProductId')?.value
    ? 'O‘zgarishlarni saqlash'
    : 'Mahsulotni saqlash';
}
  });

  // ================================================
  // ADMIN PRODUCT LIST — EDIT / DELETE
  // ================================================

  $('#adminProductList').addEventListener('click', async (event) => {
    if (!isAdmin) return;

    const editButton = event.target.closest('[data-edit]');
    const deleteButton = event.target.closest('[data-delete]');

    // MAHSULOTNI TAHRIRLASH
    if (editButton) {
      const product = products.find((p) => p.id === editButton.dataset.edit);

      if (!product) return;

      $('#editProductId').value = product.id;
      $('#productName').value = product.name || '';
      $('#productCategory').value = product.category || 'Boshqa';
      $('#productPrice').value = product.price || 0;
      $('#productDescription').value = product.description || '';

      if ($('#productStock')) {
        $('#productStock').value = getStock(product);
      }

      if ($('#productImage')) {
        $('#productImage').value =
          product.image === DEFAULT_IMAGE ? '' : product.image || '';
      }

      updateStockValuePreview();

      $('#productFormTitle').textContent = 'Mahsulotni tahrirlash';
      $('#productSubmit').textContent = 'O‘zgarishlarni saqlash';
      $('#cancelEdit').classList.remove('hidden');

      $('#productForm').scrollIntoView({
        behavior: 'smooth',
      });

      return;
    }

    // MAHSULOTNI O‘CHIRISH
    if (deleteButton) {
      const id = deleteButton.dataset.delete;

      const product = products.find((p) => p.id === id);

      if (!product) return;
     const hasActiveLoan = loans.some((loan) => {
  return (
    loan.productId === id &&
    loan.status !== 'Qaytarildi' &&
    getLoanAmounts(loan).remaining > 0
  );
});

      if (hasActiveLoan) {
        showToast('Bu mahsulot qarzda. Avval qaytarilishini kuting.');
        return;
      }
      if (!confirm(`"${product.name}" mahsulotini o‘chirasizmi?`)) {
        return;
      }

      try {
        await deleteDoc(doc(db, 'products', id));

        cart = cart.filter((item) => item.id !== id);

        saveCart();
        renderCart();

        showToast('Mahsulot o‘chirildi.');
      } catch (error) {
        showError(error, 'Mahsulotni o‘chirib bo‘lmadi.');
      }
    }
  });
  // ================================================
  // LOANS — PRODUCT SEARCH + SELECT
  // ================================================

  function ensureLoanProductSearchUI() {
    const select = $('#loanProduct');

    if (!select || $('#loanProductSearch')) return;

    const search = document.createElement('input');

    search.id = 'loanProductSearch';
    search.type = 'search';
    search.placeholder = '🔍 Mahsulot nomini yozib qidiring...';

    search.style.cssText = `
      width:100%;
      box-sizing:border-box;
      padding:13px 15px;
      margin-bottom:10px;
      border:1px solid #d5dce8;
      border-radius:10px;
      outline:none;
      font-size:14px;
      background:#fff;
      color:#172033;
    `;

    select.parentNode.insertBefore(search, select);

    search.addEventListener('input', renderLoanProducts);
  }

function renderLoanProducts() {
  const select = $('#loanProduct');
  if (!select) return;

  ensureLoanProductSearchUI();

  const searchText = (
    $('#loanProductSearch')?.value || ''
  ).trim().toLowerCase();

  const selected = String(select.value || '');

  const available = products.filter((product) => {
    if (getStock(product) <= 0) return false;

    const searchable = [
      product.name,
      product.category,
      product.description
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();

    return searchable.includes(searchText);
  });

  select.innerHTML = `
    <option value="">
      ${available.length
        ? 'Mahsulotni tanlang'
        : 'Mos mahsulot topilmadi'}
    </option>

    ${available.map((product) => `
      <option value="${escapeHTML(String(product.id))}">
        ${escapeHTML(product.name)}
        — ${getStock(product)} dona
        — ${formatPrice(product.price)}
      </option>
    `).join('')}
  `;

  const stillAvailable = available.find(
    (product) => String(product.id) === selected
  );

  if (stillAvailable) {
    select.value = selected;
  } else {
    select.value = '';
  }

  updateLoanAgreedPriceDefault();
}

  // Sahifa yuklanganda qidiruvni yaratish
  ensureLoanProductSearchUI();

  // ================================================
  // LOANS — AGREED PRICE FIELD
  // ================================================

  function ensureLoanAgreedPriceUI() {
    const form = $('#loanForm');

    if (!form || $('#loanAgreedPrice')) return;

    const noteField = $('#loanNote');

    const wrapper = document.createElement('label');

    wrapper.className = 'form-group';

    wrapper.style.cssText = `
      display:block;
      margin:12px 0;
    `;

    wrapper.innerHTML = `
      <span style="
        display:block;
        margin-bottom:6px;
        font-weight:600;
      ">
        Kelishilgan narx (1 dona uchun)
      </span>

      <input
        id="loanAgreedPrice"
        name="agreedPrice"
        type="number"
        min="1"
        step="1"
        inputmode="numeric"
        placeholder="Masalan: 70000"
        required
        style="
          width:100%;
          box-sizing:border-box;
        "
      >

      <small style="
        display:block;
        margin-top:5px;
        opacity:.75;
      ">
        Mijoz bilan kelishilgan narxni kiriting.
      </small>

      <div
        id="loanAgreedPricePreview"
        style="margin-top:8px;font-weight:600;"
      ></div>
    `;

    if (noteField) {
      const parent = noteField.closest('label, .form-group');

      if (parent) {
        parent.before(wrapper);
      } else {
        noteField.before(wrapper);
      }
    } else {
      form.appendChild(wrapper);
    }

    $('#loanProduct')?.addEventListener('change', () => {
      updateLoanAgreedPriceDefault(true);
    });

    $('#loanQuantity')?.addEventListener('input', updateLoanAgreedPricePreview);

    $('#loanAgreedPrice')?.addEventListener(
      'input',
      updateLoanAgreedPricePreview,
    );
  }

  function updateLoanAgreedPriceDefault(force = false) {
    const input = $('#loanAgreedPrice');
    const productId = $('#loanProduct')?.value;

    if (!input || !productId) return;

    const product = products.find((item) => item.id === productId);

    if (!product) return;

    if (force || input.value === '') {
      input.value = Math.max(0, Number(product.price) || 0);
    }

    updateLoanAgreedPricePreview();
  }

  function updateLoanAgreedPricePreview() {
    const preview = $('#loanAgreedPricePreview');
    const input = $('#loanAgreedPrice');

    if (!preview || !input) return;

    const quantity = Math.max(
      1,
      Math.floor(Number($('#loanQuantity')?.value) || 1),
    );

    const agreedPrice = Math.max(0, Number(input.value) || 0);

    const product = products.find((item) => item.id === $('#loanProduct')?.value);

    const originalPrice = Number(product?.price) || 0;

    const total = agreedPrice * quantity;

    preview.textContent = product
      ? `Asl narx: ${formatPrice(originalPrice)} · Kelishilgan jami: ${formatPrice(total)}`
      : `Kelishilgan jami: ${formatPrice(total)}`;
  }

  // Sahifa ochilganda maydonni qo‘shish
  ensureLoanAgreedPriceUI();
  // ================================================
  // ================================================
  // LOANS — CREATE
  // ================================================

  $('#loanForm')?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    if (!isAdmin || !currentUser) {
      showToast('Admin huquqi kerak.');
      return;
    }

    const name = $('#loanCustomerName').value.trim();
    const phone = $('#loanCustomerPhone').value.trim();
    const productId = $('#loanProduct').value;
    const quantity = Number($('#loanQuantity').value);
    const agreedPriceInput = $('#loanAgreedPrice');
    const agreedPrice = Number(agreedPriceInput?.value);
    const note = $('#loanNote').value.trim();

    if (!name || !phone || !productId) {
      showToast('Barcha kerakli ma’lumotlarni kiriting.');
      return;
    }

    if (!Number.isInteger(quantity) || quantity < 1) {
      showToast('Mahsulot sonini to‘g‘ri kiriting.');
      return;
    }

    if (!agreedPriceInput || !Number.isFinite(agreedPrice) || agreedPrice <= 0) {
      showToast('Kelishilgan narxni to‘g‘ri kiriting.');
      agreedPriceInput?.focus();
      return;
    }

    const button = event.currentTarget.querySelector('button[type="submit"]');

    button.disabled = true;
    button.textContent = 'Saqlanmoqda...';

    try {
      const productRef = doc(db, 'products', productId);
      const loanRef = doc(loanCollection);

      await runTransaction(db, async (transaction) => {
        const productSnapshot = await transaction.get(productRef);

        if (!productSnapshot.exists()) {
          throw new Error('Mahsulot topilmadi.');
        }

        const product = productSnapshot.data();
        const stock = getStock(product);

        if (stock < quantity) {
          throw new Error(`Faqat ${stock} dona mahsulot mavjud.`);
        }

        // Mahsulotning asl narxi
        const originalPrice = Number(product.price) || 0;

        // Siz kiritgan kelishilgan narx
        const unitPrice = agreedPrice;

        // Jami qarz kelishilgan narx bo‘yicha
        const totalAmount = unitPrice * quantity;

        // Ombordagi mahsulot sonini kamaytirish
        transaction.update(productRef, {
          stock: stock - quantity,
          updatedAt: serverTimestamp(),
        });

        // Qarz hujjatini saqlash
        transaction.set(loanRef, {
          customerName: name,
          customerPhone: phone,

          productId,
          productName: product.name || '',

          quantity,

          originalPrice,
          price: unitPrice,

          totalAmount,
          paidAmount: 0,
          remainingAmount: totalAmount,

          paymentStatus: 'Ochiq',
          payments: [],

          note,
          status: 'Qarzda',

          createdAt: serverTimestamp(),
        });
      });

      form.reset();

      $('#loanQuantity').value = 1;

      showToast('Mahsulot qarzga berildi!');

      updateLoanAgreedPricePreview();
    } catch (error) {
      console.error(error);

      showToast(error.message || 'Xatolik yuz berdi.');
    } finally {
      button.disabled = false;
      button.textContent = 'Qarzga berish';
    }
  });

// ================================================
// TOP MARKET — MIJOZ ISMI AUTOCOMPLETE
// ================================================

function setupLoanCustomerAutocomplete() {
  const nameInput = document.getElementById('loanCustomerName');
  const phoneInput = document.getElementById('loanCustomerPhone');

  if (!nameInput || !phoneInput) {
    console.warn('Autocomplete: mijoz inputlari topilmadi.');
    return;
  }

  // Takroran ishga tushmasin
  if (nameInput.dataset.autocompleteReady === 'true') return;
  nameInput.dataset.autocompleteReady = 'true';

  // Input uchun alohida wrapper
  const wrapper = document.createElement('div');
  wrapper.className = 'loan-customer-autocomplete-wrap';

  nameInput.parentNode.insertBefore(wrapper, nameInput);
  wrapper.appendChild(nameInput);

  const dropdown = document.createElement('div');
  dropdown.id = 'loanCustomerSuggestions';
  dropdown.className = 'loan-customer-suggestions';
  wrapper.appendChild(dropdown);

  // Dizayn
  if (!document.getElementById('loanCustomerAutocompleteCSS')) {
    const style = document.createElement('style');
    style.id = 'loanCustomerAutocompleteCSS';

    style.textContent = `
      .loan-customer-autocomplete-wrap {
        position: relative;
        width: 100%;
        min-width: 0;
      }

      #loanCustomerName {
        width: 100%;
        box-sizing: border-box;
      }

      .loan-customer-suggestions {
        display: none;
        position: absolute;
        top: calc(100% + 6px);
        left: 0;
        right: 0;
        z-index: 999999;
        max-height: 230px;
        overflow-y: auto;
        background: #111827;
        border: 1px solid #334155;
        border-radius: 12px;
        box-shadow: 0 12px 30px rgba(0,0,0,.35);
      }

      .loan-customer-option {
        display: block;
        width: 100%;
        padding: 12px 14px;
        border: 0;
        border-bottom: 1px solid #293548;
        background: transparent;
        color: white;
        text-align: left;
        cursor: pointer;
      }

      .loan-customer-option:hover {
        background: #263449;
      }

      .loan-customer-option strong {
        display: block;
        font-size: 14px;
        color: #fff;
      }

      .loan-customer-option small {
        display: block;
        margin-top: 4px;
        color: #94a3b8;
        font-size: 12px;
      }
    `;

    document.head.appendChild(style);
  }

  function normalize(value) {
    return String(value || '')
      .trim()
      .toLocaleLowerCase()
      .replace(/\s+/g, ' ');
  }

  function hideSuggestions() {
    dropdown.style.display = 'none';
    dropdown.innerHTML = '';
  }

  // Oldingi qarzlardan mijozlarni yig‘ish
  function getCustomers() {
    const customerMap = new Map();

    (Array.isArray(loans) ? loans : []).forEach(loan => {
      const name = String(loan.customerName || '').trim();
      const phone = String(loan.customerPhone || '').trim();

      if (!name) return;

      const phoneKey = phone.replace(/\D/g, '');
      const key = phoneKey
        ? 'phone_' + phoneKey
        : 'name_' + normalize(name);

      if (!customerMap.has(key)) {
        customerMap.set(key, { name, phone });
      } else {
        const existing = customerMap.get(key);
        if (!existing.phone && phone) existing.phone = phone;
      }
    });

    return [...customerMap.values()];
  }

  function renderSuggestions() {
    const search = normalize(nameInput.value);

    hideSuggestions();

    if (!search) return;

    const matched = getCustomers()
      .filter(customer =>
        normalize(customer.name).includes(search)
      )
      .slice(0, 8);

    if (!matched.length) return;

    matched.forEach(customer => {
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'loan-customer-option';

      const customerName = document.createElement('strong');
      customerName.textContent = customer.name;

      const customerPhone = document.createElement('small');
      customerPhone.textContent =
        customer.phone || 'Telefon raqami kiritilmagan';

      item.append(customerName, customerPhone);

      // Sichqoncha va sensorli ekranda tanlash
      item.addEventListener('pointerdown', event => {
        event.preventDefault();

        nameInput.value = customer.name;
        phoneInput.value = customer.phone;

        hideSuggestions();

        if (!customer.phone) {
          phoneInput.focus();
        }
      });

      dropdown.appendChild(item);
    });

    dropdown.style.display = 'block';
  }

  nameInput.addEventListener('input', renderSuggestions);
  nameInput.addEventListener('focus', renderSuggestions);

  document.addEventListener('pointerdown', event => {
    if (!wrapper.contains(event.target)) {
      hideSuggestions();
    }
  });

  nameInput.form?.addEventListener('reset', hideSuggestions);

  // Firestore ro‘yxati yangilanganda takliflarni yangilash
  window.refreshLoanCustomerSuggestions = renderSuggestions;

  console.log('Mijoz autocomplete ishga tushdi.');
}

// Ishga tushirish
setupLoanCustomerAutocomplete();

  // ================================================
  // LOANS — LISTENER
  // ================================================
function startLoansListener() {
  if (!isAdmin) return;

  // Oldingi listenerni to'xtatish
  if (typeof unsubscribeLoans === 'function') {
    unsubscribeLoans();
    unsubscribeLoans = null;
  }

  const q = query(
    loanCollection,
    orderBy('createdAt', 'desc')
  );

  unsubscribeLoans = onSnapshot(
    q,
    (snapshot) => {
      loans = snapshot.docs.map((item) => ({
  id: item.id,
  ...item.data(),
}));

renderLoans();
updateHomeDashboard();

// Mijozlar takliflarini yangilash
window.refreshLoanCustomerSuggestions?.();
    },
    (error) => {
      console.error('Loans listener error:', error);
      showError(error, 'Qarzlar yuklanmadi.');
    }
  );
}

  // ================================================
  // LOANS — FILTERS AND STATISTICS
  // ================================================

// ================================================
// TOP MARKET — PREMIUM CUSTOMER LOANS
// MIJOZLAR BO'YICHA GURUHLASH
// ================================================

let activeLoanFilter = 'Barchasi';

// ================================================
// LOAN UI + PREMIUM STYLE
// ================================================

function ensureLoanPaymentUI() {
  const list = $('#adminLoanList');

  if (!list) return;

  if (!$('#loanPaymentToolbar')) {
    const toolbar = document.createElement('div');

    toolbar.id = 'loanPaymentToolbar';

    toolbar.innerHTML = `
      <div class="loan-stat-grid">

        <div class="loan-stat-card total">
          <span>📒 Jami qarz</span>
          <b id="loanTotalStat">0 so‘m</b>
          <small>Barcha qarzlar</small>
        </div>

        <div class="loan-stat-card paid">
          <span>💰 To‘langan</span>
          <b id="loanPaidStat">0 so‘m</b>
          <small>Qabul qilingan to‘lovlar</small>
        </div>

        <div class="loan-stat-card remaining">
          <span>⏳ Qolgan qarz</span>
          <b id="loanRemainingStat">0 so‘m</b>
          <small>Hali to‘lanmagan</small>
        </div>

        <div class="loan-stat-card customers">
          <span>👥 Mijozlar</span>
          <b id="loanCustomerStat">0</b>
          <small>Qarz olgan mijozlar</small>
        </div>

      </div>

      <div class="loan-filter-wrapper">
        <div>
          <h3>📋 Mijozlar qarzlari</h3>
          <p>Mijozlar bo‘yicha barcha qarzlarni boshqaring</p>
        </div>

        <div class="loan-filter-buttons">
          <button type="button" data-loan-filter="Barchasi">
            Barchasi
          </button>

          <button type="button" data-loan-filter="Ochiq">
            Ochiq
          </button>

          <button type="button" data-loan-filter="Yopilgan">
            Yopilgan
          </button>
        </div>
      </div>
    `;

    list.parentNode.insertBefore(toolbar, list);
  }

  if (!$('#premiumLoanStyle')) {
    const style = document.createElement('style');

    style.id = 'premiumLoanStyle';

    style.textContent = `
      #loanPaymentToolbar {
        margin: 20px 0;
        color: #eaf1ff;
      }

      #loanPaymentToolbar *,
      #adminLoanList * {
        box-sizing: border-box;
      }

      .loan-stat-grid {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 12px;
        margin-bottom: 24px;
      }

      .loan-stat-card {
        padding: 19px;
        border-radius: 17px;
        background: linear-gradient(145deg,#192d49,#101d32);
        border: 1px solid rgba(148,163,184,.16);
        display: flex;
        flex-direction: column;
        gap: 10px;
        min-width: 0;
      }

      .loan-stat-card span {
        font-size: 12px;
        font-weight: 750;
        color: #cbd8ed;
      }

      .loan-stat-card b {
        color: #fff;
        font-size: clamp(16px, 2vw, 23px);
        overflow-wrap: anywhere;
      }

      .loan-stat-card small {
        color: #94a8c5;
        font-size: 11px;
      }

      .loan-stat-card.total {
        border-left: 3px solid #a78bfa;
      }

      .loan-stat-card.paid {
        border-left: 3px solid #22c55e;
      }

      .loan-stat-card.remaining {
        border-left: 3px solid #f59e0b;
      }

      .loan-stat-card.customers {
        border-left: 3px solid #38bdf8;
      }

      .loan-filter-wrapper {
        display: flex;
        justify-content: space-between;
        align-items: center;
        flex-wrap: wrap;
        gap: 15px;
        padding: 18px;
        margin-bottom: 15px;
        border-radius: 15px;
        background: #14243b;
        border: 1px solid rgba(148,163,184,.13);
      }

      .loan-filter-wrapper h3 {
        margin: 0 0 5px;
        color: #fff;
        font-size: 16px;
      }

      .loan-filter-wrapper p {
        margin: 0;
        color: #9fb0c9;
        font-size: 12px;
      }

      .loan-filter-buttons {
        display: flex;
        flex-wrap: wrap;
        gap: 7px;
      }

      .loan-filter-buttons button {
        border: 1px solid rgba(148,163,184,.2);
        background: #1c304d;
        color: #dbeafe;
        padding: 9px 15px;
        border-radius: 9px;
        cursor: pointer;
        font-weight: 700;
        font-size: 12px;
      }

      .loan-filter-buttons button.active {
        background: #d5a63c;
        color: #151b27;
        border-color: #d5a63c;
      }

      .loan-customer-card {
        background: linear-gradient(145deg,#172943,#101e33);
        border: 1px solid rgba(148,163,184,.17);
        border-radius: 19px;
        padding: 19px;
        margin-bottom: 17px;
        box-shadow: 0 8px 25px rgba(0,0,0,.12);
        overflow: hidden;
      }

      .loan-customer-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        flex-wrap: wrap;
        padding-bottom: 15px;
        border-bottom: 1px solid rgba(148,163,184,.14);
      }

      .loan-customer-info {
        display: flex;
        align-items: center;
        gap: 12px;
        min-width: 0;
      }

      .loan-customer-avatar {
        width: 48px;
        height: 48px;
        flex-shrink: 0;
        border-radius: 14px;
        display: grid;
        place-items: center;
        background: linear-gradient(135deg,#2563eb,#7c3aed);
        color: #fff;
        font-size: 21px;
        font-weight: 900;
      }

      .loan-customer-info h3 {
        margin: 0 0 5px;
        color: #fff;
        font-size: 16px;
        overflow-wrap: anywhere;
      }

      .loan-customer-info small {
        display: block;
        color: #a8bad2;
        font-size: 12px;
      }

      .loan-customer-badge {
        padding: 7px 11px;
        border-radius: 30px;
        background: rgba(245,158,11,.13);
        color: #fbbf24;
        font-size: 11px;
        font-weight: 800;
      }

      .loan-customer-badge.closed {
        background: rgba(34,197,94,.13);
        color: #4ade80;
      }

      .loan-customer-stats {
        display: grid;
        grid-template-columns: repeat(3,minmax(0,1fr));
        gap: 10px;
        margin: 16px 0;
      }

      .loan-customer-stat {
        background: rgba(255,255,255,.045);
        padding: 12px;
        border-radius: 12px;
        min-width: 0;
      }

      .loan-customer-stat span {
        display: block;
        color: #9fb1ca;
        font-size: 11px;
        margin-bottom: 7px;
      }

      .loan-customer-stat b {
        color: #fff;
        font-size: clamp(12px,1.5vw,16px);
        overflow-wrap: anywhere;
      }

      .loan-customer-stat.paid b {
        color: #4ade80;
      }

      .loan-customer-stat.remaining b {
        color: #fbbf24;
      }

      .loan-items-heading {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        color: #dbeafe;
        font-weight: 800;
        font-size: 13px;
        margin: 19px 0 11px;
      }

      .loan-item-card {
        padding: 15px;
        margin-top: 10px;
        border-radius: 13px;
        background: rgba(7,16,30,.48);
        border: 1px solid rgba(148,163,184,.13);
      }

      .loan-item-top {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        gap: 10px;
      }

      .loan-item-top h4 {
        margin: 0 0 7px;
        color: #fff;
        font-size: 14px;
      }

      .loan-item-top small {
        display: block;
        color: #9fb1ca;
        font-size: 11px;
        margin-top: 4px;
      }

      .loan-item-status {
        white-space: nowrap;
        padding: 6px 9px;
        border-radius: 20px;
        font-size: 10px;
        font-weight: 800;
      }

      .loan-item-status.open {
        background: rgba(245,158,11,.13);
        color: #fbbf24;
      }

      .loan-item-status.closed {
        background: rgba(34,197,94,.13);
        color: #4ade80;
      }

      .loan-item-prices {
        display: grid;
        grid-template-columns: repeat(2,minmax(0,1fr));
        gap: 9px;
        margin-top: 13px;
      }

      .loan-item-price {
        background: rgba(255,255,255,.045);
        padding: 10px;
        border-radius: 9px;
      }

      .loan-item-price small {
        display: block;
        color: #9fb1ca;
        font-size: 10px;
        margin-bottom: 5px;
      }

      .loan-item-price b {
        color: #fff;
        font-size: 12px;
        overflow-wrap: anywhere;
      }

      .loan-item-actions {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        margin-top: 13px;
      }

      .loan-item-actions button {
        border: 0;
        border-radius: 9px;
        padding: 10px 13px;
        cursor: pointer;
        font-weight: 750;
        font-size: 12px;
      }

      .loan-pay-button {
        background: #16a36a;
        color: #fff;
      }

      .loan-return-button {
        background: #2563eb;
        color: #fff;
      }

      .loan-history {
        margin-top: 12px;
        color: #cbd8ed;
        font-size: 12px;
      }

      .loan-history summary {
        cursor: pointer;
        font-weight: 700;
      }

      .loan-history small {
        display: block;
        margin-top: 8px;
        color: #a8bad2;
      }

      .loan-note {
        display: block;
        color: #a8bad2;
        margin-top: 10px;
        font-size: 11px;
      }

      .loan-customer-footer {
        display: flex;
        justify-content: space-between;
        gap: 10px;
        flex-wrap: wrap;
        border-top: 1px solid rgba(148,163,184,.13);
        margin-top: 15px;
        padding-top: 13px;
        color: #9fb1ca;
        font-size: 11px;
      }

      @media(max-width:650px) {
        .loan-stat-grid {
          grid-template-columns: repeat(2,minmax(0,1fr));
        }

        .loan-customer-card {
          padding: 13px;
        }

        .loan-customer-stats {
          gap: 6px;
        }

        .loan-customer-stat {
          padding: 9px;
        }

        .loan-customer-stat span {
          font-size: 10px;
        }

        .loan-filter-wrapper {
          align-items: flex-start;
        }

        .loan-filter-buttons {
          width: 100%;
        }

        .loan-filter-buttons button {
          flex: 1;
        }
      }
    `;

    document.head.appendChild(style);
  }
}

// ================================================
// LOAN AMOUNTS
// ================================================
function getLoanAmounts(loan) {
  const total = Math.max(
    0,
    Number(loan.totalAmount) ||
    (Number(loan.price) || 0) * (Number(loan.quantity) || 0)
  );

  const paid = Math.min(
    total,
    Math.max(0, Number(loan.paidAmount) || 0)
  );

  const returned = loan.status === 'Qaytarildi';

  const returnedAmount = returned
    ? Math.min(
        Math.max(0, total - paid),
        Math.max(0, Number(loan.returnedAmount) || total - paid)
      )
    : 0;

  const remaining = returned
    ? 0
    : Math.max(0, total - paid);

  return {
    total,
    paid,
    remaining,
    returnedAmount,
    returned,
    status: returned || remaining <= 0 ? 'Yopilgan' : 'Ochiq'
  };
}


// ================================================
// CUSTOMER GROUP KEY
// ================================================

function getLoanCustomerKey(loan) {
  const phone = String(loan.customerPhone || '')
    .replace(/\D/g, '');

  if (phone) {
    return 'phone_' + phone;
  }

  return 'name_' + String(loan.customerName || 'Noma’lum')
    .trim()
    .toLowerCase();
}

// ================================================
// CUSTOMER GROUPING
// ================================================

function groupLoansByCustomer(items) {
  const groups = new Map();

  items.forEach(loan => {
    const key = getLoanCustomerKey(loan);

    if (!groups.has(key)) {
      groups.set(key, {
        key,
        name: loan.customerName || 'Noma’lum mijoz',
        phone: loan.customerPhone || '',
        loans: [],
        total: 0,
        paid: 0,
        remaining: 0
      });
    }

    const customer = groups.get(key);

    customer.loans.push(loan);

    const amounts = getLoanAmounts(loan);

    customer.total += amounts.total;
    customer.paid += amounts.paid;
    customer.remaining += amounts.remaining;
  });

  return [...groups.values()].sort((a, b) => {
    return b.remaining - a.remaining;
  });
}

// ================================================
// LOAN STATISTICS
// ================================================

function renderLoanStats() {
  ensureLoanPaymentUI();

  const total = loans.reduce(
    (sum, loan) => sum + getLoanAmounts(loan).total,
    0
  );

  const paid = loans.reduce(
    (sum, loan) => sum + getLoanAmounts(loan).paid,
    0
  );

  const remaining = loans.reduce(
    (sum, loan) => sum + getLoanAmounts(loan).remaining,
    0
  );

  const customers = groupLoansByCustomer(loans).length;

  if ($('#loanTotalStat')) {
    $('#loanTotalStat').textContent = formatPrice(total);
    $('#loanPaidStat').textContent = formatPrice(paid);
    $('#loanRemainingStat').textContent = formatPrice(remaining);
    $('#loanCustomerStat').textContent = customers;
  }

  document.querySelectorAll('[data-loan-filter]').forEach(button => {
    button.classList.toggle(
      'active',
      button.dataset.loanFilter === activeLoanFilter
    );
  });
}

// ================================================
// FILTER EVENTS
// ================================================

if ($('#adminLoanList')) {
  $('#adminLoanList').parentNode.addEventListener('click', event => {
    const button = event.target.closest('[data-loan-filter]');

    if (!button) return;

    activeLoanFilter = button.dataset.loanFilter;

    renderLoans();
  });
}

// ================================================
// CUSTOMER LOAN CARD
// ================================================

function renderCustomerLoanCard(customer) {
  const openCount = customer.loans.filter(
    loan => getLoanAmounts(loan).remaining > 0 &&
            loan.status !== 'Qaytarildi'
  ).length;

  const allClosed = customer.remaining <= 0;

  const initial = String(customer.name || 'M')
    .trim()
    .charAt(0)
    .toUpperCase();

  return `
    <section class="loan-customer-card">

      <div class="loan-customer-header">

        <div class="loan-customer-info">

          <div class="loan-customer-avatar">
            ${escapeHTML(initial)}
          </div>

          <div>
            <h3>${escapeHTML(customer.name)}</h3>

            <small>
              📞 ${escapeHTML(customer.phone || 'Telefon mavjud emas')}
            </small>

            <small>
              📦 ${customer.loans.length} ta mahsulot qarzi
            </small>
          </div>

        </div>

        <span class="loan-customer-badge ${allClosed ? 'closed' : ''}">
          ${allClosed ? '✓ Barcha qarzlar yopilgan' : '● Ochiq qarz mavjud'}
        </span>

      </div>

      <div class="loan-customer-stats">

        <div class="loan-customer-stat">
          <span>📒 Jami qarz</span>
          <b>${formatPrice(customer.total)}</b>
        </div>

        <div class="loan-customer-stat paid">
          <span>💰 To‘langan</span>
          <b>${formatPrice(customer.paid)}</b>
        </div>

        <div class="loan-customer-stat remaining">
          <span>⏳ Qolgan</span>
          <b>${formatPrice(customer.remaining)}</b>
        </div>

      </div>

      <div class="loan-items-heading">
        <span>📦 Mahsulotlar va qarzlar</span>
        <span>${customer.loans.length} ta</span>
      </div>

      ${customer.loans.map(loan => {
        const amounts = getLoanAmounts(loan);

        const returned = loan.status === 'Qaytarildi';

        const payments = Array.isArray(loan.payments)
          ? loan.payments
          : [];

        const closed = amounts.remaining <= 0;

        return `
          <article class="loan-item-card">

            <div class="loan-item-top">

              <div>
                <h4>📦 ${escapeHTML(loan.productName || 'Mahsulot')}</h4>

                <small>
                  Mahsulot soni: ${Number(loan.quantity) || 0} dona
                </small>

                <small>
                  Asl narx: ${formatPrice(
                    loan.originalPrice ?? loan.price
                  )}
                </small>

                <small>
                  Kelishilgan narx: ${formatPrice(loan.price)} / dona
                </small>
              </div>

              <span class="loan-item-status ${closed ? 'closed' : 'open'}">
                ${returned ? 'Qaytarilgan' : closed ? 'Yopilgan' : 'Ochiq'}
              </span>

            </div>

            <div class="loan-item-prices">

              <div class="loan-item-price">
                <small>Jami summa</small>
                <b>${formatPrice(amounts.total)}</b>
              </div>

              <div class="loan-item-price">
                <small>To‘langan</small>
                <b style="color:#4ade80">
                  ${formatPrice(amounts.paid)}
                </b>
              </div>

              <div class="loan-item-price">
                <small>Qolgan qarz</small>
                <b style="color:#fbbf24">
                  ${formatPrice(amounts.remaining)}
                </b>
              </div>

              <div class="loan-item-price">
                <small>To‘lov holati</small>
                <b>${amounts.status}</b>
              </div>

            </div>

            ${loan.note ? `
              <small class="loan-note">
                📝 Izoh: ${escapeHTML(loan.note)}
              </small>
            ` : ''}

            ${payments.length ? `
              <details class="loan-history">

                <summary>
                  💳 To‘lovlar tarixi (${payments.length})
                </summary>

                ${payments.map(payment => `
                  <small>
                    ✓ ${formatPrice(payment.amount)}
                    — ${escapeHTML(payment.date || 'Sana yo‘q')}
                  </small>
                `).join('')}

              </details>
            ` : ''}

            <div class="loan-item-actions">

              ${!returned && amounts.remaining > 0 ? `
                <button
                  type="button"
                  class="loan-pay-button"
                  data-pay-loan="${escapeHTML(loan.id)}"
                >
                  💰 To‘lov qilish
                </button>
              ` : ''}

            ${!returned ? `
  <button
    type="button"
    class="loan-return-button"
    data-return-loan="${escapeHTML(loan.id)}"
  >
    ↩ Mahsulotni qaytarish
  </button>
` : ''}

              ${returned ? `
                <span style="color:#4ade80;font-size:12px;font-weight:800">
                  ✓ Omborga qaytarilgan
                </span>
              ` : ''}

              ${!returned && closed ? `
                <span style="color:#4ade80;font-size:12px;font-weight:800">
                  ✓ To‘liq to‘langan
                </span>
              ` : ''}

            </div>

          </article>
        `;
      }).join('')}

      <div class="loan-customer-footer">
        <span>👤 ${escapeHTML(customer.name)}</span>
        <span>Ochiq qarzlar: ${openCount} ta</span>
      </div>

    </section>
  `;
}

// ================================================
// RENDER ALL LOANS — CUSTOMER CARDS
// ================================================

function renderLoans() {
  const list = $('#adminLoanList');

  if (!list) return;

  ensureLoanPaymentUI();

  const search = ($('#loanSearch')?.value || '')
    .trim()
    .toLowerCase();

  // Qidiruv va filtr
  const filtered = loans.filter(loan => {
    const searchable = [
      loan.customerName,
      loan.customerPhone,
      loan.productName
    ].join(' ').toLowerCase();

    const amounts = getLoanAmounts(loan);

    const filterMatch =
      activeLoanFilter === 'Barchasi' ||
      amounts.status === activeLoanFilter;

    return searchable.includes(search) && filterMatch;
  });

  // Statistikalar barcha qarzlar bo‘yicha hisoblanadi.
  renderLoanStats();

  // Mijozlar bo‘yicha guruhlash
  const customers = groupLoansByCustomer(filtered);

  if (!customers.length) {
    list.innerHTML = `
      <div class="loan-customer-card" style="text-align:center;padding:35px">
        <div style="font-size:35px">📭</div>
        <h3 style="color:#fff">Qarzlar topilmadi</h3>
        <p style="color:#9fb1ca;font-size:13px">
          Qidiruv yoki tanlangan filtr bo‘yicha mijozlar mavjud emas.
        </p>
      </div>
    `;

    return;
  }

  list.innerHTML = customers
    .map(customer => renderCustomerLoanCard(customer))
    .join('');
}

  // ================================================
  // LOANS — SEARCH
  // ================================================

  $('#loanSearch')?.addEventListener('input', renderLoans);

  // ================================================
  // LOANS — PAYMENT
  // ================================================

  $('#adminLoanList')?.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-pay-loan]');

    if (!button || !isAdmin || !currentUser) return;

    const loan = loans.find((item) => item.id === button.dataset.payLoan);

    if (!loan) return;
  if (loan.status === 'Qaytarildi') {
    showToast('Bu mahsulot qaytarilgan. To‘lov qabul qilinmaydi.');
    return;
  }
    const amounts = getLoanAmounts(loan);

    if (amounts.remaining <= 0) {
      showToast('Bu qarz allaqachon yopilgan.');
      return;
    }

    const input = prompt(
      `Mijoz: ${loan.customerName}\n` +
        `Jami qarz: ${formatPrice(amounts.total)}\n` +
        `To‘langan: ${formatPrice(amounts.paid)}\n` +
        `Qolgan: ${formatPrice(amounts.remaining)}\n\n` +
        `To‘lov summasini kiriting:`,
    );

    if (input === null) return;

    const payment = Number(input.replace(/\s/g, '').replace(',', '.'));

    if (
      !Number.isFinite(payment) ||
      payment <= 0 ||
      payment > amounts.remaining
    ) {
      showToast('To‘lov summasini to‘g‘ri kiriting.');
      return;
    }

    button.disabled = true;

    try {
      const loanRef = doc(db, 'loans', loan.id);

      await runTransaction(db, async (transaction) => {
        const snapshot = await transaction.get(loanRef);

        if (!snapshot.exists()) {
          throw new Error('Qarz topilmadi.');
        }

       const current = snapshot.data();

// Tranzaksiya ichida ham qayta tekshirish
if (current.status === 'Qaytarildi') {
  throw new Error('Bu mahsulot qaytarilgan. To‘lov qabul qilinmaydi.');
}

const currentAmounts = getLoanAmounts(current);

if (currentAmounts.remaining <= 0) {
  throw new Error('Bu qarz allaqachon yopilgan.');
}

        if (payment > currentAmounts.remaining) {
          throw new Error('Qolgan qarz summasi o‘zgargan. Qayta tekshiring.');
        }

        const newPaid = currentAmounts.paid + payment;

        const newRemaining = Math.max(0, currentAmounts.total - newPaid);

      const payments = [
  ...(Array.isArray(current.payments) ? current.payments : []),
  {
    amount: payment,
    date: new Date().toLocaleString('uz-UZ'),
    adminUid: currentUser.uid,
  }
];

        transaction.update(loanRef, {
          totalAmount: currentAmounts.total,
          paidAmount: newPaid,
          remainingAmount: newRemaining,

          paymentStatus: newRemaining <= 0 ? 'Yopilgan' : 'Ochiq',

          payments,
          updatedAt: serverTimestamp(),
        });
      });

      showToast('To‘lov muvaffaqiyatli saqlandi!');
    } catch (error) {
      console.error(error);
      showToast(error.message || 'To‘lovni saqlab bo‘lmadi.');
    } finally {
      button.disabled = false;
    }
  });
  // ================================================
  // LOANS — RETURN
  // ================================================
// ================================================
// LOANS — RETURN
// ================================================

$('#adminLoanList')?.addEventListener('click', async (event) => {
  const button = event.target.closest('[data-return-loan]');

  if (!button || !isAdmin || !currentUser) return;

  const loan = loans.find(
    item => item.id === button.dataset.returnLoan
  );

  if (!loan || loan.status === 'Qaytarildi') return;

  const quantity = Number(loan.quantity);

  if (!loan.productId || !Number.isInteger(quantity) || quantity <= 0) {
    showToast('Mahsulot ID yoki miqdori noto‘g‘ri.');
    return;
  }

  if (!confirm(
    `${loan.customerName} qaytargan ${quantity} dona mahsulotni omborga qo‘shasizmi?`
  )) return;

  button.disabled = true;

  try {
    const loanRef = doc(db, 'loans', loan.id);

    await runTransaction(db, async (transaction) => {
      const loanSnap = await transaction.get(loanRef);

      if (!loanSnap.exists()) {
        throw new Error('Qarz topilmadi.');
      }

      const currentLoan = loanSnap.data();

      if (currentLoan.status === 'Qaytarildi') {
        throw new Error('Bu mahsulot avval qaytarilgan.');
      }

      const currentQuantity = Number(currentLoan.quantity) || 0;
      const productId = currentLoan.productId;

      if (!productId || currentQuantity <= 0) {
        throw new Error('Mahsulot ma’lumotlari noto‘g‘ri.');
      }

      const productRef = doc(db, 'products', productId);
      const productSnap = await transaction.get(productRef);

      if (!productSnap.exists()) {
        throw new Error('Mahsulot omborda topilmadi.');
      }

      const product = productSnap.data();
      const currentAmounts = getLoanAmounts(currentLoan);

      transaction.update(productRef, {
        stock: (Number(product.stock) || 0) + currentQuantity,
        updatedAt: serverTimestamp()
      });

      transaction.update(loanRef, {
        status: 'Qaytarildi',
        paymentStatus: 'Yopilgan',
        returnedAmount: currentAmounts.remaining,
        remainingAmount: 0,
        returnedAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
    });

    showToast('Mahsulot omborga qaytarildi!');

  } catch (error) {
    console.error(error);
    showToast(error.message || 'Qaytarishda xatolik.');
  } finally {
    button.disabled = false;
  }
});

  // ================================================
  // ADMIN — ORDERS
  // ================================================

  function startOrdersListener() {
    if (!isAdmin) return;

    if (unsubscribeOrders) {
      unsubscribeOrders();
    }

    const q = query(orderCollection, orderBy('createdAt', 'desc'));

    unsubscribeOrders = onSnapshot(
      q,
      (snapshot) => {
        orders = snapshot.docs.map((item) => ({
          id: item.id,
          ...item.data(),
        }));

        renderAdmin();
      },
      (error) => {
        showError(error, 'Buyurtmalarni yuklashda xatolik.');
      },
    );
  }

  // ================================================
  // ADMIN — ORDER STATUS ACTIONS
  // ================================================

  async function updateOrderStatus(orderId, newStatus) {
    if (!isAdmin || !currentUser) {
      showToast('Admin huquqi kerak.');
      return;
    }

    if (!['Tasdiqlandi', 'Bekor qilindi'].includes(newStatus)) {
      return;
    }

    if (newStatus === 'Bekor qilindi') {
      if (!confirm('Buyurtmani rad etmoqchimisiz?')) {
        return;
      }
    }

    const orderRef = doc(db, 'orders', orderId);

    try {
      await runTransaction(db, async (transaction) => {
        const orderSnapshot = await transaction.get(orderRef);

        if (!orderSnapshot.exists()) {
          throw new Error('Buyurtma topilmadi.');
        }

        const currentOrder = orderSnapshot.data();

        if ((currentOrder.status || 'Yangi') !== 'Yangi') {
          throw new Error('Bu buyurtma allaqachon ko‘rib chiqilgan.');
        }

        // RAD ETISH: faqat status o‘zgaradi, ombor o‘zgarmaydi.
        if (newStatus === 'Bekor qilindi') {
          transaction.update(orderRef, {
            status: 'Bekor qilindi',
            cancelledAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
            processedBy: currentUser.uid,
          });

          return;
        }

        // TASDIQLASH: mahsulotlar ombordan kamayadi.
        const items = Array.isArray(currentOrder.items)
          ? currentOrder.items
          : [];

        const quantities = {};

        items.forEach((item) => {
          if (!item.productId) return;

          quantities[item.productId] =
            (quantities[item.productId] || 0) +
            Math.max(0, Math.floor(Number(item.quantity) || 0));
        });

        const productSnapshots = [];

        // Avval barcha mahsulotlarni o‘qiymiz va qoldiqni tekshiramiz.
        for (const [productId, quantity] of Object.entries(quantities)) {
          const productRef = doc(db, 'products', productId);
          const productSnapshot = await transaction.get(productRef);

          if (!productSnapshot.exists()) {
            throw new Error('Buyurtmadagi mahsulotlardan biri topilmadi.');
          }

          const stock = getStock(productSnapshot.data());

          if (stock < quantity) {
            throw new Error(
              `"${productSnapshot.data().name || 'Mahsulot'}" uchun faqat ${stock} dona qoldi.`
            );
          }

          productSnapshots.push({
            ref: productRef,
            stock,
            quantity,
          });
        }

        // Tekshiruvdan keyin omborni kamaytiramiz.
        productSnapshots.forEach((item) => {
          transaction.update(item.ref, {
            stock: item.stock - item.quantity,
            updatedAt: serverTimestamp(),
          });
        });

        // Buyurtmani tasdiqlaymiz.
        transaction.update(orderRef, {
          status: 'Tasdiqlandi',
          confirmedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
          processedBy: currentUser.uid,
        });
      });

      showToast(
        newStatus === 'Tasdiqlandi'
          ? 'Buyurtma tasdiqlandi! Ombor soni kamaytirildi.'
          : 'Buyurtma rad etildi. Ombor soni o‘zgarmadi.'
      );

    } catch (error) {
      console.error(error);
      showToast(error.message || 'Buyurtma holatini o‘zgartirib bo‘lmadi.');
    }
  }

  // ================================================
  // TOP MARKET — HOME DASHBOARD STATISTICS
  // ================================================

  function ensureHomeDashboardUI() {
    const home = document.querySelector('[data-admin-page="home"]');
    if (!home || document.querySelector('#homeDetailedStats')) return;

    const section = document.createElement('section');
    section.id = 'homeDetailedStats';

    section.innerHTML = `
      <div class="home-dashboard-heading">
        <div>
          <h2>📊 Boshqaruv paneli</h2>
          <p>TOP MARKET — biznesingizning real vaqt statistikasi</p>
        </div>
        <div class="home-live-status">
          <span></span> Tizim faol
        </div>
      </div>

      <div class="home-section-title">ASOSIY KO‘RSATKICHLAR</div>

      <div class="home-stat-grid">
        <div class="home-stat-card blue">
          <span>📦 Jami mahsulotlar</span>
          <b id="homeProductCount">0</b>
          <small>Mahsulot turlari</small>
        </div>

        <div class="home-stat-card cyan">
          <span>🏬 Ombordagi mahsulotlar</span>
          <b id="homeStockCount">0</b>
          <small>Jami dona</small>
        </div>

        <div class="home-stat-card purple">
          <span>💎 Ombor qiymati</span>
          <b id="homeStockValue">0 so‘m</b>
          <small>Sotuv narxi bo‘yicha</small>
        </div>

        <div class="home-stat-card green">
          <span>📈 Bugungi savdo</span>
          <b id="homeTodayRevenue">0 so‘m</b>
          <small id="homeTodayOrders">0 ta buyurtma</small>
        </div>

        <div class="home-stat-card blue">
          <span>📅 Haftalik savdo</span>
          <b id="homeWeekRevenue">0 so‘m</b>
          <small>Oxirgi 7 kun</small>
        </div>

        <div class="home-stat-card purple">
          <span>🗓️ Oylik savdo</span>
          <b id="homeMonthRevenue">0 so‘m</b>
          <small>Joriy oy</small>
        </div>

        <div class="home-stat-card green">
          <span>🛒 Jami buyurtmalar</span>
          <b id="homeOrderCount">0</b>
          <small id="homeAverageOrder">O‘rtacha chek: 0 so‘m</small>
        </div>

        <div class="home-stat-card cyan">
          <span>🚚 Yetkazilgan buyurtmalar</span>
          <b id="homeDeliveredOrders">0</b>
          <small>Yakunlangan buyurtmalar</small>
        </div>

        <div class="home-stat-card orange">
          <span>🆕 Yangi buyurtmalar</span>
          <b id="homeNewOrders">0</b>
          <small>Yangi holatdagi</small>
        </div>

        <div class="home-stat-card red">
          <span>❌ Bekor qilingan</span>
          <b id="homeCancelledOrders">0</b>
          <small>Bekor qilingan buyurtmalar</small>
        </div>

        <div class="home-stat-card orange"
     id="homeLowStockCard"
     role="button"
     tabindex="0"
     style="cursor:pointer">
  <span>📉 Kam qolgan mahsulotlar</span>
  <b id="homeLowStock">0</b>
  <small>1–3 dona qolgan · Ko‘rish →</small>
</div>

<div class="home-stat-card red"
     id="homeOutStockCard"
     role="button"
     tabindex="0"
     style="cursor:pointer">
  <span>🚫 Tugagan mahsulotlar</span>
  <b id="homeOutStock">0</b>
  <small>Omborda mavjud emas · Ko‘rish →</small>
</div>

</div> <!-- home-stat-grid yopildi -->

<div class="home-section-title">MOLIYAVIY HOLAT</div>

      <div class="home-stat-grid home-finance-grid">
        <div class="home-stat-card green">
          <span>💰 Buyurtmalar summasi</span>
          <b id="homeOrderRevenue">0 so‘m</b>
          <small>Bekor qilinmagan buyurtmalar</small>
        </div>

        <div class="home-stat-card cyan">
          <span>💵 Yetkazilgan savdo</span>
          <b id="homeDeliveredRevenue">0 so‘m</b>
          <small>Yetkazilgan buyurtmalar summasi</small>
        </div>

        <div class="home-stat-card orange">
          <span>📒 Jami qarz</span>
          <b id="homeLoanTotal">0 so‘m</b>
          <small id="homeLoanCount">0 ta qarz yozuvi</small>
        </div>

        <div class="home-stat-card green">
          <span>✅ Qarzdan to‘langan</span>
          <b id="homeLoanPaid">0 so‘m</b>
          <small>Qabul qilingan to‘lovlar</small>
        </div>

        <div class="home-stat-card red">
          <span>⏳ Qolgan qarz</span>
          <b id="homeLoanRemaining">0 so‘m</b>
          <small id="homeOpenLoans">0 ta ochiq qarz</small>
        </div>
      </div>

      <div class="home-section-title">SAVDO TAHLILI</div>

      <div class="home-stat-panels">

        <div class="home-stat-panel home-wide-panel">
          <div class="home-panel-heading">
            <div>
              <h3>📊 Oxirgi 7 kunlik savdo</h3>
              <p>Kunlar bo‘yicha buyurtmalar summasi</p>
            </div>
            <span class="home-panel-badge">7 KUN</span>
          </div>
          <div id="homeSalesChart" class="home-sales-chart"></div>
        </div>

        <div class="home-stat-panel">
          <h3>📋 Buyurtmalar holati</h3>
          <div id="homeOrderStatuses"></div>
        </div>

        <div class="home-stat-panel">
          <h3>🏆 Eng ko‘p sotilgan mahsulotlar</h3>
          <div id="homeTopProducts">
            <p>Hozircha ma’lumot yo‘q.</p>
          </div>
        </div>

        <div class="home-stat-panel">
          <h3>🕒 Oxirgi buyurtmalar</h3>
          <div id="homeRecentOrders">
            <p>Hozircha buyurtmalar yo‘q.</p>
          </div>
        </div>

        <div class="home-stat-panel">
          <h3>⚠️ Ombor ogohlantirishlari</h3>
          <div id="homeStockAlerts"></div>
        </div>

      </div>

      <div class="home-dashboard-footer">
        <span>TOP MARKET ADMIN</span>
        <span id="homeLastUpdated">Statistika yangilanmoqda...</span>
      </div>
    `;

    const style = document.createElement('style');

    style.id = 'homeDashboardPremiumStyle';

    style.textContent = `
      #homeDetailedStats {
        width: 100%;
        margin-bottom: 30px;
        color: #f1f5ff;
        font-family: inherit;
      }

      #homeDetailedStats * {
        box-sizing: border-box;
      }

      #homeDetailedStats .home-dashboard-heading {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 15px;
        margin-bottom: 28px;
      }

      #homeDetailedStats h2 {
        color: #fff;
        font-size: 25px;
        font-weight: 850;
        margin: 0 0 7px;
      }

      #homeDetailedStats .home-dashboard-heading p,
      #homeDetailedStats .home-panel-heading p {
        color: #a6b6ce;
        margin: 0;
        font-size: 13px;
      }

      #homeDetailedStats .home-live-status {
        background: rgba(34,197,94,.10);
        color: #86efac;
        border: 1px solid rgba(34,197,94,.2);
        padding: 9px 13px;
        border-radius: 30px;
        font-size: 12px;
        white-space: nowrap;
      }

      #homeDetailedStats .home-live-status span {
        display: inline-block;
        width: 7px;
        height: 7px;
        background: #22c55e;
        border-radius: 50%;
        margin-right: 5px;
      }

      #homeDetailedStats .home-section-title {
        color: #91a7c5;
        font-size: 11px;
        font-weight: 800;
        letter-spacing: 1.5px;
        margin: 27px 0 13px;
      }

      #homeDetailedStats .home-stat-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(185px, 1fr));
        gap: 13px;
      }

      #homeDetailedStats .home-stat-card {
        position: relative;
        overflow: hidden;
        min-width: 0;
        padding: 19px;
        border-radius: 16px;
        background: linear-gradient(145deg,#192d49,#101d32);
        border: 1px solid rgba(145,170,215,.16);
        display: flex;
        flex-direction: column;
        gap: 11px;
        transition: .2s ease;
      }

      #homeDetailedStats .home-stat-card::after {
        content: "";
        position: absolute;
        width: 75px;
        height: 75px;
        right: -25px;
        top: -25px;
        border-radius: 50%;
        background: var(--stat-glow,rgba(59,130,246,.13));
        filter: blur(3px);
      }

      #homeDetailedStats .home-stat-card:hover {
        transform: translateY(-3px);
        border-color: var(--stat-border,rgba(59,130,246,.5));
      }

      #homeDetailedStats .home-stat-card.blue {
        --stat-glow: rgba(59,130,246,.18);
        --stat-border: rgba(59,130,246,.5);
      }

      #homeDetailedStats .home-stat-card.cyan {
        --stat-glow: rgba(6,182,212,.18);
        --stat-border: rgba(6,182,212,.5);
      }

      #homeDetailedStats .home-stat-card.purple {
        --stat-glow: rgba(139,92,246,.18);
        --stat-border: rgba(139,92,246,.5);
      }

      #homeDetailedStats .home-stat-card.green {
        --stat-glow: rgba(34,197,94,.18);
        --stat-border: rgba(34,197,94,.5);
      }

      #homeDetailedStats .home-stat-card.orange {
        --stat-glow: rgba(249,115,22,.18);
        --stat-border: rgba(249,115,22,.5);
      }

      #homeDetailedStats .home-stat-card.red {
        --stat-glow: rgba(239,68,68,.18);
        --stat-border: rgba(239,68,68,.5);
      }

      #homeDetailedStats .home-stat-card span {
        position: relative;
        z-index: 1;
        color: #c6d4e8;
        font-size: 12px;
        font-weight: 700;
      }

      #homeDetailedStats .home-stat-card b {
        position: relative;
        z-index: 1;
        color: #fff;
        font-size: clamp(19px,2vw,25px);
        font-weight: 850;
        overflow-wrap: anywhere;
        line-height: 1.3;
      }

      #homeDetailedStats .home-stat-card small {
        color: #9aacc5;
        font-size: 11px;
        line-height: 1.5;
      }

      #homeDetailedStats .home-stat-panels {
        display: grid;
        grid-template-columns: repeat(2,minmax(0,1fr));
        gap: 15px;
        margin-top: 16px;
      }

      #homeDetailedStats .home-stat-panel {
        background: linear-gradient(145deg,#172943,#111f34);
        border: 1px solid rgba(145,170,215,.16);
        border-radius: 17px;
        padding: 20px;
        min-width: 0;
      }

      #homeDetailedStats .home-stat-panel h3 {
        color: #f1f6ff;
        font-size: 15px;
        font-weight: 800;
        margin: 0 0 16px;
      }

      #homeDetailedStats .home-stat-panel p {
        color: #a8b9d0;
        font-size: 13px;
      }

      #homeDetailedStats .home-wide-panel {
        grid-column: 1 / -1;
      }

      #homeDetailedStats .home-panel-heading {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        margin-bottom: 22px;
      }

      #homeDetailedStats .home-panel-heading h3 {
        margin-bottom: 5px;
      }

      #homeDetailedStats .home-panel-badge {
        color: #93c5fd;
        background: rgba(59,130,246,.13);
        border-radius: 7px;
        padding: 7px 10px;
        font-size: 10px;
        font-weight: 800;
      }

      #homeDetailedStats .home-sales-chart {
        display: grid;
        grid-template-columns: repeat(7,minmax(0,1fr));
        gap: 12px;
        min-height: 175px;
        align-items: end;
      }

      #homeDetailedStats .home-chart-column {
        min-width: 0;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 8px;
      }

      #homeDetailedStats .home-chart-value {
        font-size: 10px;
        color: #cbd8ed;
        text-align: center;
        overflow-wrap: anywhere;
      }

      #homeDetailedStats .home-chart-track {
        height: 105px;
        width: 100%;
        display: flex;
        align-items: end;
        background: rgba(255,255,255,.035);
        border-radius: 8px;
        overflow: hidden;
      }

      #homeDetailedStats .home-chart-bar {
        width: 100%;
        min-height: 3px;
        border-radius: 7px 7px 0 0;
        background: linear-gradient(180deg,#60a5fa,#2563eb);
        transition: height .3s ease;
      }

      #homeDetailedStats .home-chart-day {
        color: #a9bbd4;
        font-size: 11px;
        font-weight: 700;
      }

      #homeDetailedStats .home-stat-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        padding: 12px 0;
        border-bottom: 1px solid rgba(145,170,215,.12);
        color: #cbd8eb;
        font-size: 12px;
      }

      #homeDetailedStats .home-stat-row:last-child {
        border-bottom: none;
      }

      #homeDetailedStats .home-stat-row b {
        color: #fff;
        text-align: right;
        overflow-wrap: anywhere;
        font-size: 12px;
      }

      #homeDetailedStats .home-stat-row small {
        display: block;
        color: #9aacc5;
        margin-top: 5px;
        font-size: 10px;
      }

      #homeDetailedStats .home-status-bar {
        width: 100%;
        height: 6px;
        background: rgba(255,255,255,.07);
        border-radius: 10px;
        overflow: hidden;
        margin-top: 6px;
      }

      #homeDetailedStats .home-status-fill {
        height: 100%;
        border-radius: 10px;
      }

      #homeDetailedStats .home-dashboard-footer {
        display: flex;
        justify-content: space-between;
        gap: 10px;
        margin-top: 22px;
        padding: 14px 2px;
        border-top: 1px solid rgba(145,170,215,.13);
        color: #8498b5;
        font-size: 10px;
        letter-spacing: .5px;
      }

      @media(max-width:700px) {
        #homeDetailedStats .home-stat-panels {
          grid-template-columns: 1fr;
        }

        #homeDetailedStats .home-wide-panel {
          grid-column: auto;
        }

        #homeDetailedStats .home-stat-grid {
          grid-template-columns: repeat(2,minmax(0,1fr));
          gap: 9px;
        }

        #homeDetailedStats .home-stat-card {
          padding: 13px;
        }

        #homeDetailedStats .home-stat-card b {
          font-size: 17px;
        }

        #homeDetailedStats .home-dashboard-heading {
          align-items: flex-start;
        }

        #homeDetailedStats h2 {
          font-size: 20px;
        }

        #homeDetailedStats .home-sales-chart {
          gap: 5px;
        }
      }

      @media(max-width:360px) {
        #homeDetailedStats .home-stat-card span {
          font-size: 10px;
        }

        #homeDetailedStats .home-stat-card b {
          font-size: 15px;
        }
      }
    `;

    if (!document.querySelector('#homeDashboardPremiumStyle')) {
      document.head.appendChild(style);
    }

    home.prepend(section);
  }



  function getOrderDate(order) {
    const value = order?.createdAt;

    if (!value) return null;

    let date;

    if (typeof value.toDate === 'function') {
      date = value.toDate();
    } else if (typeof value.toMillis === 'function') {
      date = new Date(value.toMillis());
    } else if (typeof value.seconds === 'number') {
      date = new Date(value.seconds * 1000);
    } else {
      date = new Date(value);
    }

    return Number.isNaN(date.getTime()) ? null : date;
  }

  function setHomeStat(id, value) {
    const element = document.getElementById(id);
    if (element) element.textContent = value;
  }

  function homeMoney(value) {
    return (Number(value) || 0).toLocaleString('uz-UZ') + ' so‘m';
  }

  function homeDateKey(date) {
    return [
      date.getFullYear(),
      String(date.getMonth() + 1).padStart(2, '0'),
      String(date.getDate()).padStart(2, '0')
    ].join('-');
  }

  function homeIsCancelled(order) {
    return (order?.status || 'Yangi') === 'Bekor qilindi';
  }

  function updateHomeDashboard() {
    if (!isAdmin) return;

    ensureHomeDashboardUI();

    if (!document.querySelector('#homeDetailedStats')) return;

    const now = new Date();

    // BUYURTMALAR
    const validOrders = orders.filter(order => !homeIsCancelled(order));

    const cancelledOrders = orders.filter(homeIsCancelled);

    const deliveredOrders = validOrders.filter(
      order => order.status === 'Yetkazildi'
    );

    const newOrders = orders.filter(
      order => (order.status || 'Yangi') === 'Yangi'
    );

    const todayKey = homeDateKey(now);

    const todayOrders = validOrders.filter(order => {
      const date = getOrderDate(order);
      return date && homeDateKey(date) === todayKey;
    });

    // HAFTALIK SAVDO: OXIRGI 7 KUN
    const weekStart = new Date(now);
    weekStart.setHours(0, 0, 0, 0);
    weekStart.setDate(weekStart.getDate() - 6);

    const weekOrders = validOrders.filter(order => {
      const date = getOrderDate(order);

      return date &&
        date >= weekStart &&
        date <= now;
    });

    // OYLIK SAVDO
    const monthOrders = validOrders.filter(order => {
      const date = getOrderDate(order);

      return date &&
        date.getFullYear() === now.getFullYear() &&
        date.getMonth() === now.getMonth();
    });

    // DAROMADLAR
    // Bu ko‘rsatkichlar buyurtma summasi, naqd tushum emas.

    const getRevenue = list => list.reduce(
      (sum, order) => sum + Math.max(0, Number(order.total) || 0),
      0
    );

    const totalRevenue = getRevenue(validOrders);
    const todayRevenue = getRevenue(todayOrders);
    const weekRevenue = getRevenue(weekOrders);
    const monthRevenue = getRevenue(monthOrders);
    const deliveredRevenue = getRevenue(deliveredOrders);

    const averageOrder = validOrders.length
      ? totalRevenue / validOrders.length
      : 0;

    // OMBOR
    const totalStock = products.reduce(
      (sum, product) => sum + Math.max(0, Number(getStock(product)) || 0),
      0
    );

    const stockValue = products.reduce(
      (sum, product) =>
        sum +
        Math.max(0, Number(product.price) || 0) *
        Math.max(0, Number(getStock(product)) || 0),
      0
    );

    const lowStockProducts = products.filter(product => {
      const stock = Number(getStock(product)) || 0;
      return stock > 0 && stock <= 3;
    });

    const outStockProducts = products.filter(
      product => (Number(getStock(product)) || 0) <= 0
    );

    // QARZLAR
    const loanAmounts = loans.map(loan => getLoanAmounts(loan));

    const loanTotal = loanAmounts.reduce(
      (sum, item) => sum + (Number(item.total) || 0),
      0
    );

    const loanPaid = loanAmounts.reduce(
      (sum, item) => sum + (Number(item.paid) || 0),
      0
    );

    const loanRemaining = loanAmounts.reduce(
      (sum, item) => sum + (Number(item.remaining) || 0),
      0
    );

    const openLoans = loanAmounts.filter(
      item => (Number(item.remaining) || 0) > 0
    ).length;

    // ASOSIY STATISTIKALAR
    setHomeStat('homeProductCount', products.length);
    setHomeStat('homeStockCount', totalStock.toLocaleString('uz-UZ'));
    setHomeStat('homeStockValue', homeMoney(stockValue));

    setHomeStat('homeTodayRevenue', homeMoney(todayRevenue));
    setHomeStat('homeTodayOrders', `${todayOrders.length} ta buyurtma`);

    setHomeStat('homeWeekRevenue', homeMoney(weekRevenue));
    setHomeStat('homeMonthRevenue', homeMoney(monthRevenue));

    setHomeStat('homeOrderCount', orders.length);
    setHomeStat('homeAverageOrder', `O‘rtacha chek: ${homeMoney(averageOrder)}`);

    setHomeStat('homeDeliveredOrders', deliveredOrders.length);
    setHomeStat('homeNewOrders', newOrders.length);
    setHomeStat('homeCancelledOrders', cancelledOrders.length);

    setHomeStat('homeLowStock', lowStockProducts.length);
    setHomeStat('homeOutStock', outStockProducts.length);

    setHomeStat('homeOrderRevenue', homeMoney(totalRevenue));
    setHomeStat('homeDeliveredRevenue', homeMoney(deliveredRevenue));

    setHomeStat('homeLoanTotal', homeMoney(loanTotal));
    setHomeStat('homeLoanPaid', homeMoney(loanPaid));
    setHomeStat('homeLoanRemaining', homeMoney(loanRemaining));
    setHomeStat('homeLoanCount', `${loans.length} ta qarz yozuvi`);
    setHomeStat('homeOpenLoans', `${openLoans} ta ochiq qarz`);

    // 7 KUNLIK GRAFIK
    const chart = $('#homeSalesChart');

    if (chart) {
      const days = [];

      for (let i = 6; i >= 0; i--) {
        const date = new Date(now);
        date.setDate(now.getDate() - i);

        const key = homeDateKey(date);

        const amount = validOrders
          .filter(order => {
            const orderDate = getOrderDate(order);
            return orderDate && homeDateKey(orderDate) === key;
          })
          .reduce(
            (sum, order) => sum + (Number(order.total) || 0),
            0
          );

        days.push({
          label: date.toLocaleDateString('uz-UZ', {
            weekday: 'short'
          }),
          amount
        });
      }

      const maxAmount = Math.max(...days.map(day => day.amount), 1);

      chart.innerHTML = days.map(day => {
        const height = Math.max(
          3,
          (day.amount / maxAmount) * 100
        );

        const shortAmount = day.amount >= 1000000
          ? (day.amount / 1000000).toFixed(1) + ' mln'
          : day.amount >= 1000
            ? (day.amount / 1000).toFixed(0) + ' ming'
            : day.amount.toLocaleString('uz-UZ');

        return `
          <div class="home-chart-column">
            <div class="home-chart-value">${shortAmount}</div>
            <div class="home-chart-track">
              <div class="home-chart-bar"
                  style="height:${height}%"
                  title="${escapeHTML(homeMoney(day.amount))}">
              </div>
            </div>
            <div class="home-chart-day">${escapeHTML(day.label)}</div>
          </div>
        `;
      }).join('');
    }

    // BUYURTMA HOLATLARI
    const statuses = [
      { name: 'Yangi', color: '#60a5fa' },
      { name: 'Jarayonda', color: '#f59e0b' },
      { name: 'Tayyor', color: '#a78bfa' },
      { name: 'Yetkazildi', color: '#22c55e' },
      { name: 'Bekor qilindi', color: '#ef4444' }
    ];

    const statusContainer = $('#homeOrderStatuses');

    if (statusContainer) {
      statusContainer.innerHTML = statuses.map(status => {
        const count = orders.filter(
          order => (order.status || 'Yangi') === status.name
        ).length;

        const percent = orders.length
          ? (count / orders.length) * 100
          : 0;

        return `
          <div class="home-stat-row" style="display:block">
            <div style="display:flex;justify-content:space-between;gap:10px">
              <span>${escapeHTML(status.name)}</span>
              <b>${count} ta</b>
            </div>
            <div class="home-status-bar">
              <div class="home-status-fill"
                  style="width:${percent}%;background:${status.color}">
              </div>
            </div>
          </div>
        `;
      }).join('');
    }

    // ENG KO‘P SOTILGAN MAHSULOTLAR
    const soldProducts = new Map();

    validOrders.forEach(order => {
      (Array.isArray(order.items) ? order.items : []).forEach(item => {
        const name = String(item.name || 'Noma’lum mahsulot');

        const id = String(
          item.productId || item.product_id || item.id || name
        );

        const quantity = Math.max(0, Number(item.quantity) || 0);

        const existing = soldProducts.get(id) || {
          name,
          quantity: 0
        };

        existing.quantity += quantity;

        soldProducts.set(id, existing);
      });
    });

    const topProducts = [...soldProducts.values()]
      .sort((a, b) => b.quantity - a.quantity)
      .slice(0, 5);

    const topContainer = $('#homeTopProducts');

    if (topContainer) {
      topContainer.innerHTML = topProducts.length
        ? topProducts.map((item, index) => `
            <div class="home-stat-row">
              <span>
                ${index + 1}. ${escapeHTML(item.name)}
              </span>
              <b>${item.quantity.toLocaleString('uz-UZ')} dona</b>
            </div>
          `).join('')
        : '<p>Hozircha sotuv ma’lumoti yo‘q.</p>';
    }

    // OXIRGI BUYURTMALAR
    const recentContainer = $('#homeRecentOrders');

    if (recentContainer) {
      const recentOrders = [...orders]
        .sort((a, b) => {
          return (
            (getOrderDate(b)?.getTime() || 0) -
            (getOrderDate(a)?.getTime() || 0)
          );
        })
        .slice(0, 5);

      recentContainer.innerHTML = recentOrders.length
        ? recentOrders.map(order => {
            const date = getOrderDate(order);

            const dateText = date
              ? date.toLocaleString('uz-UZ')
              : 'Sana mavjud emas';

            return `
              <div class="home-stat-row">
                <div>
                  <b>${escapeHTML(order.name || 'Mijoz')}</b>
                  <small>${escapeHTML(dateText)}</small>
                  <small>${escapeHTML(order.status || 'Yangi')}</small>
                </div>
                <b>${escapeHTML(homeMoney(order.total))}</b>
              </div>
            `;
          }).join('')
        : '<p>Hozircha buyurtmalar yo‘q.</p>';
    }

    // OMBOR OGOHLANTIRISHLARI
    const alerts = $('#homeStockAlerts');

    if (alerts) {
      const warningProducts = products
        .filter(product => (Number(getStock(product)) || 0) <= 3)
        .sort((a, b) => getStock(a) - getStock(b))
        .slice(0, 8);

      alerts.innerHTML = warningProducts.length
        ? warningProducts.map(product => {
            const stock = Number(getStock(product)) || 0;
            const name = product.name || product.title || 'Mahsulot';

            return `
              <div class="home-stat-row">
                <span>
                  ${stock === 0 ? '🚫' : '⚠️'}
                  ${escapeHTML(name)}
                </span>
                <b style="color:${stock === 0 ? '#f87171' : '#fbbf24'}">
                  ${stock} dona
                </b>
              </div>
            `;
          }).join('')
        : '<p>Omborda muammo yo‘q. Barcha mahsulotlar yetarli.</p>';
    }

    setHomeStat(
      'homeLastUpdated',
      'Yangilandi: ' + now.toLocaleTimeString('uz-UZ')
    );
  }

// ================================================
// OMBOR — KAM QOLGAN VA TUGAGAN MAHSULOTLAR
// ================================================

function showStockProducts(type) {
  const filtered = products.filter(product => {
    const stock = Number(getStock(product)) || 0;

    if (type === 'low') return stock > 0 && stock <= 3;
    if (type === 'out') return stock <= 0;

    return false;
  });

  const title = type === 'low'
    ? '📉 Kam qolgan mahsulotlar'
    : '🚫 Tugagan mahsulotlar';

  const content = filtered.length
    ? filtered.map(product => `
        <div style="
          display:flex;
          justify-content:space-between;
          align-items:center;
          gap:12px;
          padding:13px;
          margin-bottom:9px;
          border-radius:12px;
          background:rgba(255,255,255,.05);
        ">
          <div>
            <b>${escapeHTML(product.name || 'Mahsulot')}</b>
            <small style="display:block;color:#9fb1ca;margin-top:5px">
              ${escapeHTML(product.category || 'Boshqa')}
            </small>
          </div>
          <b style="color:${type === 'low' ? '#fbbf24' : '#f87171'}">
            ${Number(getStock(product)) || 0} dona
          </b>
        </div>
      `).join('')
    : '<p>Bu ro‘yxatda mahsulot yo‘q.</p>';

  const old = document.getElementById('stockProductsModal');
  if (old) old.remove();

  const modal = document.createElement('div');
  modal.id = 'stockProductsModal';

  modal.style.cssText = `
    position:fixed;
    inset:0;
    z-index:99999;
    background:rgba(0,0,0,.8);
    display:flex;
    align-items:center;
    justify-content:center;
    padding:15px;
  `;

  modal.innerHTML = `
    <div style="
      width:100%;
      max-width:550px;
      max-height:85vh;
      overflow:auto;
      padding:20px;
      border-radius:18px;
      background:#14243b;
      color:white;
    ">
      <div style="
        display:flex;
        justify-content:space-between;
        align-items:center;
        margin-bottom:18px;
      ">
        <h3>${title} (${filtered.length})</h3>
        <button id="closeStockModal"
          style="padding:8px 13px;border:0;border-radius:8px">
          ✕
        </button>
      </div>
      ${content}
    </div>
  `;

  document.body.appendChild(modal);

  modal.querySelector('#closeStockModal').onclick = () => modal.remove();

  modal.addEventListener('click', event => {
    if (event.target === modal) modal.remove();
  });
}

// Kartalarni bosish
document.addEventListener('click', event => {
  if (event.target.closest('#homeLowStockCard')) {
    showStockProducts('low');
  }

  if (event.target.closest('#homeOutStockCard')) {
    showStockProducts('out');
  }
});

document.addEventListener('keydown', event => {
  if (event.key !== 'Enter' && event.key !== ' ') return;

  if (event.target.id === 'homeLowStockCard') {
    event.preventDefault();
    showStockProducts('low');
  }

  if (event.target.id === 'homeOutStockCard') {
    event.preventDefault();
    showStockProducts('out');
  }
});
  // ================================================
  // ADMIN DASHBOARD — STATISTICS
  // ================================================
  function renderAdmin() {
    if (!isAdmin) return;

    $('#adminProductsCount').textContent = products.length;
    $('#adminOrdersCount').textContent = orders.length;

    const totalStock = products.reduce(
      (sum, product) => sum + getStock(product),
      0,
    );

    const inventoryValue = products.reduce(
      (sum, product) => sum + (Number(product.price) || 0) * getStock(product),
      0,
    );

    if ($('#statProductTypes')) {
      $('#statProductTypes').textContent = products.length;
    }

    if ($('#statStockTotal')) {
      $('#statStockTotal').textContent = totalStock.toLocaleString('uz-UZ');
    }

    if ($('#statStockValue')) {
      $('#statStockValue').textContent = formatPrice(inventoryValue);
    }

    // MAHSULOTLAR QIDIRUVI
    const search = ($('#adminProductSearch')?.value || '').trim().toLowerCase();

    const filteredProducts = products.filter((product) => {
      const text = [product.name, product.category, product.description]
        .join(' ')
        .toLowerCase();

      return text.includes(search);
    });

    $('#adminProductList').innerHTML = filteredProducts.length
      ? filteredProducts
          .map(
            (product) => `
          <div class="admin-product">
            <div>
              <b>${escapeHTML(product.name)}</b>

              <small>
                ${formatPrice(product.price)} ·
                ${escapeHTML(product.category || 'Boshqa')} ·
                Omborda: ${getStock(product)} dona
              </small>
            </div>

            <div class="admin-actions">
              <button
                class="edit-btn"
                data-edit="${escapeHTML(product.id)}"
              >Tahrir</button>

              <button
                class="delete-btn"
                data-delete="${escapeHTML(product.id)}"
              >O‘chirish</button>
            </div>
          </div>
        `,
          )
          .join('')
      : '<p class="form-note">Mahsulot topilmadi.</p>';

    // BUYURTMALAR

    // BUYURTMALAR
    $('#adminOrderList').innerHTML = orders.length
      ? orders.map(order => {
          const status = order.status || 'Yangi';

          const statusColors = {
            'Yangi': '#d69b25',
            'Tasdiqlandi': '#16a36a',
            'Bekor qilindi': '#dc4545'
          };

          return `
            <div class="admin-order" style="
              padding:16px;
              margin-bottom:14px;
              border-radius:14px;
            ">
              <div style="width:100%;">

                <b>
                  ${escapeHTML(order.name || 'Mijoz')}
                </b>

                <small>
                  Buyurtma ID: ${escapeHTML(order.id)}
                </small>

                <small>
                  Telefon: ${escapeHTML(order.phone || '')}
                </small>

                <small>
                  Jami: ${formatPrice(order.total)}
                </small>

                <small style="
                  display:inline-block;
                  margin:8px 0;
                  color:${statusColors[status] || '#999'};
                  font-weight:800;
                ">
                  ● ${escapeHTML(status)}
                </small>

                <div style="
                  margin:8px 0;
                  color:inherit;
                  font-size:13px;
                ">
                  ${(order.items || []).map(item => `
                    <div style="margin:5px 0;">
                      ${escapeHTML(item.name)}
                      × ${Number(item.quantity) || 1}
                      — ${formatPrice(
                        Number(item.price) * Number(item.quantity)
                      )}
                    </div>
                  `).join('')}
                </div>

                ${
                  order.note
                    ? `<small>Izoh: ${escapeHTML(order.note)}</small>`
                    : ''
                }

                ${
                  status === 'Yangi'
                    ? `
                      <div style="
                        display:flex;
                        flex-wrap:wrap;
                        gap:9px;
                        margin-top:14px;
                      ">

                        <button
                          type="button"
                          class="edit-btn"
                          data-confirm-order="${escapeHTML(order.id)}"
                          style="
                            background:#16a36a;
                            color:white;
                            border:0;
                            padding:10px 15px;
                            border-radius:9px;
                            font-weight:700;
                          "
                        >
                          ✓ Tasdiqlash
                        </button>

                        <button
                          type="button"
                          class="delete-btn"
                          data-reject-order="${escapeHTML(order.id)}"
                          style="
                            background:#dc4545;
                            color:white;
                            border:0;
                            padding:10px 15px;
                            border-radius:9px;
                            font-weight:700;
                          "
                        >
                          ✕ Rad etish
                        </button>

                      </div>
                    `
                    : ''
                }

              </div>
            </div>
          `;
        }).join('')
      : '<p class="form-note">Hozircha buyurtmalar yo‘q.</p>';


    renderLoanProducts();
    renderLoans();
    updateHomeDashboard();
  }
  $('#adminProductSearch')?.addEventListener('input', renderAdmin);

  // ================================================
  // ADMIN — ORDER BUTTON EVENTS
  // ================================================

  $('#adminOrderList')?.addEventListener('click', async event => {

    const confirmButton = event.target.closest('[data-confirm-order]');
    const rejectButton = event.target.closest('[data-reject-order]');

    if (confirmButton) {
      confirmButton.disabled = true;

      await updateOrderStatus(
        confirmButton.dataset.confirmOrder,
        'Tasdiqlandi'
      );
    }

    if (rejectButton) {
      rejectButton.disabled = true;

      await updateOrderStatus(
        rejectButton.dataset.rejectOrder,
        'Bekor qilindi'
      );
    }

  });
// ================================================
// INITIALIZE
// ================================================

if ($('#year')) {
  $('#year').textContent = new Date().getFullYear();
}

// Mahsulotlarni yuklash — faqat bir marta chaqiring.
// Agar bu funksiya boshqa joyda chaqirilayotgan bo‘lsa,
// takroran chaqirmang.
startProductsListener();

// Savatcha
loadCart();
renderCart();
updateStockValuePreview();

/* ================================================
   TOP MARKET — TELEFON KONTAKTLARIDEK QARZLAR
================================================ */

// Dizayn
if (!document.getElementById('loanContactViewStyle')) {
  const style = document.createElement('style');
  style.id = 'loanContactViewStyle';

  style.textContent = `
    .loan-customer-card {
      overflow: hidden;
      margin-bottom: 9px;
      border-radius: 14px;
    }

    .loan-customer-header {
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 15px;
      transition: background .2s;
      user-select: none;
    }

    .loan-customer-header:hover {
      background: rgba(255,255,255,.06);
    }

    .loan-customer-header::after {
      content: '›';
      font-size: 27px;
      color: #94a3b8;
      transition: transform .2s;
    }

    .loan-customer-card.is-expanded
    .loan-customer-header::after {
      transform: rotate(90deg);
    }

    /* Dastlab qarz ma'lumotlari yashirin */
    .loan-customer-card:not(.is-expanded)
    .loan-customer-stats,
    .loan-customer-card:not(.is-expanded)
    .loan-items-heading,
    .loan-customer-card:not(.is-expanded)
    .loan-item-card {
      display: none !important;
    }

    .loan-customer-card.is-expanded
    .loan-customer-stats {
      display: grid;
    }

    .loan-customer-card.is-expanded
    .loan-items-heading {
      display: flex;
    }

    .loan-customer-card.is-expanded
    .loan-item-card {
      display: block;
    }

    .loan-customer-card.is-expanded
    .loan-customer-header {
      border-bottom: 1px solid rgba(255,255,255,.1);
    }
  `;

  document.head.appendChild(style);
}

// Mijoz ustiga bosilganda ochish/yopish
if (!window.loanContactClickReady) {
  window.loanContactClickReady = true;

  document.getElementById('adminLoanList')
    ?.addEventListener('click', function(event) {

      const header = event.target.closest(
        '.loan-customer-header'
      );

      if (!header) return;

      const card = header.closest('.loan-customer-card');

      if (!card) return;

      card.classList.toggle('is-expanded');
    });
}
