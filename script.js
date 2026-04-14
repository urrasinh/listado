/**
 * Sairam Frontend - Logic
 * Minimalist Dual-Theme & Node.js API Consumer
 */

const API_URL = 'http://localhost:3000/api/products';
const SYNC_URL = 'http://localhost:3000/api/sync';

let allProducts = [];
let gridInstance = null;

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
    
    categoryFilter.addEventListener('change', applyFilters);
    brandFilter.addEventListener('change', applyFilters);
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
            // Se está parseando por primera vez en el server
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
            // Damos unos segundos y recargamos UI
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
    // Mantener la primera opción "Todas" y limpiar el resto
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
 * 5. Grid.js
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
                name: 'Marca', 
                id: 'brand',
                width: '14%',
                formatter: (cell, row) => {
                    const imgUrl = row.cells[6].data; 
                    return gridjs.html(`<div class="brand-click" data-url="${imgUrl}">${cell} ${imgUrl ? eyeSvg : ''}</div>`);
                }
            },
            {
                name: 'Nombre',
                id: 'name',
                width: '45%'
            },
            { 
                name: 'SKU', 
                id: 'sku',
                width: '11%',
                formatter: (cell) => gridjs.html(`<span class="sku-code">${cell}</span>`)
            },
            { 
                name: 'Precio Normal', 
                id: 'basePrice',
                width: '11%',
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
                width: '10%',
                formatter: (cell) => gridjs.html(`<span class="val-discount">${fmt(cell)}</span>`)
            },
            {
                name: '_Img',
                id: 'image',
                hidden: true 
            }
        ],
        data: dataList,
        search: {
            selector: (cell, rowIndex, cellIndex) => (cellIndex === 0 || cellIndex === 1 || cellIndex === 2) ? cell : ''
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
