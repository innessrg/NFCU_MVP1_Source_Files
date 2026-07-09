/**
 * GatewayScript: Get Attachment Content-Type and Route to AMQP
 *
 * Purpose:
 *   Retrieve the Content-Type of the first attachment and route to AMQP queue
 *   Uses session.input.attachment.get() API
 *
 * Prerequisites:
 *   - Multi-Protocol Gateway must have attachment parsing enabled
 *   - AMQP Backend object named "ActiveMQ" configured in DataPower
 *
 * Use in: Multi-Protocol Gateway Request Rule
 */

var sm = require('service-metadata');

// Get the Content-Type of the first attachment (index 0)
session.input.attachment.get(0, 'content-type', function(error, value) {
    if (error) {
        console.error('Error getting attachment content-type: ' + error);
        session.reject('AttachmentError', error);
    } else {
        console.info('Attachment Content-Type: ' + value);
        
        // Route to AMQP backend
        sm.routingUrl = 'amqp-broker://ActiveMQ?to=DP.E3.DOW.OUTBOUND';
        console.info('Routing to: ' + sm.routingUrl);
    }
});

// Made with Bob