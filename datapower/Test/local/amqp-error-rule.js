// GatewayScript for Error Rule - Handle errors gracefully
var hm = require('header-metadata');
var sm = require('service-metadata');

// Get error information
var errorCode = sm.getVar('var://service/error-code') || 'UNKNOWN_ERROR';
var errorMessage = sm.getVar('var://service/error-message') || 'An error occurred';
var errorSubcode = sm.getVar('var://service/error-subcode') || '';

console.error('Error occurred - Code: ' + errorCode + ', Message: ' + errorMessage);

// Create error response
var errorResponse = {
    status: 'error',
    error: {
        code: errorCode,
        message: errorMessage,
        subcode: errorSubcode,
        timestamp: new Date().toISOString()
    },
    details: {
        service: 'AMQP Message Sender',
        queue: 'DP.E3.DOW.OUTBOUND',
        broker: 'ActiveMQ'
    }
};

// Set error response headers
hm.response.set('Content-Type', 'application/json');
hm.response.statusCode = '500 Internal Server Error';

// Write error response
session.output.write(errorResponse);

console.error('Error response sent to client: ' + JSON.stringify(errorResponse));

// Made with Bob
