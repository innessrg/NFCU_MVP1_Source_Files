/**
 * DataPower GatewayScript: Decode AMQP Message with Header Reading
 *
 * Purpose: Decode AMQP-encoded message to extract the raw payload AND read metadata
 * This decodes AMQP Type System encoding and removes AMQP framing to get the raw message body
 * while also logging AMQP headers for visibility and future use
 *
 * Usage: Add this as the FIRST action in your MPGW processing policy
 * Place it BEFORE any XML parsing or transformation actions
 *
 * What This Does:
 * 1. Reads AMQP Application Properties (custom headers like Filename, correlation-id)
 * 2. Reads AMQP standard properties (Message ID, User ID, etc.)
 * 3. Logs all metadata for debugging and tracking
 * 4. Decodes the AMQP message body to extract raw payload
 * 5. Outputs the decoded payload for downstream processing
 *
 * Note: Headers are READ and LOGGED but NOT SET on output
 * This provides visibility without modifying the message flow
 *
 * Author: DataPower Integration Team
 * Date: 2026-06-06
 */

var amqp = require('amqp');
var hm = require('header-metadata');

console.info('=== AMQP Message Decode with Header Reading ===');

// Read AMQP Application Properties (custom headers)
var hdrApplicationProperties = hm.current.get('AMQPApplicationProperties');
if (hdrApplicationProperties) {
    try {
        var properties = amqp.decodeProperties(hdrApplicationProperties);
        console.info('AMQP Application Properties: ' + JSON.stringify(properties));
    } catch (e) {
        console.warn('Failed to decode AMQPApplicationProperties: ' + e.toString());
    }
} else {
    console.info('No AMQPApplicationProperties found');
}

// Read AMQP standard properties
var msgId = hm.current.get('AMQPMsgId');
var correlationId = hm.current.get('AMQPCorrelationId');
var userId = hm.current.get('AMQPUserId');
var groupId = hm.current.get('AMQPGroupId');
var contentType = hm.current.get('Content-Type');

console.info('AMQP Standard Properties:');
if (msgId) console.info('  - Message ID: ' + msgId);
if (correlationId) console.info('  - Correlation ID: ' + correlationId);
if (userId) console.info('  - User ID: ' + userId);
if (groupId) console.info('  - Group ID (app_id): ' + groupId);
if (contentType) console.info('  - Content-Type: ' + contentType);

// Now unwrap the message body
session.input.readAsBuffer(function(error, data) {
    if (error) {
        console.error('Error reading input buffer: ' + error);
        session.reject('Failed to read input: ' + error);
        return;
    }
    
    try {
        // Log the raw input size for debugging
        console.info('Raw AMQP message size: ' + data.length + ' bytes');
        
        // Use the AMQP Reader to properly decode AMQP framing
        var reader = new amqp.types.Reader(data);
        var value = reader.read();
        
        // Log the AMQP value type for debugging
        if (value && value.descriptor) {
            console.info('AMQP descriptor: ' + value.descriptor.name);
        }
        
        // Unwrap the AMQP described type to get the actual payload
        var actualValue = amqp.types.unwrap(value);
        
        // Log the unwrapped value type
        console.info('Unwrapped value type: ' + typeof actualValue);
        
        if (typeof actualValue === 'string') {
            console.info('Payload is a string, length: ' + actualValue.length);
        } else if (Buffer.isBuffer(actualValue)) {
            console.info('Payload is a Buffer, length: ' + actualValue.length);
        }
        
        // Write the unwrapped value (the actual XML payload)
        session.output.write(actualValue);
        
        console.info('Successfully decoded AMQP message');
        console.info('=== End AMQP Message Processing ===');
        
    } catch (e) {
        console.error('Error decoding AMQP message: ' + e.toString());
        console.error('Stack trace: ' + e.stack);
        session.reject('Failed to decode AMQP message: ' + e.toString());
    }
});

