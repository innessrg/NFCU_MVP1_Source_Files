// GatewayScript for Response Rule - Format acknowledgment response
var hm = require('header-metadata');

// Read the response that was written in the request rule
session.input.readAsJSON(function(error, json) {
    
    // Create a formatted JSON response
    var response = {
        status: 'success',
        message: 'Message sent to AMQP queue',
        timestamp: new Date().toISOString(),
        details: {
            queue: 'DP.E3.DOW.OUTBOUND',
            broker: 'ActiveMQ'
        }
    };
    
    // Set response headers
    hm.response.set('Content-Type', 'application/json');
    hm.response.statusCode = '200 OK';
    
    // Write formatted response
    session.output.write(response);
    
    console.info('Response sent to client');
});

// Made with Bob
