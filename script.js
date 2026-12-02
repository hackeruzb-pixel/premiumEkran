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
} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';

import {
  getFirestore,
  collection,
  addDoc,
  getDocs,
  doc,
  setDoc,
  deleteDoc,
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
const ADMIN_UID = '3O3MJ9qaCpWIPft0oTvUXabomoZ2';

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

  if (!nav || nav.dataset.ready === 'true') return;

  nav.dataset.ready = 'true';

  nav.addEventListener('click', (event) => {
    const button = event.target.closest('[data-admin-tab]');
    if (!button) return;

    const pageName = button.dataset.adminTab;

    document.querySelectorAll('[data-admin-tab]').forEach((item) => {
      item.classList.toggle('active', item === button);
    });

    document.querySelectorAll('[data-admin-page]').forEach((page) => {
      page.classList.toggle(
        'active',
        page.dataset.adminPage === pageName
      );
    });

    if (pageName === 'products') {
      renderAdmin();
    }

    if (pageName === 'loans') {
      renderLoans();
      renderLoanProducts();
    }
  });
}

function openAdminPage(pageName) {
  const button = document.querySelector(
    `[data-admin-tab="${pageName}"]`
  );

  button?.click();
}

const productCollection = collection(db, 'products');
const orderCollection = collection(db, 'orders');
const loanCollection = collection(db, 'loans');
const DEFAULT_IMAGE = "https://placehold.co/600x400?text=TOP+MARKET";

// ================================================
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

  const q = query(
    productCollection,
    orderBy('createdAt', 'desc')
  );

  unsubscribeProducts = onSnapshot(
    q,
    (snapshot) => {
      products = snapshot.docs.map((item) => ({
        id: item.id,
        ...item.data(),
      }));

      renderProducts();

      if (isAdmin) {
        renderAdmin();
        renderLoanProducts();

      }
    },
    (error) => {
      showError(error, 'Mahsulotlarni yuklashda xatolik.');
    }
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
      activeCategory === 'Barchasi' ||
      product.category === activeCategory;

    const searchable = [
      product.name,
      product.category,
      product.description
    ]
      .join(' ')
      .toLowerCase();

    return categoryMatch && searchable.includes(queryText);
  });

  if (heroCount) {
    heroCount.textContent = products.length;
  }

  productGrid.innerHTML = filtered.map((product) => {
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
            ${stock > 0
              ? `Mavjud: ${stock} dona`
              : 'Sotuvda mavjud emas'}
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
  }).join('');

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

    await runTransaction(db, async (transaction) => {
      // Avval barcha mahsulot qoldig‘ini tekshiramiz.
      const productSnapshots = [];

      for (const item of items) {
        const productRef = doc(db, 'products', item.id);

        const productSnapshot = await transaction.get(productRef);

        if (!productSnapshot.exists()) {
          throw new Error(`"${item.name}" mahsuloti topilmadi.`);
        }

        const currentStock = getStock(productSnapshot.data());

        if (currentStock < item.quantity) {
          throw new Error(
            `"${item.name}" uchun faqat ${currentStock} dona qoldi.`,
          );
        }

        productSnapshots.push({
          productRef,
          currentStock,
          quantity: item.quantity,
        });
      }

      // Qoldiqni kamaytiramiz.
      productSnapshots.forEach(({ productRef, currentStock, quantity }) => {
        transaction.update(productRef, {
          stock: currentStock - quantity,
          updatedAt: serverTimestamp(),
        });
      });

      // Buyurtmani yozamiz.
      transaction.set(orderRef, orderData);
    });

    latestOrderText = [
      'TOP MARKET — BUYURTMA',

      'Buyurtma raqami: ' + orderRef.id,

      'Ism: ' + name,

      'Telefon: ' + phone,

      '',

      ...items.map(
        (item) =>
          `${item.name} — ${item.quantity} dona — ${formatPrice(item.price * item.quantity)}`,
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
      'Buyurtmangiz bazaga muvaffaqiyatli yuborildi.';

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

    orders = [];
    loans = [];
  }
});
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
    file: $('#productFile')
  };

  // Faqat zarur HTML elementlari tekshiriladi.
  const requiredFields = [
    'id',
    'name',
    'category',
    'price',
    'stock',
    'description'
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
  updatedAt: serverTimestamp()
};
  button.disabled = true;
  button.textContent = 'Saqlanmoqda...';

  try {
    if (id) {
      await setDoc(
        doc(db, 'products', id),
        productData,
        { merge: true }
      );

      showToast('Mahsulot yangilandi!');
    } else {
      await addDoc(productCollection, {
        ...productData,
        createdAt: serverTimestamp()
      });

      showToast('Yangi mahsulot qo‘shildi!');
    }

    resetProductForm();

  } catch (error) {
    showError(error, 'Mahsulotni saqlab bo‘lmadi.');

  } finally {
    button.disabled = false;

    button.textContent = id
      ? 'O‘zgarishlarni saqlash'
      : 'Mahsulotni saqlash';
  }
});

