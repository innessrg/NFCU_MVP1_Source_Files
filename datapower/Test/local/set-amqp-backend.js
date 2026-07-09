/**
 * GatewayScript: Set AMQP Backend Routing with Custom Headers
 *
 * Purpose:
 *   Routes HTTP requests to an AMQP queue (ActiveMQ/RabbitMQ) while preserving
 *   custom headers from the HTTP request as AMQP application properties.
 *
 * Use Case:
 *   Pass file metadata (e.g., filename, correlation-id) from HTTP clients to
 *   AMQP consumers for downstream processing.
 *
 * How It Works:
 *   1. Reads HTTP headers (Filename, X-Correlation-ID) from incoming request
 *   2. Sets standard AMQP properties (correlation-id, subject, content-type)
 *   3. Encodes custom headers as AMQP application properties
 *   4. Routes message to AMQP backend queue
 *
 * Configuration Required:
 *   - AMQP Backend object named "ActiveMQ" configured in DataPower
 *   - Multi-Protocol Gateway with this script in Request Rule
 *
 * Input (HTTP Request):
 *   POST /service
 *   Headers:
 *     Filename: testfile.eft
 *     X-Correlation-ID: 12345
 *   Body: {"message": "test"}
 *
 * Output (AMQP Message):
 *   Queue: DP.E3.DOW.OUTBOUND
 *   Properties:
 *     correlation-id: 12345
 *     subject: file-upload
 *     content-type: application/json
 *     headers:
 *       Filename: testfile.eft
 *   Body: {"message": "test"}
 *
 *
 */
 
var sm = require('service-metadata');
var amqp = require('amqp');
var hm = require('header-metadata');
 
// Read incoming HTTP headers
var filename = hm.current.get('Filename') || 'no-filename-provided.txt';
var correlationId = hm.current.get('X-Correlation-ID') || Date.now().toString();
 
console.info('Received Filename header: ' + filename);
console.info('Received Correlation-ID: ' + correlationId);
 
// Set standard AMQP properties using direct DataPower header mapping
hm.current.set('AMQPCorrelationId', correlationId);
hm.current.set('AMQPSubject', 'file-upload');
 
console.info('Set standard AMQP properties: correlation-id=' + correlationId);
 
// Set custom AMQP application properties (must be encoded)
var customProperties = {
    'Filename': filename
};
 
console.info('Setting custom AMQP property: ' + JSON.stringify(customProperties));
 
// Encode custom properties to base-64 as required by AMQP
var encodedProperties = amqp.encodeProperties(customProperties);
 
// Set encoded custom properties using current context
hm.current.set('AMQPApplicationProperties', encodedProperties);
 
console.info('Custom AMQP properties encoded and set on current context');
 
// Note: Content-Type will be set automatically by DataPower based on message content
// If you need to override it, uncomment the line below:
// hm.current.set('Content-Type', 'application/json');
 
// Set the AMQP broker URL as the backend routing URL
sm.routingUrl = 'amqp-broker://ActiveMQ?to=DP.E3.DOW.OUTBOUND';
 
console.info('Backend routing URL set to: ' + sm.routingUrl);