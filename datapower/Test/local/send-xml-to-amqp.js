/**
 * GatewayScript: Set AMQP Backend Routing with Application Properties
 *
 * Purpose:
 *   Routes HTTP requests to an AMQP queue (ActiveMQ), carrying the
 *   Filename HTTP header as an AMQP application property.
 *
 * How It Works:
 *   1. Reads the Filename HTTP header from the incoming request
 *   2. Encodes it as an AMQP application property using amqp.encodeProperties()
 *   3. Sets AMQPApplicationProperties on the message — visible to consumers
 *      as named key-value pairs (e.g. properties.headers['Filename'])
 *   4. Routes the full multipart message body (all parts, unchanged) to the queue
 *
 * AMQP Property Mapping (confirmed via testing):
 *   AMQPApplicationProperties → application properties map  ✅
 *   AMQPGroupId               → app_id  ✅  (unexpected mapping — not group_id)
 *   AMQPMsgId                 → (silently ignored — message-id remains None)  ❌
 *   AMQPSubject               → (silently ignored)  ❌
 *   AMQPUserId                → (silently ignored)  ❌
 *   AMQPTo                    → (silently ignored)  ❌
 *
 * Configuration Required:
 *   - AMQP Backend object named "ActiveMQ" configured in DataPower
 *   - Multi-Protocol Gateway with this script in Request Rule
 *
 * Input (HTTP Request):
 *   POST /service
 *   Headers:
 *     Filename: CBAJO191022726134958.eft
 *   Body: multipart/form-data (file content + all parts)
 *
 * Output (AMQP Message):
 *   Queue: DP.E3.DOW.OUTBOUND
 *   Application Properties:
 *     Filename: CBAJO191022726134958.eft
 *   Body: multipart/form-data (all parts, unchanged)
 *
 * Author: Bob (AI Assistant)
 * Date: 2026-02-27
 */

var sm = require('service-metadata');
var amqp = require('amqp');
var hm = require('header-metadata');

// Read the Filename HTTP header
var filename = hm.current.get('Filename') || 'no-filename-provided.eft';

console.info('Received Filename header: ' + filename);

// Generate a UUID v4 for the correlation-id
// DataPower has no built-in uuid module; generate using Math.random()
function generateUUID() {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
        var r = Math.random() * 16 | 0;
        var v = c === 'x' ? r : (r & 0x3 | 0x8);
        return v.toString(16);
    });
}
var correlationId = generateUUID();

console.info('Generated correlation-id: ' + correlationId);

// Set the correlation-id on the AMQP message
hm.current.set('AMQPCorrelationId', correlationId);

// Encode the filename as an AMQP application property.
// amqp.encodeProperties() serializes the object into the format DataPower
// expects for AMQPApplicationProperties.
// Consumers will see this as: properties.headers['Filename']
var customProperties = {
    'Filename': filename
};

var encodedProperties = amqp.encodeProperties(customProperties);
hm.current.set('AMQPApplicationProperties', encodedProperties);

// Also set AMQPGroupId to the filename — maps to app_id on the queue
hm.current.set('AMQPGroupId', filename);

console.info('AMQP correlation-id set to: ' + correlationId);
console.info('AMQP application property Filename set to: ' + filename);
console.info('AMQP AMQPGroupId (app_id) set to: ' + filename);

// Set the AMQP broker URL as the backend routing URL
sm.routingUrl = 'amqp-broker://ActiveMQ?to=DP.E3.DOW.OUTBOUND';

console.info('Backend routing URL set to: ' + sm.routingUrl);

// Made with Bob
