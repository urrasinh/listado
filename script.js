/**
 * Sairam Frontend - Logic
 * Minimalist Dual-Theme & Node.js API Consumer
 */

const API_URL = 'http://localhost:3000/api/products';
const SYNC_URL = 'http://localhost:3000/api/sync';
const CHECKOUT_URL = 'http://localhost:3000/api/checkout';

let allProducts = [];
let gridInstance = null;
let cart = {}; // { productId: qty }
let isCartView = false; // New variable to track edit cart mode

// DOM
const htmlRoot = document.documentElement;
const themeToggleBtn = document.getElementById('theme-toggle');
const sunIcon = document.querySelector('.sun-icon');
const moonIcon = document.querySelector('.moon-icon');
const logoLight = document.getElementById('logo-light');
const logoDark = document.getElementById('logo-dark');

const statusText = document.getElementById('status-text');
const totalCount = document.getElementById('total-count');
const categoryFilter = document.getElementById('category-filter');
const brandFilter = document.getElementById('brand-filter');
const btnSync = document.getElementById('btn-sync');

const gridMount = document.getElementById('grid-mount');
const loader = document.getElementById('loader');
const errorBanner = document.getElementById('error-message');
const errorText = document.getElementById('error-text');

const imageTooltip = document.getElementById('image-tooltip');
const tooltipImg = document.getElementById('tooltip-img');

// DOM Cart
const cartBadge = document.getElementById('cart-badge');
const cartDrawer = document.getElementById('cart-drawer');
const cartDrawerTotalItems = document.getElementById('cart-drawer-total-items');
const cartDrawerTotalPrice = document.getElementById('cart-drawer-total-price');
const btnCheckout = document.getElementById('btn-checkout');
const btnEditCart = document.getElementById('btn-edit-cart');
const btnBackCatalog = document.getElementById('btn-back-catalog');
const cartToggle = document.getElementById('cart-toggle');

const cartSummarySection = document.getElementById('cart-summary-section');
const summaryTbody = document.getElementById('summary-tbody');
const summarySubtotal = document.getElementById('summary-subtotal');
const summaryDiscountRow = document.getElementById('summary-discount-row');
const summaryDiscountPercent = document.getElementById('summary-discount-percent');
const summaryDiscountAmount = document.getElementById('summary-discount-amount');
const summaryTotal = document.getElementById('summary-total');

// Follow Cursor Logic
document.addEventListener('mousemove', (e) => {
    if (!imageTooltip.classList.contains('hidden')) {
        const x = e.clientX + 15;
        const y = e.clientY - 230; 
        imageTooltip.style.left = `${x}px`;
        imageTooltip.style.top = `${y < 10 ? 10 : y}px`;
    }
});

/**
 * 1. Inicialización Principal
 */
