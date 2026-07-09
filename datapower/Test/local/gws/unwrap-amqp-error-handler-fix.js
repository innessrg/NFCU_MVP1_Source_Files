/**
 * DataPower GatewayScript: Smart AMQP Unwrap for Error Handlers
 * 
 * Purpose: Safely handle AMQP unwrapping in error rules
 * This script detects if the input is AMQP-encoded or already plain text/XML
 * and handles it appropriately without throwing errors.
 * 
 * USE THIS IN ERROR RULES INSTEAD OF unwrap-amqp.js
 * 
 * Problem Solved: 
 * - RangeError: Out of bounds when trying to decode non-AMQP data
 * - Error handlers receiving already-unwrapped data
 * - HTTP requests triggering AMQP decode errors
 * 
 * Author: DataPower Integration Team
 * Date: 2026-06-02
 */

var amqp = require('amqp');

console.info('=== Smart AMQP Unwrap (Error Handler) ===');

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
        
        // Check first byte to determine content type
        var firstByte = data[0];
        console.info('First byte (hex): 0x' + firstByte.toString(16));
        
        // Detect content type by first byte:
        // 0x3c = '<' (XML)
        // 0x7b = '{' (JSON)
        // 0x20-0x7E = printable ASCII (likely plain text)
        // 0x00, 0x40-0xBF = AMQP encoding
        
        var isPlainText = (firstByte === 0x3c) ||  // XML
                         (firstByte === 0x7b) ||  // JSON
                         (firstByte >= 0x20 && firstByte <= 0x7E); // ASCII
        
        if (isPlainText) {
            // Plain text/XML/JSON - pass through without decoding
            console.info('Detected plain text/XML/JSON - passing through without AMQP decode');
            session.output.write(data);
        } else {
            // Likely AMQP-encoded - attempt to decode
            console.info('Detected potential AMQP encoding - attempting decode');
            
            try {
                var payload = amqp.decode(data);
                console.info('Successfully decoded AMQP message');
                console.info('Decoded payload type: ' + typeof payload);
                
                if (Buffer.isBuffer(payload)) {
                    console.info('Payload is Buffer, length: ' + payload.length);
                } else if (typeof payload === 'string') {
                    console.info('Payload is string, length: ' + payload.length);
                }
                
                session.output.write(payload);
                
            } catch (decodeError) {
                // AMQP decode failed - this is the error we're fixing
                console.warn('AMQP decode failed: ' + decodeError.toString());
                console.warn('Passing through original data as-is');
                
                // Pass through original data instead of failing
                session.output.write(data);
            }
        }
        
    } catch (e) {
        // Catch-all error handler
        console.error('Unexpected error in smart unwrap: ' + e.toString());
        console.error('Stack: ' + e.stack);
        
        // In case of any error, pass through original data
        console.warn('Passing through original data due to error');
        session.output.write(data);
    }
});

// Made with Bob
