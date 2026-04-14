const http = require('http');

const data = JSON.stringify({
  cart: [
    { id: 3038433, qty: 1 }
  ]
});

const options = {
  hostname: 'localhost',
  port: 3000,
  path: `/api/checkout`,
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'Content-Length': Buffer.byteLength(data)
  }
};

const req = http.request(options, res => {
  let body = '';
  res.on('data', d => body += d);
  res.on('end', () => console.log('Response Code:', res.statusCode, '\nResponse Body:', body));
});

req.on('error', error => console.error('Connection error:', error));
req.write(data);
req.end();
