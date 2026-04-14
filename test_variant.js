const https = require('https');
const JS_LOGIN = '4bc117fb38e1b926395e46356d20965c';
const JS_AUTH_TOKEN = 'ca4ffade75567f69a144718a62104383';

// To test exactly if a valid dummy variant is required, BUT we saw Abercrombie has NO variants.
const data = JSON.stringify({
  order: {
    status: "Abandoned",
    customer: { id: 13601818 },
    products: [{ id: 3038433, qty: 1 }] // What else to send?
  }
});

console.log("Without variants, we can't send variant_id!");
