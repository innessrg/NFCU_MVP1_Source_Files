/**
 * DataPower GatewayScript: Error Handler - Decode AMQP and Set Headers
 * 
 * Purpose: Combined error handler that:
 * 1. Safely decodes AMQP messages (or passes through plain text)
 * 2. Sets AMQP headers for error queue routing
 * 3. Writes payload to error queue
 * 
 * USE THIS IN ERROR RULES
 * 
 * Problem Solved: 
 * - RangeError: Out of bounds when trying to decode non-AMQP data
 * - Error handlers receiving already-decoded data
 * - Missing AMQP headers on error queue messages
 * 
 * What This Does:
 * 1. Detects if input is AMQP-encoded or plain text/XML
 * 2. Decodes AMQP if needed (or passes through if plain text)
 * 3. Sets AMQP headers (AMQPBodyType, AMQPDurable, etc.)
 * 4. Writes payload to error queue
 * 
 * Configuration:
 * - DEFAULT_CONTENT_TYPE: Change if your error messages are not XML
 * - DEFAULT_PRIORITY: Change message priority (0-9, 4=normal)
 * - CORRELATION_ID_FALLBACK: Change default correlation ID
 * 
 * Author: DataPower Integration Team
 * Date: 2026-06-06
 */

// ============================================================================
// CONFIGURATION - Modify these constants as needed
// ============================================================================
var DEFAULT_CONTENT_TYPE = 'text/xml';           // Default content type for error messages
var DEFAULT_PRIORITY = '4';                      // AMQP priority (0-9, 4=normal)
var CORRELATION_ID_FALLBACK = 'ERROR-NO-CORR-ID'; // Fallback if no correlation ID found

// ============================================================================
// MAIN SCRIPT - No changes needed below this line
// ============================================================================
var amqp = require('amqp');
var hm = require('header-metadata');

console.info('=== Error Handler: Decode AMQP + Set Headers ===');

/**
 * Detects if buffer contains plain text (XML/JSON/ASCII) or AMQP encoding
 * @param {Buffer} buffer - Input buffer to check
 * @returns {boolean} - True if plain text, false if likely AMQP-encoded
 */
function isPlainTextContent(buffer) {
    if (buffer.length === 0) {
        return true;
    }
    
    var firstByte = buffer[0];
    
    // Check for common plain text indicators:
    // 0x3c = '<' (XML)
    // 0x7b = '{' (JSON)
    // 0x20-0x7E = printable ASCII
    return (firstByte === 0x3c) ||  // XML
           (firstByte === 0x7b) ||  // JSON
           (firstByte >= 0x20 && firstByte <= 0x7E); // ASCII
}

/**
 * Attempts to decode AMQP message, returns original data if decode fails
 * @param {Buffer} data - AMQP-encoded buffer
 * @returns {Buffer|String} - Decoded payload or original data
 */
function decodeAMQPSafely(data) {
    try {
        var payload = amqp.decode(data);
        console.info('Successfully decoded AMQP message');
        console.info('Decoded payload type: ' + typeof payload);
        
        if (Buffer.isBuffer(payload)) {
            console.info('Payload is Buffer, length: ' + payload.length);
        } else if (typeof payload === 'string') {
            console.info('Payload is string, length: ' + payload.length);
        }
        
        return payload;
    } catch (decodeError) {
        console.warn('AMQP decode failed: ' + decodeError.toString());
        console.warn('Using original data as-is');
        return data;
    }
}

/**
 * Sets AMQP headers for error queue routing
 */
function setAMQPHeaders() {
    try {
        // REQUIRED: Set body type to 'data' for visible payload
        hm.current.set('AMQPBodyType', 'data');
        
        // REQUIRED: Set persistence to true for durable messages
        hm.current.set('AMQPDurable', 'true');
        
        // RECOMMENDED: Preserve or set correlation ID for tracking
        var correlationId = hm.current.get('AMQPCorrelationId') || 
                           hm.current.get('X-Global-Transaction-ID') || 
                           CORRELATION_ID_FALLBACK;
        hm.current.set('AMQPCorrelationId', correlationId);
        
        // RECOMMENDED: Set content type for consumer applications
        var contentType = hm.current.get('Content-Type') || DEFAULT_CONTENT_TYPE;
        hm.current.set('Content-Type', contentType);
        
        // OPTIONAL: Set message priority
        hm.current.set('AMQPPriority', DEFAULT_PRIORITY);
        
        console.info('AMQP headers set for error queue:');
        console.info('  AMQPBodyType: data');
        console.info('  AMQPDurable: true');
        console.info('  AMQPCorrelationId: ' + correlationId);
        console.info('  Content-Type: ' + contentType);
        console.info('  AMQPPriority: ' + DEFAULT_PRIORITY);
        
    } catch (headerError) {
        console.warn('Failed to set AMQP headers: ' + headerError.toString());
        // Continue anyway - payload can still be sent
    }
}

// ============================================================================
// MAIN PROCESSING
// ============================================================================
session.input.readAsBuffer(function(error, data) {
    if (error) {
        console.error('Error reading input: ' + error);
        session.reject('Failed to read input: ' + error);
        return;
    }
    
    try {
        console.info('Input buffer size: ' + data.length + ' bytes');
        
        // Safety check for empty buffer
        if (data.length === 0) {
            console.warn('Empty input buffer - passing through');
            session.output.write(data);
            return;
        }
        
        // Detect content type and decode if necessary
        var firstByte = data[0];
        console.info('First byte (hex): 0x' + firstByte.toString(16));
        
        var payload;
        if (isPlainTextContent(data)) {
            console.info('Detected plain text/XML/JSON - no AMQP decode needed');
            payload = data;
        } else {
            console.info('Detected potential AMQP encoding - attempting decode');
            payload = decodeAMQPSafely(data);
        }
        
        // Set AMQP headers for error queue
        setAMQPHeaders();
        
        // Write payload to error queue
        session.output.write(payload);
        console.info('Error message sent to queue');
        console.info('=== End Error Handler ===');
        
    } catch (e) {
        // Catch-all error handler
        console.error('Unexpected error in error handler: ' + e.toString());
        console.error('Stack: ' + e.stack);
        
        // In case of any error, pass through original data
        console.warn('Passing through original data due to error');
        session.output.write(data);
    }
});

// Made with Bob
