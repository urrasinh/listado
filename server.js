const express = require('express');
const cors = require('cors');
const { XMLParser } = require('fast-xml-parser');
const fsPromises = require('fs/promises');
const path = require('path');

const app = express();
const port = 3000;
app.use(cors());

const TARGET_XML_URL = 'https://app.jumpseller.com/feed-builder/feed?store=d19498e1-e65a-48be-bc5d-3ec3e0e33854&feed=sairamFeed&id=117&store_id=74524';
const XML_FILE_PATH = path.join(__dirname, 'feed.xml');
const FILE_TTL_MS = 24 * 60 * 60 * 1000;

let cachedData = null;
let lastFetchTime = 0;
const CACHE_TTL_MS = 10 * 60 * 1000;

let currentSyncState = {
    isSyncing: false,
    step: 'idle',
    progress: 0,
    message: ''
};
let syncClients = [];

function broadcastProgress(progressUpdate) {
    currentSyncState = { ...currentSyncState, ...progressUpdate };
    const data = `data: ${JSON.stringify(currentSyncState)}\n\n`;
    syncClients.forEach(client => client.write(data));
    console.log(`[Sync] ${currentSyncState.step} - ${currentSyncState.progress}% - ${currentSyncState.message}`);
}

async function syncFeed(forceRefresh = false) {
    if (currentSyncState.isSyncing) return;
    
    try {
        currentSyncState.isSyncing = true;
        
        // 1. Check if we need to download
        let needsDownload = forceRefresh;
        if (!needsDownload) {
            try {
                const stats = await fsPromises.stat(XML_FILE_PATH);
                const age = Date.now() - stats.mtimeMs;
                if (age > FILE_TTL_MS) needsDownload = true;
            } catch (error) {
                needsDownload = true;
            }
        }

        let xmlText = '';

        if (needsDownload) {
            broadcastProgress({ step: 'downloading', progress: 0, message: 'El archivo xml no existe o está desactualizado, recopilando informacion...' });
            
            const response = await fetch(TARGET_XML_URL);
            if (!response.ok) throw new Error(`Failed to fetch XML: ${response.statusText}`);
            
            const totalSize = parseInt(response.headers.get('content-length'), 10) || 15000000; 
            let downloaded = 0;
            const chunks = [];
            
            if (response.body) {
                const reader = response.body.getReader();
                while(true) {
                    const {done, value} = await reader.read();
                    if (done) break;
                    chunks.push(value);
                    downloaded += value.length;
                    const percentage = Math.round((downloaded / totalSize) * 100);
                    // Emit progress but leave 1% room for parsing indication
                    broadcastProgress({ progress: Math.min(percentage, 99) });
                }
                const xmlBuffer = Buffer.concat(chunks);
                xmlText = xmlBuffer.toString('utf-8');
            } else {
                xmlText = await response.text();
            }
            
            await fsPromises.writeFile(XML_FILE_PATH, xmlText, 'utf-8');
            broadcastProgress({ progress: 100, message: 'Descarga completada.' });
        } else {
            broadcastProgress({ step: 'downloading', progress: 100, message: 'Leyendo archivo local...' });
            xmlText = await fsPromises.readFile(XML_FILE_PATH, 'utf-8');
        }

        // 2. Parse XML to JSON
        broadcastProgress({ step: 'parsing', progress: 0, message: 'Procesando catálogo a JSON...' });
        
        // Fast-xml-parser blocks the event loop, so we defer it slightly to let broadcasts flush
        await new Promise(resolve => setTimeout(resolve, 50));
        
        const parser = new XMLParser({
            ignoreAttributes: false,
            attributeNamePrefix: "@_"
        });
        const jsonObj = parser.parse(xmlText);
        
        broadcastProgress({ progress: 50, message: 'Procesando productos...' });
        await new Promise(resolve => setTimeout(resolve, 50));

        let products = jsonObj.products && jsonObj.products.Product ? jsonObj.products.Product : [];
        if (!Array.isArray(products)) products = [products];

        const processedData = [];
        products.forEach(p => {
            const stock = parseInt(p.stock, 10) || 0;
            const status = p.status ? p.status.toLowerCase() : '';
            const name = p.name || '';
            const category = p.categories || p.category || '';
            const isNicho = category.toLowerCase().includes('nicho');

            if (stock >= 1 && status === 'available' && !isNicho) {
                const rawPrice = parseFloat(p.price) || 0;
                const rawDiscount = parseFloat(p.discount) || 0;
                const basePrice = rawPrice + rawDiscount;
                
                processedData.push({
                    name: name,
                    category: category,
                    brand: p.brand || 'Desconocido',
                    sku: p.SKU || p.sku || '',
                    basePrice: basePrice,
                    price7: basePrice * 0.93,
                    price10: basePrice * 0.90,
                    image: p['image-links'] || ''
                });
            }
        });

        cachedData = { success: true, data: processedData };
        lastFetchTime = Date.now();
        
        broadcastProgress({ step: 'idle', progress: 100, message: '¡Catálogo actualizado!', isSyncing: false });

    } catch (error) {
        console.error('Error during sync:', error);
        broadcastProgress({ step: 'error', progress: 0, message: 'Error: ' + error.message, isSyncing: false });
    }
}

// Scheduled Sync at 19:00 locally
setInterval(() => {
    const now = new Date();
    if (now.getHours() === 19 && now.getMinutes() === 0 && now.getSeconds() < 10) {
        if (!currentSyncState.isSyncing) {
            console.log('Cron triggered: Starting daily 19:00 sync');
            syncFeed(true);
        }
    }
}, 10 * 1000); // Check every 10 seconds to catch exact 19:00

// On boot sync if needed
setTimeout(() => syncFeed(false), 2000);

// API Endpoints
app.get('/api/sync-progress', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    
    syncClients.push(res);
    res.write(`data: ${JSON.stringify(currentSyncState)}\n\n`);
    
    req.on('close', () => {
        syncClients = syncClients.filter(c => c !== res);
    });
});

app.get('/api/products', (req, res) => {
    const forceRefresh = req.query.refresh === 'true';

    if (forceRefresh) {
        syncFeed(true);
        return res.json({ success: false, error: 'syncing', message: 'Iniciando forzado...' });
    }

    if (currentSyncState.isSyncing || (!cachedData && forceRefresh)) {
        return res.json({ success: false, error: 'syncing', message: 'Sincronizando...' });
    }

    if (!cachedData || (Date.now() - lastFetchTime > CACHE_TTL_MS)) {
        syncFeed(false);
        return res.json({ success: false, error: 'syncing', message: 'Cargando datos...' });
    }

    res.json(cachedData);
});

app.listen(port, () => {
    console.log(`Sairam Backend server running at http://localhost:${port}`);
    console.log(`API endpoint available at http://localhost:${port}/api/products`);
});
