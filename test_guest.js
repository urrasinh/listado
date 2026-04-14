
const https = require('https');
const req = https.request({
    hostname: 'api.jumpseller.com',
    path: '/v1/customers.json?limit=5&login=4bc117fb38e1b926395e46356d20965c&authtoken=ca4ffade75567f69a144718a62104383',
    method: 'GET'
}, res => {
    let body = '';
    res.on('data', d => body += d);
    res.on('end', () => console.log(JSON.stringify(JSON.parse(body)[0].customer.shipping_addresses[0], null, 2)));
});
req.end();

