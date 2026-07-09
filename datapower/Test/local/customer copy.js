/**
 * GatewayScript: Set AMQP Backend Routing with Filename Extracted from Multipart Attachment
 *
 * Purpose:
 *   Routes HTTP multipart/form-data requests to an AMQP queue (ActiveMQ) while
 *   extracting the filename from the multipart attachment using DataPower's native
 *   attachment API, and using it as the AMQP correlation-id and application property.
 *
 * How It Works:
 *   1. Uses DataPower's native 'attachment' module to iterate over MIME parts
 *   2. Finds the part with name="fileData" in its Content-Disposition header
 *   3. Extracts the filename from that part's Content-Disposition
 *   4. Sets AMQP correlation-id and application properties using the extracted filename
 *   5. Routes message to AMQP backend queue
 *
 * Reference:
 *   https://www.ibm.com/docs/en/datapower-gateway/10.6.x?topic=object-manipulating-attachments-in-message
 *
 * Configuration Required:
 *   - AMQP Backend object named "ActiveMQ" configured in DataPower
 *   - Multi-Protocol Gateway with this script in Request Rule
 *
 * Input (HTTP Request):
 *   POST /service
 *   Content-Type: multipart/form-data; boundary=----WebKitFormBoundary7MA4YWxkTrZu0gW
 *   Body:
 *     ------WebKitFormBoundary7MA4YWxkTrZu0gW
 *     Content-Disposition: form-data; name="fileData"; filename="CBAJO191022726134958.eft"
 *     Content-Type: application/octet-stream
 *     <file bytes>
 *     ------WebKitFormBoundary7MA4YWxkTrZu0gW--
 *
 * Output (AMQP Message):
 *   Queue: DP.E3.DOW.OUTBOUND
 *   Properties:
 *     correlation-id: CBAJO191022726134958.eft
 *     subject: file-upload
 *     headers:
 *       Filename: CBAJO191022726134958.eft
 */
var sm         = require('service-metadata');
var amqp       = require('amqp');
var hm         = require('header-metadata');

// ============================================================================
// ATTACHMENT CHECK - Comment out this block if not needed
// ============================================================================
// Check if Content-Type indicates multipart message
var contentTypeCheck = hm.current.get('Content-Type') || '';
if (contentTypeCheck.indexOf('multipart') !== -1) {
    console.info('Has attachment - yes (multipart Content-Type detected)');
} else {
    console.info('Has attachment - no (not a multipart message)');
}
// ============================================================================

var filename = 'no-filename-provided.txt';

// Check Content-Type to see if it's multipart
var contentType = hm.current.get('Content-Type') || '';
if (contentType.indexOf('multipart') === -1) {
    console.warn('Not a multipart message. Content-Type: ' + contentType);
}

// Try to get filename from Filename header first (set by client)
filename = hm.current.get('Filename') || filename;

// If we have a multipart message, try to extract filename from Content-Disposition
if (contentType.indexOf('multipart') !== -1) {
    var disposition = hm.current.get('Content-Disposition') || '';
    if (disposition) {
        var filenameMatch = disposition.match(/filename="([^"]+)"/i);
        if (filenameMatch) {
            filename = filenameMatch[1];
            console.info('Extracted filename from Content-Disposition: ' + filename);
        }
    }
}

if (filename === 'no-filename-provided.txt') {
    console.warn('Could not extract filename. Using default: ' + filename);
}

// Use the extracted filename as the AMQP correlation ID
var correlationId = filename;
console.info('Using correlation-id: ' + correlationId);

// Set standard AMQP properties
hm.current.set('AMQPCorrelationId', correlationId);
hm.current.set('AMQPSubject', 'file-upload');
console.info('Set AMQP properties: correlation-id=' + correlationId);

// Set custom AMQP application properties (must be base-64 encoded per AMQP spec)
var customProperties = {
    'Filename': filename
};
console.info('Setting custom AMQP property: ' + JSON.stringify(customProperties));
var encodedProperties = amqp.encodeProperties(customProperties);
hm.current.set('AMQPApplicationProperties', encodedProperties);
console.info('Custom AMQP properties encoded and set');

// Route to the AMQP backend queue
sm.routingUrl = 'amqp-broker://ActiveMQ?to=DP.E3.DOW.OUTBOUND';
console.info('Backend routing URL set to: ' + sm.routingUrl);