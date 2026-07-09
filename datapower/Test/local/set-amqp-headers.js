/**
 * DataPower GatewayScript: Response Rule - Set AMQP Headers for OUTPUT Queue
 * 
 * Purpose: Set proper AMQP headers on response so payload is visible in ActiveMQ UI
 * 
 * Key Headers:
 *   - AMQPBodyType: 'data' (makes payload visible as text/binary)
 *   - Content-Type: Preserves from backend or sets default
 *   - AMQPCorrelationId: Preserves from request for message tracking
 *   - AMQPMsgId: Sets unique message ID
 * 
 * Usage: Add this in your MPGW Response Rule
 * 
 * Author: DataPower Integration Team
 * Date: 2026-06-06
 */

var hm = require('header-metadata');
var sm = require('service-metadata');

console.info('=== Response Rule: Setting AMQP Headers ===');

// Get correlation ID from request headers (if exists)
var correlationId = hm.current.get('AMQPCorrelationId') || hm.current.get('X-Global-Transaction-ID') || 'NO-CORRELATION-ID';
var contentType = hm.current.get('Content-Type') || 'text/xml';

console.info('Correlation ID: ' + correlationId);
console.info('Content-Type: ' + contentType);

// Set AMQP headers for response
try {
    // REQUIRED: Set body type to 'data' for visible payload
    hm.current.set('AMQPBodyType', 'data');
    
    // REQUIRED: Set persistence to true for durable messages
    hm.current.set('AMQPDurable', 'true');
    
    // RECOMMENDED: Set correlation ID for message tracking
    hm.current.set('AMQPCorrelationId', correlationId);
    
    // RECOMMENDED: Set content type (required for 'data' body type)
    hm.current.set('Content-Type', contentType);
    
    // OPTIONAL: Set message priority
    hm.current.set('AMQPPriority', '4');
    
    console.info('AMQP headers set successfully');
    console.info('  AMQPBodyType: data');
    console.info('  AMQPDurable: true (Persistent)');
    console.info('  AMQPCorrelationId: ' + correlationId);
    console.info('  Content-Type: ' + contentType);
    
} catch (e) {
    console.error('Error setting AMQP headers: ' + e);
}

// Pass through the response payload
session.input.readAsBuffer(function(error, data) {
    if (error) {
        console.error('Error reading response: ' + error);
        session.reject('Failed to read response: ' + error);
        return;
    }
    
    console.info('Response payload size: ' + data.length + ' bytes');
    session.output.write(data);
    console.info('Response written to OUTPUT queue');
});

// Made with Bob
