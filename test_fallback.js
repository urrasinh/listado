const https = require('https');
let fallbackCustomerId = null;
async function getFallbackCustomer(login, token) {
    if (fallbackCustomerId) return fallbackCustomerId;
    return new Promise((resolve) => {
        const https = require('https');
        const options = {
            hostname: 'api.jumpseller.com',
            path: `/v1/customers.json?limit=1&login=${login}&authtoken=${token}`,
            method: 'GET'
        };
        const req = https.request(options, (res) => {
            let body = '';
            res.on('data', chunk => body += chunk);
            res.on('end', () => {
                try {
                    const parsed = JSON.parse(body);
                    console.log("Customer response:", JSON.stringify(parsed));
                    if (parsed && parsed.length > 0 && parsed[0].customer) {
                        fallbackCustomerId = parsed[0].customer.id;
                        resolve(fallbackCustomerId);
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
const JS_LOGIN = '4bc117fb38e1b926395e46356d20965c';
const JS_AUTH_TOKEN = 'ca4ffade75567f69a144718a62104383';
getFallbackCustomer(JS_LOGIN, JS_AUTH_TOKEN).then(console.log);