document.addEventListener('DOMContentLoaded', () => {
    initTheme();
    fetchCatalog();

    btnSync.addEventListener('click', forceSync);
    btnCheckout.addEventListener('click', processCheckout);
    
    categoryFilter.addEventListener('change', applyFilters);
    brandFilter.addEventListener('change', applyFilters);

    const toggleCartView = () => {
        isCartView = !isCartView;
        if (isCartView) {
            btnEditCart.textContent = "Ver Catálogo";
            if (cartToggle) cartToggle.classList.add('active-filter');
            document.body.classList.add('cart-view-active');
        } else {
            btnEditCart.textContent = "Editar Carro";
            if (cartToggle) cartToggle.classList.remove('active-filter');
            document.body.classList.remove('cart-view-active');
        }
        applyFilters();
        renderCartSummary();
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    if (btnEditCart) btnEditCart.addEventListener('click', toggleCartView);
    if (btnBackCatalog) btnBackCatalog.addEventListener('click', toggleCartView);
    if (cartToggle) cartToggle.addEventListener('click', toggleCartView);
});

/**
 * 2. Theme Management (Light/Dark)
 */
function initTheme() {
    const savedTheme = localStorage.getItem('theme');
    const systemPrefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    
    const targetTheme = savedTheme || (systemPrefersDark ? 'dark' : 'light');
    setTheme(targetTheme);

    themeToggleBtn.addEventListener('click', () => {
        const currentTheme = htmlRoot.getAttribute('data-theme');
        setTheme(currentTheme === 'light' ? 'dark' : 'light');
    });
}

function setTheme(theme) {
    htmlRoot.setAttribute('data-theme', theme);
    localStorage.setItem('theme', theme);

    if (theme === 'dark') {
        sunIcon.classList.remove('hidden');
        moonIcon.classList.add('hidden');
        logoLight.classList.add('hidden');
        logoDark.classList.remove('hidden');
    } else {
        sunIcon.classList.add('hidden');
        moonIcon.classList.remove('hidden');
        logoLight.classList.remove('hidden');
        logoDark.classList.add('hidden');
    }
}

/**
 * 3. Networking API
 */
async function fetchCatalog() {
    showLoader('Obteniendo catálogo Sairam...');
    hideError();

    try {
        const response = await fetch(API_URL);
        const json = await response.json();

        if (response.status === 503) {
            showError('El sistema local está construyendo el caché inicial por primera vez. Aguarde 10 segundos y recargue.');
            hideLoader();
            return;
        }

        if (!response.ok || !json.success) {
            throw new Error(json.message || json.error || 'Error del Servidor');
        }

        allProducts = json.data || [];
        
        setupCategories(allProducts);
        setupBrands(allProducts);
        renderTable(allProducts);

        const timeStr = new Date().toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' });
        statusText.textContent = `Vínculo local estable. Última lectura: ${timeStr} 🟢`;
        hideLoader();

    } catch (error) {
        console.error('Fetch Error:', error);
        hideLoader();
        showError(`No se pudo conectar a Node.js. Asegúrate que \`server.js\` corra en el puerto 3000.`);
    }
}

async function forceSync() {
    showLoader('Comandado actualización manual profunda...');
    btnSync.disabled = true;
    
    try {
        const res = await fetch(SYNC_URL, { method: 'POST' });
        const json = await res.json();
        
        if (res.status === 429) {
            alert('Aguarde. Ya hay un proceso de Parseo XML corriendo en el servidor.');
        } else {
            statusText.textContent = "Sincronización manual en curso en el servidor... (background)";
            setTimeout(() => {
                fetchCatalog();
                btnSync.disabled = false;
            }, 6000);
            return; 
        }
    } catch (err) {
        console.error(err);
        alert('Fallo de red al solicitar sincronización.');
    }
    
    btnSync.disabled = false;
    hideLoader();
}

/**
 * 4. Filtrado y Selectores
 */
function setupCategories(dataList) {
    while (categoryFilter.options.length > 1) {
        categoryFilter.remove(1);
    }
    const set = new Set();
    dataList.forEach(p => {
        if (p.category) {
            p.category.split(',').forEach(c => set.add(c.trim()));
        }
    });
    Array.from(set).sort().forEach(cat => {
        if (cat) {
            const opt = document.createElement('option');
            opt.value = cat;
            opt.textContent = cat;
            categoryFilter.appendChild(opt);
        }
    });
}

function setupBrands(dataList) {
    while (brandFilter.options.length > 1) {
        brandFilter.remove(1);
    }
    const set = new Set();
    dataList.forEach(p => {
        if (p.brand && p.brand !== 'Desconocido') {
            set.add(p.brand.trim());
        }
    });
    Array.from(set).sort().forEach(b => {
        const opt = document.createElement('option');
        opt.value = b;
        opt.textContent = b;
        brandFilter.appendChild(opt);
    });
}

function applyFilters() {
    if (!gridInstance) return;
    const catValue = categoryFilter.value;
    const brandValue = brandFilter.value;
    let filtered = allProducts;
    
    if (isCartView) {
        filtered = filtered.filter(p => cart[p.id] > 0);
    }
    
    if (catValue) {
        filtered = filtered.filter(p => p.category && p.category.includes(catValue));
    }
    if (brandValue) {
        filtered = filtered.filter(p => p.brand && p.brand === brandValue);
    }
    totalCount.textContent = `${filtered.length} productos`;
    gridInstance.updateConfig({ data: filtered }).forceRender();
}

/**
 * 5. Grid.js y Renderizado
 */
function renderTable(dataList) {
    totalCount.textContent = `${dataList.length} productos`;
    const eyeSvg = `<svg class="eye-icon" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>`;
    const fmt = (num) => new Intl.NumberFormat('es-CL', { style: 'currency', currency: 'CLP', maximumFractionDigits: 0 }).format(num);

    if (gridInstance) {
        gridInstance.updateConfig({ data: dataList }).forceRender();
        return;
    }

    gridInstance = new gridjs.Grid({
        columns: [
            {
                name: 'Cant.',
                id: 'id',
                width: '12%',
                formatter: (cell, row) => {
                    const productId = cell;
                    const stock = row.cells[7].data; // Index 7 is stock based on array placement
                    const currentQty = cart[productId] || 0;
                    return gridjs.html(`
                        <div class="qty-control">
                            <button class="qty-btn" onclick="updateCart('${productId}', -1, false)">-</button>
                            <input type="number" class="qty-input" id="qty-input-${productId}" min="0" max="${stock}" value="${currentQty}" onchange="updateCart('${productId}', this.value, true)">
                            <button class="qty-btn" onclick="updateCart('${productId}', 1, false)">+</button>
                        </div>
                    `);
                }
            },
            { 
                name: 'SKU', 
                id: 'sku',
                width: '12%',
                formatter: (cell) => gridjs.html(`<span class="sku-code">${cell}</span>`)
            },
            { 
                name: 'Marca', 
                id: 'brand',
                width: '13%',
                formatter: (cell, row) => {
                    const imgUrl = row.cells[8].data; // Index 8 is image
                    return gridjs.html(`<div class="brand-click" data-url="${imgUrl}">${cell} ${imgUrl ? eyeSvg : ''}</div>`);
                }
            },
            {
                name: 'Nombre',
                id: 'name',
                width: '35%'
            },
            { 
                name: 'Precio Normal', 
                id: 'basePrice',
                width: '10%',
                formatter: (cell) => gridjs.html(`<strong>${fmt(cell)}</strong>`)
            },
            { 
                name: '-7%', 
                id: 'price7',
                width: '9%',
                formatter: (cell) => gridjs.html(`<span class="val-highlight">${fmt(cell)}</span>`)
            },
            { 
                name: '-10%', 
                id: 'price10',
                width: '9%',
                formatter: (cell) => gridjs.html(`<span class="val-discount">${fmt(cell)}</span>`)
            },
            {
                name: '_Stock',
                id: 'stock',
                hidden: true 
            },
            {
                name: '_Img',
                id: 'image',
                hidden: true 
            }
        ],
        data: dataList,
        search: {
            selector: (cell, rowIndex, cellIndex) => (cellIndex === 1 || cellIndex === 2 || cellIndex === 3) ? cell : ''
        },
        sort: true,
        pagination: false,
        language: {
            search: { placeholder: '🔎 Buscar catálogo...' },
            pagination: { previous: 'Prev', next: 'Sig', showing: 'Mstrando', results: () => 'ítems' },
            noRecordsFound: 'No se filtraron resultados.',
        }
    });

    gridInstance.render(gridMount);

    // Event Delegation for tooltip
    gridMount.addEventListener('mouseover', (e) => {
        const item = e.target.closest('.brand-click');
        if (item) {
            const url = item.getAttribute('data-url');
            if (url && url !== 'undefined') {
                tooltipImg.src = url;
                imageTooltip.classList.remove('hidden');
            }
        }
    });

    gridMount.addEventListener('mouseout', (e) => {
        if (e.target.closest('.gridjs-tr')) {
            imageTooltip.classList.add('hidden');
        }
    });
}

/**
 * 6. Lógica de Carrito
 */
window.updateCart = function(productId, qtyDelta, isDirectInput = false) {
    // Find the product to check stock
    const product = allProducts.find(p => String(p.id) === String(productId));
    if (!product) return;

    let currentQty = cart[productId] || 0;
    
    if (isDirectInput) {
        currentQty = parseInt(qtyDelta, 10);
        if (isNaN(currentQty)) currentQty = 0;
    } else {
        currentQty += qtyDelta;
    }

    if (currentQty < 0) currentQty = 0;
    
    // Check Stock Limit
    if (currentQty > product.stock) {
        alert(`¡Stock insuficiente! Sólo quedan ${product.stock} unidades de este producto.`);
        currentQty = product.stock;
    }

    if (currentQty === 0) {
        delete cart[productId];
    } else {
        cart[productId] = currentQty;
    }

    // Sync input visually to not rebuild entire grid
    const inputField = document.getElementById(`qty-input-${productId}`);
    if (inputField) {
        inputField.value = currentQty;
    }

    updateCartUI();
};

function updateCartUI() {
    let totalItems = 0;
    let totalPrice = 0;

    for (const [productId, qty] of Object.entries(cart)) {
        const product = allProducts.find(p => String(p.id) === String(productId));
        if (product) {
            totalItems += qty;
            totalPrice += product.basePrice * qty;
        }
    }

    // Header Badge
    if (totalItems > 0) {
        cartBadge.textContent = totalItems > 99 ? '99+' : totalItems;
        cartBadge.classList.remove('hidden');
        cartDrawer.classList.remove('hidden');
    } else {
        cartBadge.classList.add('hidden');
        cartDrawer.classList.add('hidden');
    }

    if (totalPrice >= 500000) {
        totalPrice = Math.floor(totalPrice * 0.90);
    } else if (totalPrice >= 300000) {
        totalPrice = Math.floor(totalPrice * 0.93);
    }

    // Drawer Info
    cartDrawerTotalItems.textContent = `${totalItems} ítem${totalItems !== 1 ? 's' : ''}`;
    cartDrawerTotalPrice.textContent = new Intl.NumberFormat('es-CL', { style: 'currency', currency: 'CLP', maximumFractionDigits: 0 }).format(totalPrice);
    
    renderCartSummary();
}

function renderCartSummary() {
    if (!isCartView || Object.keys(cart).length === 0) {
        cartSummarySection.classList.add('hidden');
        if (isCartView && Object.keys(cart).length === 0) {
            // Auto revert to catalog if cart empties
            isCartView = false;
            btnEditCart.textContent = "Editar Carro";
            if (cartToggle) cartToggle.classList.remove('active-filter');
            applyFilters();
        }
        return;
    }

    cartSummarySection.classList.remove('hidden');
    
    // First pass: Calculate RAW subtotal to determine global discount percent
    let rawSubtotal = 0;
    for (const [productId, qty] of Object.entries(cart)) {
        const product = allProducts.find(p => String(p.id) === String(productId));
        if (product && qty > 0) rawSubtotal += product.basePrice * qty;
    }
    
    let discountPercent = 0;
    if (rawSubtotal >= 500000) discountPercent = 10;
    else if (rawSubtotal >= 300000) discountPercent = 7;

    let html = '';
    let finalSubtotal = 0;
    const fmt = (num) => new Intl.NumberFormat('es-CL', { style: 'currency', currency: 'CLP', maximumFractionDigits: 0 }).format(num);

    for (const [productId, qty] of Object.entries(cart)) {
        const product = allProducts.find(p => String(p.id) === String(productId));
        if (product && qty > 0) {
            const unitPriceStr = discountPercent > 0 
                ? `<del style="color:#999; font-size:0.8em">${fmt(product.basePrice)}</del><br><span style="color:#65a30d; font-weight:600">${fmt(Math.floor(product.basePrice * (1 - discountPercent/100)))} (-${discountPercent}%)</span>`
                : `${fmt(product.basePrice)}`;
            
            const effectiveUnitPrice = discountPercent > 0 
                ? Math.floor(product.basePrice * (1 - discountPercent/100))
                : product.basePrice;
                
            const lineTotal = effectiveUnitPrice * qty;
            finalSubtotal += lineTotal;
            html += `
                <tr>
                    <td style="text-align: center;"><b>${qty}</b></td>
                    <td>${product.sku || 'N/A'}</td>
                    <td>${product.name}</td>
                    <td style="text-align: right;">${unitPriceStr}</td>
                    <td style="text-align: right;"><b>${fmt(lineTotal)}</b></td>
                </tr>
            `;
        }
    }
    
    summaryTbody.innerHTML = html;
    summarySubtotal.textContent = fmt(rawSubtotal);
    
    if (discountPercent > 0) {
        summaryDiscountPercent.textContent = discountPercent;
        summaryDiscountAmount.textContent = "-" + fmt(rawSubtotal - finalSubtotal);
        summaryDiscountRow.classList.remove('hidden');
    } else {
        summaryDiscountRow.classList.add('hidden');
    }
    
    summaryTotal.textContent = fmt(finalSubtotal);
}

/**
 * 7. Pasarela / Checkout
 */
async function processCheckout() {
    const itemIds = Object.keys(cart);
    if (itemIds.length === 0) return;

    const cartPayload = itemIds.map(id => ({
        id: parseInt(id, 10),
        qty: cart[id]
    }));

    btnCheckout.disabled = true;
    btnCheckout.textContent = 'Enviando Pedido...';

    // Calcular descuento global para pasarlo a Jumpseller
    let subtotal = 0;
    for (const [productId, qty] of Object.entries(cart)) {
        const p = allProducts.find(x => String(x.id) === String(productId));
        if (p) subtotal += p.basePrice * qty;
    }
    let discountAmount = 0;
    if (subtotal >= 500000) discountAmount = Math.floor(subtotal * 0.10);
    else if (subtotal >= 300000) discountAmount = Math.floor(subtotal * 0.07);

    try {
        const response = await fetch(CHECKOUT_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ cart: cartPayload, discount: discountAmount })
        });
        
        const json = await response.json();
        
        if (!response.ok || !json.success) {
            throw new Error(json.message || 'Error desconocido del sistema');
        }

        // Éxito: Redirigir a checkout URL
        window.location.href = json.checkout_url;

    } catch (error) {
        console.error("Checkout Failed:", error);
        alert('Hubo un error al generar la orden: \n' + error.message);
    }
    
    btnCheckout.disabled = false;
    btnCheckout.textContent = 'Ir a Pagar';
}

/**
 * Utilites UI
 */
function showLoader(text) {
    loader.querySelector('p').textContent = text;
    loader.classList.remove('hidden');
}

function hideLoader() {
    loader.classList.add('hidden');
}

function showError(msg) {
    errorText.textContent = msg;
    errorBanner.classList.remove('hidden');
}

function hideError() {
    errorBanner.classList.add('hidden');
}
