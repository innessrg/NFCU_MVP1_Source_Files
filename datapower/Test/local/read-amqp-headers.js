// GatewayScript to read AMQP message with custom headers from RabbitMQ
// Use in Request Rule of Multi-Protocol Gateway (AMQP Handler)
var hm = require('header-metadata');
var amqp = require('amqp');
var sm = require('service-metadata');
sm.mpgw.skipBackside = true;

console.info('Reading AMQP message with headers');

// Read AMQP Application Properties (custom headers)
var hdrApplicationProperties = hm.current.get('AMQPApplicationProperties');

if (hdrApplicationProperties) {
    console.info('AMQPApplicationProperties found (base-64 encoded)');
    
    // Decode the base-64 encoded properties
    var properties = amqp.decodeProperties(hdrApplicationProperties);
    
    console.info('Decoded AMQP properties: ' + JSON.stringify(properties));
    
    // Access individual properties
    var filename = properties['Filename'] || 'unknown';
    var correlationId = properties['correlation-id'] || 'unknown';
    var sourceSystem = properties['source-system'] || 'unknown';
    var timestamp = properties['timestamp'] || 'unknown';
    
    console.info('Filename: ' + filename);
    console.info('Correlation-ID: ' + correlationId);
    console.info('Source-System: ' + sourceSystem);
    console.info('Timestamp: ' + timestamp);
    
    // Set as HTTP headers for downstream processing
    hm.response.set('X-AMQP-Filename', filename);
    hm.response.set('X-AMQP-Correlation-ID', correlationId);
    hm.response.set('X-AMQP-Source-System', sourceSystem);
    hm.response.set('X-AMQP-Timestamp', timestamp);
    
} else {
    console.warn('No AMQPApplicationProperties found in message');
}

// Read other AMQP standard properties
var msgId = hm.current.get('AMQPMsgId');
var userId = hm.current.get('AMQPUserId');
var contentType = hm.current.get('Content-Type');

console.info('AMQP Message ID: ' + msgId);
console.info('AMQP User ID: ' + userId);
console.info('Content-Type: ' + contentType);

// Read the message payload
session.input.readAsBuffer(function(error, buffer) {
    if (error) {
        console.error('Error reading message: ' + error);
        session.output.write('Error reading message');
        return;
    }
    
    console.info('Message payload size: ' + buffer.length + ' bytes');
    
    // Pass the message through or process it
    session.output.write(buffer);
});

// Made with Bob
