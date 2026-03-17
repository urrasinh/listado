document.addEventListener('DOMContentLoaded', () => {
    
    // THEME HANDLING
    const themeBtn = document.getElementById('theme-toggle');
    const iconSun = themeBtn.querySelector('.icon-sun');
    const iconMoon = themeBtn.querySelector('.icon-moon');
    
    const logoLight = document.getElementById('logo-light');
    const logoDark = document.getElementById('logo-dark');

    // Check saved theme or system preference
    const savedTheme = localStorage.getItem('theme');
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    
    if (savedTheme === 'dark' || (!savedTheme && prefersDark)) {
        document.body.classList.add('dark-theme');
        iconSun.style.display = 'none';
        iconMoon.style.display = 'block';
        if (logoLight) logoLight.classList.add('hidden-logo');
        if (logoDark) logoDark.classList.remove('hidden-logo');
    }

    themeBtn.addEventListener('click', () => {
        document.body.classList.toggle('dark-theme');
        const isDark = document.body.classList.contains('dark-theme');
        localStorage.setItem('theme', isDark ? 'dark' : 'light');
        
        iconSun.style.display = isDark ? 'none' : 'block';
        iconMoon.style.display = isDark ? 'block' : 'none';
        
        if (isDark) {
            if (logoLight) logoLight.classList.add('hidden-logo');
            if (logoDark) logoDark.classList.remove('hidden-logo');
        } else {
            if (logoLight) logoLight.classList.remove('hidden-logo');
            if (logoDark) logoDark.classList.add('hidden-logo');
        }
    });


    // DATA HANDLING
    const API_URL = 'http://localhost:3000/api/products';

    const overlay = document.getElementById('loading-overlay');
    const statusDot = document.querySelector('.status-dot');
    const statusText = document.getElementById('sync-status');
    const errorContainer = document.getElementById('error-message');
    const modal = document.getElementById('hover-image-modal');
    const modalImg = document.getElementById('hover-image');
    
    let gridInstance = null;
    let allProducts = [];

    function formatCLP(number) {
        return new Intl.NumberFormat('es-CL', {
            style: 'currency',
            currency: 'CLP',
            maximumFractionDigits: 0
        }).format(number);
    }

    function setStatus(state, message) {
        statusText.textContent = message;
        statusDot.className = 'status-dot'; // reset
        if (state === 'active') statusDot.classList.add('active');
        if (state === 'error') statusDot.classList.add('error');
    }

    function showError(msg) {
        errorContainer.textContent = msg;
        errorContainer.style.display = 'block';
        setStatus('error', 'Error en la sincronización');
        overlay.style.display = 'none';
        
        // Add a retry instruction
        if(!gridInstance && !errorContainer.innerHTML.includes("Refrescar")) {
            errorContainer.innerHTML += `<br><br><button onclick="location.reload()" style="padding: 5px 15px; cursor: pointer; border-radius: 4px; border: 1px solid currentColor; background: transparent; color: inherit;">Refrescar la página</button>`;
        }
    }

    // Modal Follow logic
    document.addEventListener('mousemove', (e) => {
        if (!modal.classList.contains('hidden')) {
            // Position exactly top-right: 15px right of cursor, and subtracting the modal's full height (approx 215px to be safe with borders) from the Y coordinate.
            const x = e.clientX + 15;
            const y = e.clientY - 225; // modal height 200px + padding/border + offset
            
            // Boundary checks
            const finalY = y < 10 ? 10 : y; // don't go above window
            
            modal.style.left = `${x}px`;
            modal.style.top = `${finalY}px`;
        }
    });

    function renderTable() {
        if (gridInstance) {
            gridInstance.destroy();
        }
        
        // Hide overlay once rendering starts
        overlay.style.opacity = '0';
        setTimeout(() => overlay.style.display = 'none', 400);

        const eyeIconSvg = `<svg class="eye-icon" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>`;

        gridInstance = new gridjs.Grid({
            columns: [
                { 
                    name: 'Marca', 
                    id: 'brand',
                    formatter: (cell, row) => {
                        const imgUrl = row.cells[6].data; // Access hidden column index 6
                        return gridjs.html(`<span class="brand-cell" data-image="${imgUrl}">${cell} ${imgUrl ? eyeIconSvg : ''}</span>`);
                    }
                },
                {
                    name: 'Nombre',
                    id: 'name',
                    formatter: (cell) => gridjs.html(`<span>${cell}</span>`)
                },
                { 
                    name: 'Code', 
                    id: 'sku',
                    formatter: (cell) => gridjs.html(`<span class="sku-cell">${cell}</span>`)
                },
                { 
                    name: 'Base', 
                    id: 'basePrice',
                    formatter: (cell) => gridjs.html(`<span class="currency-cell">${formatCLP(cell)}</span>`)
                },
                { 
                    name: '-7%', 
                    id: 'price7',
                    formatter: (cell) => gridjs.html(`<span class="currency-cell currency-discount">${formatCLP(cell)}</span>`)
                },
                { 
                    name: '-10%', 
                    id: 'price10',
                    formatter: (cell) => gridjs.html(`<span class="currency-cell currency-discount">${formatCLP(cell)}</span>`)
                },
                {
                    name: 'Image',
                    id: 'image',
                    hidden: true // Hidden column to hold image data (index 6)
                }
            ],
            data: allProducts,
            language: {
                search: {
                    placeholder: 'Buscar productos...'
                },
                pagination: {
                    previous: 'Anterior',
                    next: 'Siguiente',
                    showing: 'Mostrando',
                    results: () => 'resultados'
                },
                loading: 'Cargando...',
                noRecordsFound: 'No se encontraron productos coincidentes',
                error: 'Ocurrió un error al cargar los datos',
            },
            search: {
                selector: (cell, rowIndex, cellIndex) => {
                    // Search in brand, name and sku
                    return (cellIndex === 0 || cellIndex === 1 || cellIndex === 2) ? cell : '';
                }
            },
            sort: true,
            pagination: false, // Explicitly disable pagination to load everything
            language: {
                search: { placeholder: 'Buscar productos...' },
                loading: 'Cargando...',
                noRecordsFound: 'No se encontraron resultados de búsqueda'
            }
        });

        gridInstance.render(document.getElementById("table-container"));

        // Attach event delegation for the hover effect using standard JS DOM
        // grid.js dynamically redraws elements on search/sort, so we attach to container
        const tableContainer = document.getElementById("table-container");
        
        tableContainer.addEventListener('mouseover', (e) => {
            const tr = e.target.closest('tr.gridjs-tr');
            if (!tr) return;

            // Find the brand span with data-image
            const brandSpan = tr.querySelector('.brand-cell');
            if (brandSpan) {
                const imgUrl = brandSpan.getAttribute('data-image');
                if (imgUrl && imgUrl.trim() !== '') {
                    modalImg.src = imgUrl;
                    modal.classList.remove('hidden');
                }
            }
        });

        tableContainer.addEventListener('mouseout', (e) => {
            const tr = e.target.closest('tr.gridjs-tr');
            if (tr) {
                modal.classList.add('hidden');
            }
        });
    }

    function populateCategories() {
        const categorySelect = document.getElementById('category-filter');
        // Clear existing options except first
        while (categorySelect.options.length > 1) {
            categorySelect.remove(1);
        }

        const uniqueCategories = [...new Set(allProducts.map(p => p.category).filter(c => c && c.trim() !== ''))];
        
        // Jumpseller categories sometimes have multiple separated by comma, let's extract root levels if needed
        // For simplicity, we filter unique exact strings or split by comma
        let allValidCategories = new Set();
        uniqueCategories.forEach(catGroup => {
            catGroup.split(',').forEach(c => {
                if (c.trim()) allValidCategories.add(c.trim());
            });
        });

        const sortedCategories = Array.from(allValidCategories).sort();

        sortedCategories.forEach(cat => {
            const option = document.createElement('option');
            option.value = cat;
            option.textContent = cat;
            categorySelect.appendChild(option);
        });
    }

    // Category Filter Changed
    document.getElementById('category-filter').addEventListener('change', (e) => {
        const selectedCat = e.target.value.toLowerCase();
        if (!selectedCat) {
            gridInstance.updateConfig({ data: allProducts }).forceRender();
            setStatus('active', `Mostrando ${allProducts.length} ítems`);
            return;
        }

        const filtered = allProducts.filter(p => {
            if(!p.category) return false;
            return p.category.toLowerCase().includes(selectedCat);
        });

        gridInstance.updateConfig({ data: filtered }).forceRender();
        setStatus('active', `Mostrando ${filtered.length} ítems (Filtro: ${e.target.value})`);
    });

    // Clear Filters
    document.getElementById('btn-clear-filters').addEventListener('click', () => {
        const categorySelect = document.getElementById('category-filter');
        if (categorySelect.value !== '') {
            categorySelect.value = '';
            gridInstance.updateConfig({ data: allProducts }).forceRender();
            setStatus('active', `Mostrando ${allProducts.length} ítems`);
            
            // Clear grid.js search input if possible by dispatching input event
            const searchInput = document.querySelector('.gridjs-search-input');
            if (searchInput) {
                searchInput.value = '';
                searchInput.dispatchEvent(new Event('input', { bubbles: true }));
            }
        }
    });

    function loadData(force = false) {
        setStatus('active', force ? 'Actualizando catálogo...' : 'Conectando con el servidor...');
        
        const loadingOverlay = document.getElementById('loading-overlay');
        loadingOverlay.classList.remove('hidden');
        
        const progressText = document.querySelector('.progress-text');
        const progressPercent = document.getElementById('progress-percent');
        const progressBar = document.querySelector('.progress-bar-fill');

        const url = force ? API_URL + '?refresh=true' : API_URL;

        fetch(url)
            .then(res => res.json())
            .then(data => {
                if (data.error === 'syncing') {
                    // Start SSE tracking
                    progressBar.style.animation = 'none'; // precise % tracking
                    progressBar.style.transition = 'width 0.2s linear';
                    progressBar.style.left = '0';
                    progressBar.style.right = 'auto';
                    
                    const evtSource = new EventSource('http://localhost:3000/api/sync-progress');
                    
                    evtSource.onmessage = (event) => {
                        const state = JSON.parse(event.data);
                        progressText.textContent = state.message;
                        if (progressPercent) progressPercent.textContent = state.progress + '%';
                        progressBar.style.width = state.progress + '%';
                        
                        if (state.step === 'idle' || state.step === 'error') {
                            evtSource.close();
                            if (state.step === 'idle') {
                                setTimeout(() => loadData(false), 500); // Trigger final load
                            } else {
                                showError(state.message);
                                loadingOverlay.classList.add('hidden');
                            }
                        }
                    };
                    return;
                }

                loadingOverlay.classList.add('hidden');
                
                if (data.success) {
                    allProducts = data.data; // Server returns all without pagination
                    populateCategories();
                    
                    const currentCategory = document.getElementById('category-filter').value;
                    let displayData = allProducts;
                    if (currentCategory) {
                        displayData = allProducts.filter(p => p.category && p.category.toLowerCase().includes(currentCategory.toLowerCase()));
                    }

                    if (gridInstance) {
                        gridInstance.updateConfig({ data: displayData }).forceRender();
                    } else {
                        renderTable();
                    }
                    
                    const timestamp = new Date().toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' });
                    setStatus('active', `Sincronizado a las ${timestamp} (${displayData.length} ítems)`);
                } else {
                    showError(data.error || "Respuesta sin éxito");
                }
            })
            .catch(err => {
                loadingOverlay.classList.add('hidden');
                console.error("Fetch error:", err);
                showError("No se pudo conectar. Verifica que server.js esté corriendo (npm start) en http://localhost:3000.");
            });
    }

    // Start process
    loadData();

    // Reload button explicitly
    document.getElementById('btn-reload').addEventListener('click', () => {
        overlay.style.display = 'flex';
        overlay.style.opacity = '1';
        setTimeout(() => loadData(true), 50);
    });
});
