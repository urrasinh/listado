const https = require('https');

const data = JSON.stringify({
  customer: {
    email: "cliente.cotizador@sairam.cl",
    name: "Cotizador",
    surname: "Sairam",
    billing_address: {
      name: "Cotizador",
      surname: "Sairam",
      address: "En tienda",
      city: "Santiago",
      municipality: "Santiago",
      country: "CL",
      region: "RM"
    },
    shipping_address: {
      name: "Cotizador",
      surname: "Sairam",
      address: "En tienda",
      city: "Santiago",
      municipality: "Santiago",
      country: "CL",
      region: "RM"
    }
  }
});

const JS_LOGIN = '4bc117fb38e1b926395e46356d20965c';
const JS_AUTH_TOKEN = 'ca4ffade75567f69a144718a62104383';

const options = {
  hostname: 'api.jumpseller.com',
  path: `/v1/customers.json?login=${JS_LOGIN}&authtoken=${JS_AUTH_TOKEN}`,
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
