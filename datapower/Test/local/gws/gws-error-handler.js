/**
 * DataPower GatewayScript: Error Handler (Fixed)
 * 
 * Purpose: Handle errors and route to ERROR queue
 * Fixed: Use proper amqp.encodeProperties() and correct AMQP backend URL format
 * 
 * Error Fix:
 *   - Removed invalid var://service/amqp/property/* context variables
 *   - Use amqp.encodeProperties() for AMQP application properties
 *   - Use correct AMQP URL format: amqp-broker://broker?to=terminus
 * 
 * Usage: Add this in your MPGW error handling rule
 * 
 * Author: DataPower Integration Team
 * Date: 2026-05-18
 */

var sm = require('service-metadata');
var hm = require('header-metadata');
var amqp = require('amqp');

console.error('=== ERROR HANDLER ACTIVATED ===');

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

// Set standard AMQP message properties
try {
    hm.current.set('AMQPMsgId', transactionId);
    hm.current.set('AMQPCorrelationId', transactionId);
    hm.current.set('AMQPSubject', 'ERROR');
    hm.current.set('AMQPPriority', '5');
    console.info('AMQP standard properties set');
} catch (e) {
    console.error('Error setting AMQP standard properties: ' + e);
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



// Pass through original message
session.input.readAsBuffer(function(error, buffer) {
    if (error) {
        console.error('Failed to read message: ' + error);
        session.reject('Error handler failed: ' + error);
        return;
    }
    
    console.info('Message size: ' + buffer.length + ' bytes');
    session.output.write(buffer);
});


