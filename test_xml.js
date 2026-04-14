const { XMLParser } = require('fast-xml-parser');
const https = require('https');

const XML_URL = 'https://app.jumpseller.com/feed-builder/feed?store=d19498e1-e65a-48be-bc5d-3ec3e0e33854&feed=sairamFeed_2026&id=812&store_id=74524';

https.get(XML_URL, (res) => {
    let data = '';
    res.on('data', chunk => data += chunk);
    res.on('end', () => {
        const parser = new XMLParser({ ignoreAttributes: false, parseTagValue: true, processEntities: false });
        const parsed = parser.parse(data);
        console.log(JSON.stringify(parsed.products.Product[0], null, 2));
    });
});
