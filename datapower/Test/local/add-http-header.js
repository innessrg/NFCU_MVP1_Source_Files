// DataPower GatewayScript to add HTTP headers

// Get the header metadata module
var hm = require('header-metadata');

// Add custom HTTP headers to the request
hm.current.set('X-Custom-Header', 'CustomValue');
hm.current.set('X-Transaction-ID', '12345');
hm.current.set('X-Source-System', 'DataPower');
hm.current.set('X-Timestamp', new Date().toISOString());

// Log the action
console.log('Added custom HTTP headers to request');

// Made with Bob
