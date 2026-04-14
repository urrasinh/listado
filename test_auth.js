const https = require('https');

const login = "4bc117fb38e1b926395e46356d20965c";
const token = "ca4ffade75567f69a144718a62104383";

const options = {
  hostname: 'api.jumpseller.com',
  path: `/v1/store/info.json?login=${login}&authtoken=${token}`,
  method: 'GET',
  headers: {
    'Content-Type': 'application/json'
  }
};

const req = https.request(options, res => {
  let body = '';
  res.on('data', d => body += d);
  res.on('end', () => console.log('Response:', body));
});

req.on('error', error => {
  console.error(error);
});

req.end();