// ================================================
// ADMIN PRODUCT LIST — EDIT / DELETE
// ================================================
// ================================================
// ADMIN PRODUCT LIST — EDIT / DELETE
// ================================================

$('#adminProductList').addEventListener('click', async (event) => {
  if (!isAdmin) return;

  const editButton = event.target.closest('[data-edit]');
  const deleteButton = event.target.closest('[data-delete]');

  // MAHSULOTNI TAHRIRLASH
  if (editButton) {
    const product = products.find(
      (p) => p.id === editButton.dataset.edit
    );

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
        product.image === DEFAULT_IMAGE
          ? ''
          : (product.image || '');
    }

    updateStockValuePreview();

    $('#productFormTitle').textContent = 'Mahsulotni tahrirlash';
    $('#productSubmit').textContent = 'O‘zgarishlarni saqlash';
    $('#cancelEdit').classList.remove('hidden');

    $('#productForm').scrollIntoView({
      behavior: 'smooth'
    });

    return;
  }

  // MAHSULOTNI O‘CHIRISH
  if (deleteButton) {
    const id = deleteButton.dataset.delete;

    const product = products.find((p) => p.id === id);

    if (!product) return;
const hasActiveLoan = loans.some(
  (loan) =>
    loan.productId === id &&
    loan.status === 'Qarzda'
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
// LOANS — PRODUCT SELECT
// ================================================

function renderLoanProducts() {
  const select = $('#loanProduct');

  if (!select) return;

  const selected = select.value;

  const available = products.filter(
    (product) => getStock(product) > 0
  );

  select.innerHTML = `
    <option value="">Mahsulotni tanlang</option>
    ${available.map((product) => `
      <option value="${escapeHTML(product.id)}">
        ${escapeHTML(product.name)}
        — ${getStock(product)} dona
      </option>
    `).join('')}
  `;

  if (available.some((p) => p.id === selected)) {
    select.value = selected;
  }
}


// ================================================
// LOANS — CREATE
// ================================================

$('#loanForm')?.addEventListener('submit', async (event) => {
  event.preventDefault();

  if (!isAdmin || !currentUser) {
    showToast('Admin huquqi kerak.');
    return;
  }

  const name = $('#loanCustomerName').value.trim();
  const phone = $('#loanCustomerPhone').value.trim();
  const productId = $('#loanProduct').value;
  const quantity = Number($('#loanQuantity').value);
  const note = $('#loanNote').value.trim();

  if (!name || !phone || !productId) {
    showToast('Barcha kerakli ma’lumotlarni kiriting.');
    return;
  }

  if (!Number.isInteger(quantity) || quantity < 1) {
    showToast('Mahsulot sonini to‘g‘ri kiriting.');
    return;
  }

  const button = event.currentTarget.querySelector(
    'button[type="submit"]'
  );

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

  const unitPrice = Number(product.price) || 0;
  const totalAmount = unitPrice * quantity;

  transaction.update(productRef, {
    stock: stock - quantity,
    updatedAt: serverTimestamp()
  });

  // QARZ HUJJATINI FIRESTORE'GA SAQLASH
  transaction.set(loanRef, {
    customerName: name,
    customerPhone: phone,
    productId,
    productName: product.name || '',
    quantity,
    price: unitPrice,
    totalAmount,
    paidAmount: 0,
    remainingAmount: totalAmount,
    paymentStatus: 'Ochiq',
    payments: [],
    note,
    status: 'Qarzda',
    createdAt: serverTimestamp()
  });
});


    event.currentTarget.reset();
    $('#loanQuantity').value = 1;

    showToast('Mahsulot qarzga berildi!');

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

  const q = query(
    loanCollection,
    orderBy('createdAt', 'desc')
  );

  unsubscribeLoans = onSnapshot(
    q,
    (snapshot) => {
      loans = snapshot.docs.map((item) => ({
        id: item.id,
        ...item.data()
      }));

      renderLoans();
    },
    (error) => {
      showError(error, 'Qarzlar yuklanmadi.');
    }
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

  const remaining = Math.max(0, total - paid);

  return {
    total,
    paid,
    remaining,
    status: remaining <= 0 ? 'Yopilgan' : 'Ochiq'
  };
}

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

  const search = (
    $('#loanSearch')?.value || ''
  ).trim().toLowerCase();

  const filtered = loans.filter((loan) => {
    const text = [
      loan.customerName,
      loan.customerPhone,
      loan.productName
    ].join(' ').toLowerCase();

    const amounts = getLoanAmounts(loan);

    const filterMatch =
      activeLoanFilter === 'Barchasi' ||
      amounts.status === activeLoanFilter;

    return text.includes(search) && filterMatch;
  });

  renderLoanStats();

  list.innerHTML = filtered.length
    ? filtered.map((loan) => {
        const amounts = getLoanAmounts(loan);

        const returned = loan.status === 'Qaytarildi';

        const payments = Array.isArray(loan.payments)
          ? loan.payments
          : [];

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

              ${loan.note
                ? `<small>Izoh: ${escapeHTML(loan.note)}</small>`
                : ''}

              ${payments.length ? `
                <details style="margin-top:10px;">
                  <summary>To‘lovlar tarixi (${payments.length})</summary>

                  ${payments.map((payment) => `
                    <small style="display:block;margin-top:7px;">
                      ${formatPrice(payment.amount)}
                      — ${escapeHTML(payment.date || '')}
                    </small>
                  `).join('')}
                </details>
              ` : ''}

              <div style="
                display:flex;
                flex-wrap:wrap;
                gap:8px;
                margin-top:12px;
              ">

                ${amounts.remaining > 0 ? `
                  <button
                    class="edit-btn"
                    data-pay-loan="${escapeHTML(loan.id)}"
                  >
                    💰 To‘lov qilish
                  </button>
                ` : `
                  <span style="color:#16a36a;font-weight:bold;">
                    ✓ To‘liq to‘langan
                  </span>
                `}

                ${!returned ? `
                  <button
                    class="edit-btn"
                    data-return-loan="${escapeHTML(loan.id)}"
                  >
                    Qaytarildi
                  </button>
                ` : ''}
              </div>

            </div>
          </div>
        `;
      }).join('')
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

  const loan = loans.find(
    (item) => item.id === button.dataset.payLoan
  );

  if (!loan) return;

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
    `To‘lov summasini kiriting:`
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

      const newRemaining = Math.max(
        0,
        currentAmounts.total - newPaid
      );

      const payments = Array.isArray(current.payments)
        ? current.payments
        : [];

      payments.push({
        amount: payment,
        date: new Date().toLocaleString('uz-UZ'),
        adminUid: currentUser.uid
      });

      transaction.update(loanRef, {
        totalAmount: currentAmounts.total,
        paidAmount: newPaid,
        remainingAmount: newRemaining,

        paymentStatus: newRemaining <= 0
          ? 'Yopilgan'
          : 'Ochiq',

        payments,
        updatedAt: serverTimestamp()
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

  const loan = loans.find(
    (item) => item.id === button.dataset.returnLoan
  );

  if (!loan || loan.status === 'Qaytarildi') return;

  if (!confirm(
    `${loan.customerName} qaytargan ${loan.quantity} dona mahsulotni omborga qo‘shasizmi?`
  )) return;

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
        updatedAt: serverTimestamp()
      });

      transaction.update(loanRef, {
        status: 'Qaytarildi',
        returnedAt: serverTimestamp()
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
// ADMIN DASHBOARD — STATISTICS
// ================================================
function renderAdmin() {
  if (!isAdmin) return;

  $('#adminProductsCount').textContent = products.length;
  $('#adminOrdersCount').textContent = orders.length;

  const totalStock = products.reduce(
    (sum, product) => sum + getStock(product),
    0
  );

  const inventoryValue = products.reduce(
    (sum, product) =>
      sum + (Number(product.price) || 0) * getStock(product),
    0
  );

  if ($('#statProductTypes')) {
    $('#statProductTypes').textContent = products.length;
  }

  if ($('#statStockTotal')) {
    $('#statStockTotal').textContent =
      totalStock.toLocaleString('uz-UZ');
  }

  if ($('#statStockValue')) {
    $('#statStockValue').textContent =
      formatPrice(inventoryValue);
  }

  // MAHSULOTLAR QIDIRUVI
  const search = (
    $('#adminProductSearch')?.value || ''
  ).trim().toLowerCase();

  const filteredProducts = products.filter((product) => {
    const text = [
      product.name,
      product.category,
      product.description
    ].join(' ').toLowerCase();

    return text.includes(search);
  });

  $('#adminProductList').innerHTML = filteredProducts.length
    ? filteredProducts.map((product) => `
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
      `).join('')
    : '<p class="form-note">Mahsulot topilmadi.</p>';

  // BUYURTMALAR
  $('#adminOrderList').innerHTML = orders.length
    ? orders.map((order) => `
        <div class="admin-order">
          <div>
            <b>
              ${escapeHTML(order.name)} ·
              ${escapeHTML(order.id)}
            </b>

            <small>
              ${escapeHTML(order.phone)} ·
              ${formatPrice(order.total)}
            </small>

            <small>
              Status: ${escapeHTML(order.status || 'Yangi')}
            </small>

            <small>
              ${(order.items || []).map((item) =>
                `${escapeHTML(item.name)} × ${Number(item.quantity) || 1}`
              ).join(', ')}
            </small>
          </div>
        </div>
      `).join('')
    : '<p class="form-note">Hozircha buyurtmalar yo‘q.</p>';

  renderLoanProducts();
  renderLoans();
}
$('#adminProductSearch')?.addEventListener('input', renderAdmin);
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
