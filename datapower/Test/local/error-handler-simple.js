/**
 * DataPower Error Handler - Generate Error XML
 * 
 * Reads DataPower error variables and creates error XML response
 */

var hm = require('header-metadata');
var sm = require('service-metadata');

/**
 * Escapes XML special characters
 */
function escapeXml(str) {
    if (!str) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
       .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&apos;');
}

try {
    // Get error info from DataPower
    var errorMessage = sm.getVar('var://service/error-message') || 'Unknown error';
    var errorSubcode = sm.getVar('var://service/error-subcode') || '0x00000000';
    var correlationId = hm.current.get('AMQPCorrelationId') || 'NO-CORR-ID';
    
    // Generate error XML with escaped values
    var errorXml = '<?xml version="1.0" encoding="UTF-8"?>' +
                   '<ErrorInfo>' +
                   '<ErrorCode>' + escapeXml(errorSubcode) + '</ErrorCode>' +
                   '<ErrorMessage>' + escapeXml(errorMessage) + '</ErrorMessage>' +
                   '<CorrelationId>' + escapeXml(correlationId) + '</CorrelationId>' +
                   '<Timestamp>' + escapeXml(new Date().toISOString()) + '</Timestamp>' +
                   '</ErrorInfo>';
    
    // Set AMQP headers
    hm.current.set('AMQPBodyType', 'data');
    hm.current.set('AMQPDurable', 'true');
    hm.current.set('AMQPCorrelationId', correlationId);
    hm.current.set('Content-Type', 'text/xml');
    
    // Output error XML
    session.output.write(errorXml);
    
} catch (e) {
    // Fallback error handling
    console.error('Error handler failed: ' + e.toString());
    
    var fallbackXml = '<?xml version="1.0" encoding="UTF-8"?>' +
                      '<ErrorInfo>' +
                      '<ErrorCode>HANDLER_ERROR</ErrorCode>' +
                      '<ErrorMessage>Error handler failed</ErrorMessage>' +
                      '<CorrelationId>NO-CORR-ID</CorrelationId>' +
                      '<Timestamp>' + new Date().toISOString() + '</Timestamp>' +
                      '</ErrorInfo>';
    
    session.output.write(fallbackXml);
}

// Made with Bob
