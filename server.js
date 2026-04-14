const express = require('express');
const cors = require('cors');
const fs = require('fs');
const fsPromises = require('fs/promises');
const path = require('path');
const cron = require('node-cron');
const { XMLParser } = require('fast-xml-parser');
const https = require('https');

const app = express();
const PORT = 3000;

// Configuración de orígenes cruzados para que el frontend local pueda conectarse sin problemas
app.use(cors());
app.use(express.json());

// Rutas de archivos
const XML_URL = 'https://app.jumpseller.com/feed-builder/feed?store=d19498e1-e65a-48be-bc5d-3ec3e0e33854&feed=sairamFeed_2026&id=812&store_id=74524';
const JSON_CACHE_PATH = path.join(__dirname, 'catalog_cache.json');
const LAST_SYNC_PATH = path.join(__dirname, 'last_sync.txt');

// Variables de estado en memoria
let memoryCache = null;
let isSyncing = false;

/**
 * Función Principal de Sincronización
 * Descarga el XML de Jumpseller, lo parsea, aplica reglas de negocio y guarda un JSON ligero.
 */
async function syncCatalog() {
    if (isSyncing) {
        console.log('Sincronización ya en curso. Omitiendo petición duplicada.');
        return { success: false, message: 'Ya se está sincronizando el catálogo.' };
    }

    console.log(`[${new Date().toISOString()}] Iniciando descarga y sincronización del catálogo Jumpseller...`);
    isSyncing = true;

    try {
        // 1. Descargar XML (como stream para manejar grandes volúmenes si es necesario)
        const xmlData = await downloadXML(XML_URL);

        // 2. Parsear XML a Objeto Javascript usando fast-xml-parser
        console.log('Parseando estructura XML...');
        const parser = new XMLParser({
            ignoreAttributes: true,
            parseTagValue: true,
            processEntities: false, // Prevents "Entity expansion limit exceeded" on huge Jumpseller feeds
        });
        const parsed = parser.parse(xmlData);

        if (!parsed || !parsed.products || !parsed.products.Product) {
            throw new Error('La estructura del XML devuelto no coincide con el formato esperado (falta <products><Product>).');
        }

        let rawProducts = parsed.products.Product;
        // fast-xml-parser devuelve un objeto si solo hay 1 producto, forzamos Array
        if (!Array.isArray(rawProducts)) {
            rawProducts = [rawProducts];
        }

        console.log(`Se encontraron ${rawProducts.length} productos en el XML. Procesando reglas de negocio...`);

        // 3. Procesamiento y Reglas de Negocio
        const processedCatalog = [];

        rawProducts.forEach(p => {
            const stock = parseInt(p.stock, 10) || 0;
            const status = p.status ? String(p.status).toLowerCase() : '';
            const category = p.categories || p.category || '';
            const isNicho = String(category).toLowerCase().includes('nicho');
            const isPerfume = String(category).toLowerCase().includes('perfume') || String(p.name).toLowerCase().includes('perfume');

            // Filtro: stock >= 1, available, NO nicho, y ES un perfume
            if (stock >= 1 && status === 'available' && !isNicho && isPerfume) {
                const rawPrice = parseFloat(p.price) || 0;
                const rawDiscount = parseFloat(p.discount) || 0;
                
                // Cálculos
                const basePrice = Math.round(rawPrice + rawDiscount);
                
                processedCatalog.push({
                    id: p.jumpseller_id || p.id || null,
                    stock: stock,
                    name: p.name || 'Sin Nombre',
                    brand: p.brand || 'Desconocido',
                    category: category,
                    sku: p.SKU || p.sku || 'N/A',
                    image: p['image-links'] || '',
                    basePrice: basePrice,
                    price7: Math.round(basePrice * 0.93),
                    price10: Math.round(basePrice * 0.90)
                });
            }
        });

        console.log(`Procesamiento finalizado. ${processedCatalog.length} productos válidos guardados.`);

        // 4. Guardar archivo Cache en JSON y actualizar memoria
        memoryCache = processedCatalog;
        await fsPromises.writeFile(JSON_CACHE_PATH, JSON.stringify(processedCatalog), 'utf-8');
        await fsPromises.writeFile(LAST_SYNC_PATH, new Date().toISOString(), 'utf-8');

        isSyncing = false;
        console.log('Sincronización completada exitosamente.');
        return { success: true, count: processedCatalog.length };

    } catch (error) {
        isSyncing = false;
        console.error('Error Crítico de sincronización:', error);
        return { success: false, message: error.message };
    }
}

