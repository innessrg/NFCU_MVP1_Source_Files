/**
 * DataPower GatewayScript: Error Handler (Fixed)
 * 
 * Purpose: Handle errors and route to ERROR queue
 * Fixed: Removed invalid var://service/header/Content-Type access
 * 
 * Usage: Add this in your MPGW error handling rule
 * 
 * Author: DataPower Integration Team
 * Date: 2026-05-18
 */

var sm = require('service-metadata');
var hm = require('header-metadata');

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

// Set AMQP properties for error tracking
sm.setVar('var://service/amqp/property/X-Error-Code', errorCode);
sm.setVar('var://service/amqp/property/X-Error-Message', errorMessage);
sm.setVar('var://service/amqp/property/X-Transaction-ID', transactionId);
sm.setVar('var://service/amqp/property/X-Error-Timestamp', new Date().toISOString());
sm.setVar('var://service/amqp/property/X-Original-Queue', 'INPUT');

// Route to ERROR queue
sm.setVar('var://service/routing-url', 'amqp-broker://RealActiveMQ/ERROR');

console.info('Routing to ERROR queue: amqp-broker://RealActiveMQ/ERROR');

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

// Made with Bob
