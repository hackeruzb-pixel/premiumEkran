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
});
onAuthStateChanged(auth, (user) => {
  currentUser = user;

  isAdmin = Boolean(user && user.uid === ADMIN_UID);

  if (isAdmin) {
    $('#adminLogin').classList.add('hidden');
    $('#adminDashboard').classList.remove('hidden');
    initAdminNavigation();
    openAdminPage('home');
    ensureHomeDashboardUI();
    updateHomeDashboard();
    startOrdersListener();
    startLoansListener();

    renderAdmin();
  } else {
    $('#adminLogin').classList.remove('hidden');
    $('#adminDashboard').classList.add('hidden');

    if (unsubscribeOrders) {
      unsubscribeOrders();
      unsubscribeOrders = null;
    }

    if (unsubscribeLoans) {
      unsubscribeLoans();
      unsubscribeLoans = null;
    }
settingsUnlocked = false;
    orders = [];
    loans = [];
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

    button.textContent = id ? 'O‘zgarishlarni saqlash' : 'Mahsulotni saqlash';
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
    const hasActiveLoan = loans.some(
      (loan) => loan.productId === id && loan.status === 'Qarzda',
    );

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

  const selected = select.value;

  const available = products.filter((product) => {
    if (getStock(product) <= 0) return false;

    const searchable = [
      product.name,
      product.category,
      product.description
    ].join(' ').toLowerCase();

    return searchable.includes(searchText);
  });

  select.innerHTML = `
    <option value="">
      ${available.length
        ? 'Mahsulotni tanlang'
        : 'Mos mahsulot topilmadi'}
    </option>

    ${available.map((product) => `
      <option value="${escapeHTML(product.id)}">
        ${escapeHTML(product.name)}
        — ${getStock(product)} dona
        — ${formatPrice(product.price)}
      </option>
    `).join('')}
  `;

  if (available.some((p) => p.id === selected)) {
    select.value = selected;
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
// LOANS — LISTENER
// ================================================

function startLoansListener() {
  if (!isAdmin) return;

  if (unsubscribeLoans) {
    unsubscribeLoans();
  }

  const q = query(loanCollection, orderBy('createdAt', 'desc'));

  unsubscribeLoans = onSnapshot(
    q,
   
(snapshot) => {
  loans = snapshot.docs.map((item) => ({
    id: item.id,
    ...item.data(),
  }));

  renderLoans();

  // Bosh sahifadagi qarz statistikasini ham yangilash
  updateHomeDashboard();
},

    (error) => {
      showError(error, 'Qarzlar yuklanmadi.');
    },
  );
}

// ================================================
// LOANS — FILTERS AND STATISTICS
// ================================================

let activeLoanFilter = 'Barchasi';

function ensureLoanPaymentUI() {
  const list = $('#adminLoanList');

  if (!list || $('#loanPaymentToolbar')) return;

  const toolbar = document.createElement('div');

  toolbar.id = 'loanPaymentToolbar';

  toolbar.style.cssText = `
    margin:15px 0;
    display:grid;
    gap:12px;
  `;

  toolbar.innerHTML = `
    <div style="
      display:grid;
      grid-template-columns:repeat(auto-fit,minmax(130px,1fr));
      gap:10px;
    ">
      <div class="admin-product">
        <div>
          <small>Jami qarz</small>
          <b id="loanTotalStat">0 so‘m</b>
        </div>
      </div>

      <div class="admin-product">
        <div>
          <small>To‘langan</small>
          <b id="loanPaidStat">0 so‘m</b>
        </div>
      </div>

      <div class="admin-product">
        <div>
          <small>Qolgan qarz</small>
          <b id="loanRemainingStat">0 so‘m</b>
        </div>
      </div>
    </div>

    <div style="
      display:flex;
      gap:8px;
      flex-wrap:wrap;
    ">
      <button data-loan-filter="Barchasi">Barchasi</button>
      <button data-loan-filter="Ochiq">Ochiq</button>
      <button data-loan-filter="Yopilgan">Yopilgan</button>
    </div>
  `;

  list.parentNode.insertBefore(toolbar, list);
}

function getLoanAmounts(loan) {
  const total =
    Number(loan.totalAmount) ||
    Number(loan.price || 0) * Number(loan.quantity || 0);

  const paid = Math.min(
    total,
    Math.max(0, Number(loan.paidAmount) || 0)
  );

  // Mahsulot qaytarilgan bo‘lsa, qarz bekor hisoblanadi.
  const returned = loan.status === 'Qaytarildi';

  const remaining = returned
    ? 0
    : Math.max(0, total - paid);

  return {
    total,
    paid,
    remaining,
    status: remaining <= 0 ? 'Yopilgan' : 'Ochiq',
  };
}

function renderLoanStats() {
  ensureLoanPaymentUI();

  const total = loans.reduce(
    (sum, loan) => sum + getLoanAmounts(loan).total,
    0,
  );

  const paid = loans.reduce((sum, loan) => sum + getLoanAmounts(loan).paid, 0);

  const remaining = loans.reduce(
    (sum, loan) => sum + getLoanAmounts(loan).remaining,
    0,
  );

  if ($('#loanTotalStat')) {
    $('#loanTotalStat').textContent = formatPrice(total);
    $('#loanPaidStat').textContent = formatPrice(paid);
    $('#loanRemainingStat').textContent = formatPrice(remaining);
  }

  document.querySelectorAll('[data-loan-filter]').forEach((button) => {
    const active = button.dataset.loanFilter === activeLoanFilter;

    button.style.background = active ? '#c99b35' : '';
    button.style.color = active ? '#111' : '';
  });
}
$('#adminLoanList')?.parentNode?.addEventListener('click', (event) => {
  const button = event.target.closest('[data-loan-filter]');

  if (!button) return;

  activeLoanFilter = button.dataset.loanFilter;

  renderLoans();
});
// ================================================
// LOANS — RENDER
// ================================================
// ================================================
// LOANS — RENDER
// ================================================

function renderLoans() {
  const list = $('#adminLoanList');

  if (!list) return;

  ensureLoanPaymentUI();

  const search = ($('#loanSearch')?.value || '').trim().toLowerCase();

  const filtered = loans.filter((loan) => {
    const text = [loan.customerName, loan.customerPhone, loan.productName]
      .join(' ')
      .toLowerCase();

    const amounts = getLoanAmounts(loan);

    const filterMatch =
      activeLoanFilter === 'Barchasi' || amounts.status === activeLoanFilter;

    return text.includes(search) && filterMatch;
  });

  renderLoanStats();

  list.innerHTML = filtered.length
    ? filtered
        .map((loan) => {
          const amounts = getLoanAmounts(loan);

          const returned = loan.status === 'Qaytarildi';

          const payments = Array.isArray(loan.payments) ? loan.payments : [];

          return `
          <div class="admin-product" style="
            margin-bottom:12px;
            padding:15px;
          ">
            <div style="width:100%;">

              <b>${escapeHTML(loan.customerName)}</b>

              <small>
                Telefon: ${escapeHTML(loan.customerPhone)}
              </small>

              <small>
                Mahsulot: ${escapeHTML(loan.productName)}
              </small>

              <small>
                Soni: ${Number(loan.quantity) || 0} dona
              </small>
<small>
  Asl narx:
  ${formatPrice(loan.originalPrice ?? loan.price)}
</small>

<small style="color:#16a36a;">
  Kelishilgan narx:
  ${formatPrice(loan.price)} / dona
</small>
              <small>
                Jami qarz: ${formatPrice(amounts.total)}
              </small>

              <small style="color:#16a36a;">
                To‘langan: ${formatPrice(amounts.paid)}
              </small>

              <small style="color:#d69b25;">
                Qolgan: ${formatPrice(amounts.remaining)}
              </small>

              <small>
                To‘lov holati:
                <b>${amounts.status}</b>
              </small>

              <small>
                Mahsulot:
                ${returned ? 'Omborga qaytarilgan' : 'Qarzda'}
              </small>

              ${
                loan.note ? `<small>Izoh: ${escapeHTML(loan.note)}</small>` : ''
              }

              ${
                payments.length
                  ? `
                <details style="margin-top:10px;">
                  <summary>To‘lovlar tarixi (${payments.length})</summary>

                  ${payments
                    .map(
                      (payment) => `
                    <small style="display:block;margin-top:7px;">
                      ${formatPrice(payment.amount)}
                      — ${escapeHTML(payment.date || '')}
                    </small>
                  `,
                    )
                    .join('')}
                </details>
              `
                  : ''
              }

              <div style="
                display:flex;
                flex-wrap:wrap;
                gap:8px;
                margin-top:12px;
              ">

             
${
  !returned && amounts.remaining > 0
    ? `
    <button
      class="edit-btn"
      data-pay-loan="${escapeHTML(loan.id)}"
    >
      💰 To‘lov qilish
    </button>
    `
    : returned
      ? `
      <span style="color:#16a36a;font-weight:bold;">
        ✓ Mahsulot qaytarilgan
      </span>
      `
      : `
      <span style="color:#16a36a;font-weight:bold;">
        ✓ To‘liq to‘langan
      </span>
      `
}


                ${
                  !returned
                    ? `
                  <button
                    class="edit-btn"
                    data-return-loan="${escapeHTML(loan.id)}"
                  >
                    Qaytarildi
                  </button>
                `
                    : ''
                }
              </div>

            </div>
          </div>
        `;
        })
        .join('')
    : '<p class="form-note">Qarzlar topilmadi.</p>';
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
      const currentAmounts = getLoanAmounts(current);

      if (payment > currentAmounts.remaining) {
        throw new Error('Qolgan qarz summasi o‘zgargan. Qayta tekshiring.');
      }

      const newPaid = currentAmounts.paid + payment;

      const newRemaining = Math.max(0, currentAmounts.total - newPaid);

      const payments = Array.isArray(current.payments) ? current.payments : [];

      payments.push({
        amount: payment,
        date: new Date().toLocaleString('uz-UZ'),
        adminUid: currentUser.uid,
      });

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

$('#adminLoanList')?.addEventListener('click', async (event) => {
  const button = event.target.closest('[data-return-loan]');

  if (!button || !isAdmin) return;

  const loan = loans.find((item) => item.id === button.dataset.returnLoan);

  if (!loan || loan.status === 'Qaytarildi') return;

  if (
    !confirm(
      `${loan.customerName} qaytargan ${loan.quantity} dona mahsulotni omborga qo‘shasizmi?`,
    )
  )
    return;

  button.disabled = true;

  try {
    const loanRef = doc(db, 'loans', loan.id);
    const productRef = doc(db, 'products', loan.productId);

    await runTransaction(db, async (transaction) => {
      const loanSnapshot = await transaction.get(loanRef);

      if (!loanSnapshot.exists()) {
        throw new Error('Qarz yozuvi topilmadi.');
      }

      const currentLoan = loanSnapshot.data();

      if (currentLoan.status === 'Qaytarildi') {
        throw new Error('Bu mahsulot oldin qaytarilgan.');
      }

      const productSnapshot = await transaction.get(productRef);

      if (!productSnapshot.exists()) {
        throw new Error('Mahsulot bazada topilmadi.');
      }

      const stock = getStock(productSnapshot.data());

      transaction.update(productRef, {
        stock: stock + Number(currentLoan.quantity || 0),
        updatedAt: serverTimestamp(),
      });

     
transaction.update(loanRef, {
  status: 'Qaytarildi',
  paymentStatus: 'Yopilgan',
  remainingAmount: 0,
  returnedAt: serverTimestamp(),
  updatedAt: serverTimestamp(),
});

    });

    showToast('Mahsulot omborga qaytarildi!');
  } catch (error) {
    console.error(error);
    showToast(error.message || 'Qaytarishda xatolik.');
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
      <h2>Boshqaruv paneli</h2>
      <p>TOP MARKET — do‘koningizning batafsil hisoboti</p>
    </div>

    <div class="home-stat-grid">
      <div class="home-stat-card">
        <span>📦 Jami mahsulotlar</span>
        <b id="homeProductCount">0</b>
        <small>Mahsulot turlari</small>
      </div>
      <div class="home-stat-card">
        <span>🏬 Ombordagi mahsulotlar</span>
        <b id="homeStockCount">0</b>
        <small>Dona mahsulot</small>
      </div>
      <div class="home-stat-card">
        <span>💰 Ombor qiymati</span>
        <b id="homeStockValue">0 so‘m</b>
        <small>Joriy narxlar bo‘yicha</small>
      </div>
      <div class="home-stat-card">
        <span>🛒 Jami buyurtmalar</span>
        <b id="homeOrderCount">0</b>
        <small id="homeTodayOrders">Bugun: 0 ta</small>
      </div>
      <div class="home-stat-card">
        <span>💳 Buyurtmalar summasi</span>
        <b id="homeOrderRevenue">0 so‘m</b>
        <small id="homeMonthRevenue">Bu oy: 0 so‘m</small>
      </div>
      <div class="home-stat-card">
        <span>🆕 Yangi buyurtmalar</span>
        <b id="homeNewOrders">0</b>
        <small>Yangi holatdagi buyurtmalar</small>
      </div>
      <div class="home-stat-card">
        <span>📉 Kam qolgan mahsulotlar</span>
        <b id="homeLowStock">0</b>
        <small>3 dona yoki undan kam</small>
      </div>
      <div class="home-stat-card">
        <span>🚫 Tugagan mahsulotlar</span>
        <b id="homeOutStock">0</b>
        <small>Omborda qolmagan</small>
      </div>
      <div class="home-stat-card">
        <span>📒 Jami qarz</span>
        <b id="homeLoanTotal">0 so‘m</b>
        <small id="homeLoanCount">0 ta qarz yozuvi</small>
      </div>
      <div class="home-stat-card">
        <span>✅ Qarzdan to‘langan</span>
        <b id="homeLoanPaid">0 so‘m</b>
        <small>Jami to‘lovlar</small>
      </div>
      <div class="home-stat-card">
        <span>⏳ Qolgan qarz</span>
        <b id="homeLoanRemaining">0 so‘m</b>
        <small id="homeOpenLoans">0 ta ochiq qarz</small>
      </div>
    </div>

    <div class="home-stat-panels">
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
    </div>
  `;

  const style = document.createElement('style');

  style.textContent = `
    #homeDetailedStats {
      width: 100%;
      margin-bottom: 25px;
      color: #eaf1ff;
    }

    #homeDetailedStats .home-dashboard-heading {
      margin-bottom: 22px;
    }

    #homeDetailedStats .home-dashboard-heading h2 {
      margin: 0 0 6px;
      color: #f1f6ff;
      font-size: 25px;
      font-weight: 800;
    }

    #homeDetailedStats .home-dashboard-heading p {
      margin: 0;
      color: #9aabc5;
      font-size: 13px;
    }

    #homeDetailedStats .home-stat-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(190px, 1fr));
      gap: 14px;
    }

    #homeDetailedStats .home-stat-card {
      min-width: 0;
      padding: 19px;
      border: 1px solid rgba(130,160,210,.17);
      border-radius: 17px;
      background: linear-gradient(145deg, #172943, #101d32);
      box-shadow: 0 8px 24px rgba(0,0,0,.16);
      display: flex;
      flex-direction: column;
      gap: 10px;
      transition: .2s ease;
    }

    #homeDetailedStats .home-stat-card:hover {
      transform: translateY(-3px);
      border-color: rgba(77,145,255,.45);
      box-shadow: 0 12px 28px rgba(0,0,0,.23);
    }

    #homeDetailedStats .home-stat-card span {
      color: #b8c8df;
      font-size: 13px;
      font-weight: 600;
      opacity: 1;
    }

    #homeDetailedStats .home-stat-card b {
      color: #ffffff;
      font-size: clamp(19px, 2vw, 26px);
      font-weight: 800;
      overflow-wrap: anywhere;
    }

    #homeDetailedStats .home-stat-card small {
      color: #91a5c2;
      font-size: 12px;
      opacity: 1;
    }

    #homeDetailedStats .home-stat-panels {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(270px, 1fr));
      gap: 15px;
      margin-top: 19px;
    }

    #homeDetailedStats .home-stat-panel {
      padding: 20px;
      border: 1px solid rgba(130,160,210,.17);
      border-radius: 17px;
      background: #14243b;
      box-shadow: 0 8px 24px rgba(0,0,0,.15);
      min-width: 0;
    }

    #homeDetailedStats .home-stat-panel h3 {
      color: #f1f6ff;
      font-size: 16px;
      font-weight: 750;
      margin: 0 0 15px;
    }

    #homeDetailedStats .home-stat-panel p {
      color: #a9bad2;
    }

    #homeDetailedStats .home-stat-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      padding: 12px 0;
      border-bottom: 1px solid rgba(130,160,210,.13);
      color: #c5d2e5;
      font-size: 13px;
    }

    #homeDetailedStats .home-stat-row:last-child {
      border-bottom: 0;
    }

    #homeDetailedStats .home-stat-row b {
      color: #ffffff;
      text-align: right;
      overflow-wrap: anywhere;
    }

    @media(max-width: 480px) {
      #homeDetailedStats .home-stat-grid {
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 8px;
      }

      #homeDetailedStats .home-stat-card {
        padding: 12px;
      }

      #homeDetailedStats .home-stat-card span {
        font-size: 11px;
      }

      #homeDetailedStats .home-stat-card b {
        font-size: 16px;
      }
    }
  `;

  document.head.appendChild(style);
  home.prepend(section);
}


function getOrderDate(order) {
  const value = order.createdAt;

  if (!value) return null;

  if (typeof value.toDate === 'function') {
    return value.toDate();
  }

  if (value.seconds) {
    return new Date(value.seconds * 1000);
  }

  const date = new Date(value);

  return Number.isNaN(date.getTime()) ? null : date;
}

function setHomeStat(id, value) {
  const element = document.getElementById(id);

  if (element) {
    element.textContent = value;
  }
}

function updateHomeDashboard() {
  if (!isAdmin) return;

  ensureHomeDashboardUI();

  if (!document.querySelector('#homeDetailedStats')) return;

  const now = new Date();

  const todayOrders = orders.filter((order) => {
    const date = getOrderDate(order);

    return (
      date &&
      date.getFullYear() === now.getFullYear() &&
      date.getMonth() === now.getMonth() &&
      date.getDate() === now.getDate()
    );
  });

  const monthOrders = orders.filter((order) => {
    const date = getOrderDate(order);

    return (
      date &&
      date.getFullYear() === now.getFullYear() &&
      date.getMonth() === now.getMonth() &&
      order.status !== 'Bekor qilindi'
    );
  });

  const validOrders = orders.filter(
    (order) => order.status !== 'Bekor qilindi',
  );

  const totalStock = products.reduce(
    (sum, product) => sum + getStock(product),
    0,
  );

  const stockValue = products.reduce(
    (sum, product) => sum + (Number(product.price) || 0) * getStock(product),
    0,
  );

  const totalRevenue = validOrders.reduce(
    (sum, order) => sum + (Number(order.total) || 0),
    0,
  );

  const monthRevenue = monthOrders.reduce(
    (sum, order) => sum + (Number(order.total) || 0),
    0,
  );

  const newOrders = orders.filter(
    (order) => (order.status || 'Yangi') === 'Yangi',
  ).length;

  const lowStock = products.filter(
    (product) => getStock(product) > 0 && getStock(product) <= 3,
  ).length;

  const outStock = products.filter((product) => getStock(product) === 0).length;

  // QARZ STATISTIKASI
  const loanTotal = loans.reduce(
    (sum, loan) => sum + getLoanAmounts(loan).total,
    0,
  );

  const loanPaid = loans.reduce(
    (sum, loan) => sum + getLoanAmounts(loan).paid,
    0,
  );

  const loanRemaining = loans.reduce(
    (sum, loan) => sum + getLoanAmounts(loan).remaining,
    0,
  );

  const openLoans = loans.filter(
    (loan) => getLoanAmounts(loan).remaining > 0,
  ).length;

  setHomeStat('homeProductCount', products.length);
  setHomeStat('homeStockCount', totalStock.toLocaleString('uz-UZ'));
  setHomeStat('homeStockValue', formatPrice(stockValue));

  setHomeStat('homeOrderCount', orders.length);
  setHomeStat('homeTodayOrders', `Bugun: ${todayOrders.length} ta`);
  setHomeStat('homeOrderRevenue', formatPrice(totalRevenue));
  setHomeStat('homeMonthRevenue', `Bu oy: ${formatPrice(monthRevenue)}`);
  setHomeStat('homeNewOrders', newOrders);

  setHomeStat('homeLowStock', lowStock);
  setHomeStat('homeOutStock', outStock);

  setHomeStat('homeLoanTotal', formatPrice(loanTotal));
  setHomeStat('homeLoanPaid', formatPrice(loanPaid));
  setHomeStat('homeLoanRemaining', formatPrice(loanRemaining));
  setHomeStat('homeLoanCount', `${loans.length} ta qarz yozuvi`);
  setHomeStat('homeOpenLoans', `${openLoans} ta ochiq qarz`);

  // ENG KO‘P SOTILGAN MAHSULOTLAR
  const soldProducts = {};

  validOrders.forEach((order) => {
    (order.items || []).forEach((item) => {
      const name = item.name || 'Noma’lum mahsulot';

      soldProducts[name] =
        (soldProducts[name] || 0) + Math.max(0, Number(item.quantity) || 0);
    });
  });

  const topProducts = Object.entries(soldProducts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);

  const topContainer = $('#homeTopProducts');

  if (topContainer) {
    topContainer.innerHTML = topProducts.length
      ? topProducts
          .map(
            ([name, quantity], index) => `
          <div class="home-stat-row">
            <span>${index + 1}. ${escapeHTML(name)}</span>
            <b>${quantity} dona</b>
          </div>
        `,
          )
          .join('')
      : '<p>Hozircha sotuv ma’lumoti yo‘q.</p>';
  }

  // OXIRGI BUYURTMALAR
  const recentContainer = $('#homeRecentOrders');

  if (recentContainer) {
    const recentOrders = [...orders]
      .sort((a, b) => {
        return (
          (getOrderDate(b)?.getTime() || 0) - (getOrderDate(a)?.getTime() || 0)
        );
      })
      .slice(0, 5);

    recentContainer.innerHTML = recentOrders.length
      ? recentOrders
          .map((order) => {
            const date = getOrderDate(order);

            const dateText = date
              ? date.toLocaleString('uz-UZ')
              : 'Sana mavjud emas';

            return `
            <div class="home-stat-row">
              <div>
                <b>${escapeHTML(order.name || 'Mijoz')}</b>
                <small style="display:block;opacity:.6;margin-top:4px;">
                  ${escapeHTML(dateText)}
                </small>
                <small style="display:block;opacity:.6;">
                  ${escapeHTML(order.status || 'Yangi')}
                </small>
              </div>
              <b>${formatPrice(order.total)}</b>
            </div>
          `;
          })
          .join('')
      : '<p>Hozircha buyurtmalar yo‘q.</p>';
  }
}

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

$('#year').textContent = new Date().getFullYear();

// FIRESTORE'DAN MAHSULOTLARNI YUKLASH
startProductsListener();

// SAVATCHANI YUKLASH
loadCart();

// SAVATCHANI CHIZISH
renderCart();

// OMBOR QIYMATINI HISOBLASH
updateStockValuePreview();
