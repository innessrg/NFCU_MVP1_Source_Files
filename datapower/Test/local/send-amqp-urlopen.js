/**
 * GatewayScript: Send to AMQP using urlopen + skipBackside
 *
 * Purpose:
 *   Routes HTTP requests to an AMQP queue (ActiveMQ/RabbitMQ) using urlopen
 *   with skipBackside=true. Sets AMQP properties (correlation-id, app_id,
 *   application properties) and passes the full message body unchanged.
 *
 * How It Works:
 *   1. Sets sm.mpgw.skipBackside = true — DataPower does not call the backend
 *      via the normal routing mechanism; urlopen handles the AMQP call directly
 *   2. Reads the Filename HTTP header
 *   3. Generates a UUID v4 for correlation-id
 *   4. Reads the full request body as a buffer
 *   5. Posts the buffer to the AMQP queue via urlopen with AMQP properties
 *   6. Returns HTTP 200 with no body
 *
 * AMQP Properties Set:
 *   correlation-id  — UUID v4 generated per message
 *   app_id          — filename (via AMQPGroupId)
 *   headers.Filename — filename (via AMQPApplicationProperties)
 *
 * Configuration Required:
 *   - AMQP Backend object named "ActiveMQ" configured in DataPower
 *   - Multi-Protocol Gateway with this script in Request Rule
 *
 * Input (HTTP Request):
 *   POST /service
 *   Headers:
 *     Filename: CBERF.eft
 *   Body: multipart/form-data (file content + all parts)
 *
 * Output (AMQP Message):
 *   Queue: DP.E3.DOW.OUTBOUND
 *   Properties:
 *     correlation-id: <uuid>
 *     app_id: CBERF.eft
 *     headers.Filename: CBERF.eft
 *   Body: multipart/form-data (all parts, unchanged)
 *
 * Author: Bob (AI Assistant)
 * Date: 2026-03-01
 */

var urlopen = require('urlopen');
var amqp = require('amqp');
var sm = require('service-metadata');
var hm = require('header-metadata');

// Skip the normal backend routing — urlopen handles the AMQP call directly
sm.mpgw.skipBackside = true;

// Read the Filename HTTP header
var filename = hm.current.get('Filename') || 'no-filename-provided.eft';

console.info('Received Filename header: ' + filename);

// Generate a UUID v4 for the correlation-id
function generateUUID() {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
        var r = Math.random() * 16 | 0;
        var v = c === 'x' ? r : (r & 0x3 | 0x8);
        return v.toString(16);
    });
}
var correlationId = generateUUID();

console.info('Generated correlation-id: ' + correlationId);

// Encode custom AMQP application properties
var encodedProperties = amqp.encodeProperties({ 'Filename': filename });

// Read the full request body as a buffer and send to AMQP
session.input.readAsBuffer(function(error, buffer) {
    if (error) {
        console.error('Error reading input: ' + error);
        session.output.write(JSON.stringify({ status: 'error', message: 'Error reading input' }));
        return;
    }

    console.info('Read input buffer, size: ' + buffer.length + ' bytes');

    // Read Content-Type from the incoming HTTP request and pass it to the AMQP message
    var contentType = hm.current.get('Content-Type') || 'application/octet-stream';

    var options = {
        target: 'amqp-broker://ActiveMQ?to=DP.E3.DOW.OUTBOUND2',
        method: 'POST',
        contentType: contentType,
        headers: {
            'AMQPCorrelationId': correlationId,
             'AMQPMsgId': filename,
            'AMQPGroupId': filename,
            'AMQPApplicationProperties': encodedProperties
        },
        data: buffer
    };

    urlopen.open(options, function(error, response) {
        if (error) {
            console.error('AMQP Error: ' + JSON.stringify(error));
            hm.response.statusCode = '500 Internal Server Error';
            session.output.write('');
        } else {
            console.info('Message sent to AMQP queue. correlation-id: ' + correlationId);
            var responseStatusCode = response.statusCode;
            console.info('AMQP response status: ' + responseStatusCode);
            hm.response.statusCode = '200 OK';
            session.output.write('');
        }
    });
});

// Made with Bob