/**
 * DataPower Gateway Script: Capture Backend Errors and Return HTTP 200
 * 
 * Purpose:
 * - Captures errors from AMQP backend (plain text error messages)
 * - Returns HTTP 200 status to client even when backend fails
 * - Captures and logs error code and error text
 * - Returns structured JSON error response
 * 
 * Flow:
 * 1. Customer sends multipart/form-data with file attachment
 * 2. DataPower extracts attachment and converts to XML
 * 3. Sends XML to AMQP backend
 * 4. If AMQP backend returns error (plain text):
 *    - Capture error code and error text
 *    - Return HTTP 200 to customer
 *    - Include error details in JSON response
 * 
 * Usage:
 * - Place this script in an Error Rule to catch backend failures
 * - Runs when AMQP backend returns an error or connection fails
 * 
 * Response Format (JSON):
 * {
 *   "status": "error",
 *   "httpStatus": 200,
 *   "error": {
 *     "code": "BACKEND_ERROR",
 *     "message": "Error message from backend",
 *     "text": "Original plain text error from AMQP",
 *     "timestamp": "2026-03-05T15:30:00.000Z"
 *   }
 * }
 */

// Import required modules
var hm = require('header-metadata');
var sm = require('service-metadata');

// Console logger for debugging
console.info('=== Backend Error Handler Started ===');

// ============================================================================
// STEP 1: Capture Error Information from DataPower Service Variables
// ============================================================================

// Get error code from service metadata
var errorCode = sm.getVar('var://service/error-code') || 'UNKNOWN_ERROR';
var errorMessage = sm.getVar('var://service/error-message') || 'An error occurred';
var errorSubcode = sm.getVar('var://service/error-subcode') || '';

// Get protocol-specific error information
var protocolMethod = sm.getVar('var://service/protocol-method') || 'UNKNOWN';
var protocolResponse = sm.getVar('var://service/error-protocol-response') || '';

// Log captured error details
console.error('Backend Error Detected:');
console.error('  Error Code: ' + errorCode);
console.error('  Error Message: ' + errorMessage);
console.error('  Error Subcode: ' + errorSubcode);
console.error('  Protocol Method: ' + protocolMethod);

// ============================================================================
// STEP 2: Read Backend Error Response (Plain Text from AMQP)
// ============================================================================

var backendErrorText = '';

// Try to read the error response body from the backend
session.input.readAsBuffer(function(readError, buffer) {
    
    // If we can read the backend error response
    if (!readError && buffer && buffer.length > 0) {
        try {
            // Convert buffer to string (plain text error from AMQP)
            backendErrorText = buffer.toString('utf-8');
            console.error('Backend Error Text (Plain): ' + backendErrorText);
        } catch (e) {
            console.error('Failed to decode backend error text: ' + e);
            backendErrorText = 'Unable to decode backend error response';
        }
    } else {
        console.error('No backend error response body available');
        backendErrorText = 'No error response body from backend';
    }

    // ============================================================================
    // STEP 3: Build Structured JSON Error Response
    // ============================================================================

    var errorResponse = {
        status: 'error',
        httpStatus: 200,  // Always return 200 to client
        error: {
            code: errorCode,
            message: errorMessage,
            subcode: errorSubcode,
            text: backendErrorText,  // Original plain text error from AMQP
            timestamp: new Date().toISOString()
        },
        backend: {
            type: 'AMQP',
            protocol: protocolMethod,
            protocolResponse: protocolResponse
        }
    };

    // ============================================================================
    // STEP 4: Set HTTP 200 Response Headers
    // ============================================================================

    // Set response status to 200 OK (even though backend failed)
    hm.response.statusCode = '200 OK';
    
    // Set content type to JSON (client sent form-data, we return JSON)
    hm.response.set('Content-Type', 'application/json');
    
    // Add custom headers to indicate this is an error response
    hm.response.set('X-Backend-Error', 'true');
    hm.response.set('X-Backend-Error-Code', errorCode);
    
    // Add Status header with "FAILED" and error code
    hm.response.set('Status', 'FAILED - ' + errorCode);
    
    console.info('Response Headers Set:');
    console.info('  Status: 200 OK');
    console.info('  Content-Type: application/json');
    console.info('  X-Backend-Error: true');
    console.info('  X-Backend-Error-Code: ' + errorCode);
    console.info('  Status: FAILED - ' + errorCode);

    // ============================================================================
    // STEP 5: Write JSON Error Response to Client
    // ============================================================================

    // Convert error response object to JSON string
    var jsonResponse = JSON.stringify(errorResponse, null, 2);
    
    // Write JSON response to output
    session.output.write(jsonResponse);
    
    console.info('Error Response Sent to Client (HTTP 200):');
    console.info(jsonResponse);
    console.info('=== Backend Error Handler Completed ===');
});

// Made with Bob - DataPower Error Handler for AMQP Backend