/**
 * Función Auxiliar que descarga el XML crudo mediante HTTPS
 */
function downloadXML(url) {
    return new Promise((resolve, reject) => {
        let data = '';
        https.get(url, (res) => {
            if (res.statusCode !== 200) {
                reject(new Error(`Fallo en la descarga de Jumpseller: Status ${res.statusCode}`));
                return;
            }
            res.on('data', (chunk) => data += chunk);
            res.on('end', () => resolve(data));
        }).on('error', (err) => reject(err));
    });
}

/**
 * Tarea Programada (CRON)
 * '0 0 * * *' -> Se ejecuta todos los días a las 00:00 (Medianoche)
 */
cron.schedule('0 0 * * *', () => {
    console.log('⏳ CRON JOB: Ejecutando sincronización programada de las 00:00 hrs');
    syncCatalog();
}, {
    scheduled: true,
    timezone: "America/Santiago" // Ajustar a huso horario de Chile por la tienda
});

/**
 * API REST
 */

// Obtener productos procesados
app.get('/api/products', async (req, res) => {
    try {
        // Retornar de memoria si está disponible
        if (memoryCache) {
            return res.json({ success: true, data: memoryCache });
        }

        // Leer del disco si existe
        if (fs.existsSync(JSON_CACHE_PATH)) {
            const fileData = await fsPromises.readFile(JSON_CACHE_PATH, 'utf-8');
            memoryCache = JSON.parse(fileData);
            return res.json({ success: true, data: memoryCache });
        }

        // Si no existe nada, forzar sincronización la primera vez
        res.status(503).json({ success: false, message: 'El catálogo se está construyendo por primera vez. Intente en unos segundos.' });
        
        if (!isSyncing) {
            syncCatalog();
        }

    } catch (error) {
        res.status(500).json({ success: false, error: 'Error interno del servidor al obtener catálogo.' });
    }
});

// Forzar Sincronización Manual (Opcional, útil para debug o botón manual)
app.post('/api/sync', async (req, res) => {
    if (isSyncing) {
        return res.status(429).json({ success: false, message: 'Proceso de sincronización en curso. Aguarde.' });
    }
    
    // Asíncrono: respondemos rápido al cliente que inició, y el proceso sigue en background
    res.json({ success: true, message: 'Extracción en proceso (Background) iniciada...' });
    syncCatalog();
});

// Helper: Obtener un customer_id base de la tienda para generar la orden que incluya shipping_address
let fallbackCustomerId = null;
async function getFallbackCustomer(login, token) {
    if (fallbackCustomerId) return fallbackCustomerId;
    return new Promise((resolve) => {
        const https = require('https');
        const options = {
            hostname: 'api.jumpseller.com',
            path: `/v1/customers.json?limit=50&login=${login}&authtoken=${token}`,
            method: 'GET'
        };
        const req = https.request(options, (res) => {
            let body = '';
            res.on('data', chunk => body += chunk);
            res.on('end', () => {
                try {
                    const parsed = JSON.parse(body);
                    if (parsed && parsed.length > 0) {
                        // Buscar uno que tenga shipping_addresses
                        const validCustomer = parsed.find(item => item.customer && item.customer.shipping_addresses && item.customer.shipping_addresses.length > 0);
                        if (validCustomer) {
                            fallbackCustomerId = validCustomer.customer.id;
                            resolve(fallbackCustomerId);
                        } else {
                            // En última instancia si ninguno tiene, usar el primero
                            fallbackCustomerId = parsed[0].customer.id;
                            resolve(fallbackCustomerId);
                        }
                    } else {
                        resolve(null);
                    }
                } catch(e) { resolve(null); }
            });
        });
        req.on('error', () => resolve(null));
        req.end();
    });
}

