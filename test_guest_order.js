const https = require('https');
const JS_LOGIN = '4bc117fb38e1b926395e46356d20965c';
const JS_AUTH_TOKEN = 'ca4ffade75567f69a144718a62104383';

const data = JSON.stringify({
  order: {
    customer: {
      email: "cotizacion" + Math.floor(Math.random()*1000) + "@sairam.cl",
      name: "Invitado"
    },
    products: [{ id: 3038433, qty: 1 }]
  }
});

const options = {
  hostname: 'api.jumpseller.com',
  path: `/v1/orders.json?login=${JS_LOGIN}&authtoken=${JS_AUTH_TOKEN}`,
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'Content-Length': Buffer.byteLength(data)
  }
};

const req = https.request(options, res => {
  let body = '';
  res.on('data', d => body += d);
  res.on('end', () => console.log('Response Code:', res.statusCode, '\nResponse Body:', body));
});
req.write(data); req.end();
