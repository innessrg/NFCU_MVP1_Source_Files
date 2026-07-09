// GatewayScript to post message to AMQP terminus (no response expected)
var urlopen = require('urlopen');

// Skip backend call - handle response locally (post to terminus pattern)
var sm = require('service-metadata');
sm.mpgw.skipBackside = true;

// Read the input message as buffer
session.input.readAsBuffer(function(error, buffer) {
    if (error) {
        console.error('Error reading input: ' + error);
        session.output.write('Error reading input');
        return;
    }
    
    console.info('Sending JSON buffer to AMQP, size: ' + buffer.length + ' bytes');
    
    // AMQP configuration - post to terminus, no response expected
    var amqpUrl = 'amqp-broker://ActiveMQ?to=DP.E3.DOW.OUTBOUND';
    
    var options = {
        target: amqpUrl,
        data: buffer,
        contentType: 'application/json'
    };
    
    // Post message to AMQP terminus (no response expected)
    urlopen.open(options, function(error, response) {
        if (error) {
            console.error('AMQP Error: ' + JSON.stringify(error));
        } else {
            console.info('Message sent to AMQP queue');
        }
    });
    
    // Return immediate acknowledgment
    session.output.write('Message sent to AMQP queue');
});


