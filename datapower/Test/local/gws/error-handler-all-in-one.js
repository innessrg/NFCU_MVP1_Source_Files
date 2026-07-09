/**
 * DataPower GatewayScript: Complete Error Handler (All-in-One)
 * 
 * Purpose: Handle errors with AMQP unwrap, error metadata, and wrap in single script
 * 
 * What it does:
 *   1. Unwraps AMQP message (if encoded) or passes through plain XML
 *   2. Captures error details and sets AMQP application properties
 *   3. Sets AMQP headers for visible, persistent error messages
 *   4. Routes to error.queue
 * 
 * Usage: Add this as the ONLY script in your MPGW Error Rule
 * 
 * Author: DataPower Integration Team
 * Date: 2026-05-18
 */

var sm = require('service-metadata');
var hm = require('header-metadata');
var amqp = require('amqp');

console.error('=== COMPLETE ERROR HANDLER ACTIVATED ===');

// Get error information
var errorCode = 'UNKNOWN_ERROR';
var errorMessage = 'Processing failed';
var transactionId = 'NO_TRANSACTION_ID';

try {
    errorCode = sm.getVar('var://service/error-code') || errorCode;
    errorMessage = sm.getVar('var://service/error-message') || errorMessage;
    transactionId = hm.current.get('X-Global-Transaction-ID') || transactionId;
} catch (e) {
    console.error('Error getting metadata: ' + e);
}

console.error('Error Code: ' + errorCode);
console.error('Error Message: ' + errorMessage);
console.error('Transaction ID: ' + transactionId);

// Set AMQP headers for error message
try {
    // REQUIRED: Set body type to 'data' for visible payload
    hm.current.set('AMQPBodyType', 'data');
    
    // REQUIRED: Set persistence
    hm.current.set('AMQPDurable', 'true');
    
    // Set standard AMQP properties
    hm.current.set('AMQPMsgId', transactionId);
    hm.current.set('AMQPCorrelationId', transactionId);
    hm.current.set('AMQPSubject', 'ERROR');
    hm.current.set('AMQPPriority', '5');
    
    console.info('AMQP headers set: data, persistent, priority 5');
} catch (e) {
    console.error('Error setting AMQP headers: ' + e);
}

// Set AMQP application properties for error tracking
var appProperties = {
    'X-Error-Code': errorCode,
    'X-Error-Message': errorMessage,
    'X-Transaction-ID': transactionId,
    'X-Error-Timestamp': new Date().toISOString(),
    'X-Original-Queue': 'INPUT'
};

try {
    var encodedProperties = amqp.encodeProperties(appProperties);
    hm.current.set('AMQPApplicationProperties', encodedProperties);
    console.info('AMQP application properties set: ' + JSON.stringify(appProperties));
} catch (e) {
    console.error('Error encoding AMQP properties: ' + e);
}

// Route to error queue
sm.routingUrl = 'amqp-broker://RealActiveMQ?to=error.queue';
console.info('Backend routing URL set to: ' + sm.routingUrl);

// Read and process the message
session.input.readAsBuffer(function(error, data) {
    if (error) {
        console.error('Failed to read message: ' + error);
        session.reject('Error handler failed: ' + error);
        return;
    }
    
    try {
        console.info('Raw message size: ' + data.length + ' bytes');
        
        // Smart unwrap: Check if message is AMQP-encoded or plain
        var firstByte = data[0];
        var payload;
        
        if (firstByte === 0x3c || firstByte === 0x7b) {
            // Plain XML or JSON - use as-is
            console.info('Detected plain XML/JSON - no unwrap needed');
            payload = data;
        } else {
            // Try to decode AMQP
            try {
                console.info('Attempting AMQP decode');
                payload = amqp.decode(data);
                console.info('Successfully decoded AMQP message');
            } catch (decodeError) {
                console.warn('AMQP decode failed, using original data: ' + decodeError);
                payload = data;
            }
        }
        
        // Write the payload to error queue
        session.output.write(payload);
        console.info('Error message sent to error.queue');
        
    } catch (e) {
        console.error('Error processing message: ' + e.toString());
        console.error('Stack: ' + e.stack);
        // Fallback: write original data
        session.output.write(data);
    }
});

// Made with Bob