// Endpoint para crear orden en Jumpseller
app.post('/api/checkout', async (req, res) => {
    try {
        const { cart, discount } = req.body; // cart should be [{id, qty}]

        if (!cart || !Array.isArray(cart) || cart.length === 0) {
            return res.status(400).json({ success: false, message: "El carrito está vacío o es inválido." });
        }

        const productsPayload = cart.map(item => ({
            id: item.id,
            qty: item.qty
        }));

        const JS_LOGIN = '4bc117fb38e1b926395e46356d20965c';
        const JS_AUTH_TOKEN = 'ca4ffade75567f69a144718a62104383';

        const customerId = await getFallbackCustomer(JS_LOGIN, JS_AUTH_TOKEN);
        if (!customerId) {
            return res.status(500).json({ success: false, message: "No se pudo conectar con la tienda para instanciar la sesión." });
        }

        const orderObj = {
            status: "Pending Payment",
            customer: { id: customerId },
            shipping_address: { 
                name: "Cliente", 
                surname: "Cotizador", 
                address: "Por completar", 
                postal: "000000", 
                city: "Santiago", 
                region: "Metropolitana de Santiago",
                country: "CL"
            },
            billing_address: { 
                name: "Cliente", 
                surname: "Cotizador", 
                address: "Por completar", 
                postal: "000000", 
                city: "Santiago", 
                region: "Metropolitana de Santiago",
                country: "CL"
            },
            products: productsPayload
        };
        if (discount && discount > 0) {
            orderObj.discount = discount;
        }

        const orderPayload = JSON.stringify({ order: orderObj });

        const ObjectHttps = require('https');
        const options = {
            hostname: 'api.jumpseller.com',
            path: `/v1/orders.json?login=${JS_LOGIN}&authtoken=${JS_AUTH_TOKEN}`,
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Content-Length': Buffer.byteLength(orderPayload)
            }
        };

        const jsReq = ObjectHttps.request(options, (jsRes) => {
            let body = '';
            jsRes.on('data', chunk => body += chunk);
            jsRes.on('end', () => {
                try {
                    const parsed = JSON.parse(body);
                    if (jsRes.statusCode >= 200 && jsRes.statusCode < 300) {
                        // FORCE checkout_url instead of duplicate_url to avoid cart accumulation
                        return res.json({ success: true, checkout_url: parsed.order.checkout_url });
                    } else {
                        console.error("Jumpseller Error response:", body);
                        return res.status(500).json({ success: false, message: "Error en pasarela de pagos, revise sus productos.", detail: parsed.message || 'Desconocido' });
                    }
                } catch (e) {
                    return res.status(500).json({ success: false, message: "Respuesta inválida de Jumpseller." });
                }
            });
        });

        jsReq.on('error', (e) => {
            console.error('Error contacting Jumpseller API:', e);
            res.status(500).json({ success: false, message: "Error al contactar con Jumpseller." });
        });

        jsReq.write(orderPayload);
        jsReq.end();

    } catch (error) {
        console.error("Checkout Error:", error);
        res.status(500).json({ success: false, message: "Error interno procesando el checkout." });
    }
});

// Información de estado
app.get('/api/status', (req, res) => {
    let lastSync = 'Desconocido';
    if (fs.existsSync(LAST_SYNC_PATH)) {
        lastSync = fs.readFileSync(LAST_SYNC_PATH, 'utf-8');
    }
    
    res.json({
        isSyncing: isSyncing,
        lastSync: lastSync,
        cachedItems: memoryCache ? memoryCache.length : 0
    });
});

/**
 * Iniciando el servidor y carga inicial
 */
app.listen(PORT, () => {
    console.log(`✅ Sairam Backend corriendo en http://localhost:${PORT}`);
    
    // Al botear el servidor, verificar si existe caché. Si no existe, descargar de inmediato.
    if (!fs.existsSync(JSON_CACHE_PATH)) {
        console.log('No se encontró catálogo previo. Iniciando primer volcado de datos...');
        syncCatalog();
    } else {
        // Precargar JSON a memoria para respuestas más rápidas
        fsPromises.readFile(JSON_CACHE_PATH, 'utf-8').then(data => {
            memoryCache = JSON.parse(data);
            console.log(`Catálogo recuperado de caché: ${memoryCache.length} ítems en memoria.`);
        }).catch(err => console.error('Error precargando caché:', err));
    }
});
