/**
 * GatewayScript: Extract Attachment and Send to AMQP Backend
 * Uses official DataPower message.attachments[] API
 * 
 * Purpose:
 *   1. Extract file attachment from multipart message using DataPower API
 *   2. Set the file content as the outbound body
 *   3. Route to AMQP backend with filename in headers
 *
 * Reference: IBM DataPower message.attachments[] API
 * Use in: Multi-Protocol Gateway Request Rule
 */

var sm = require('service-metadata');
var amqp = require('amqp');
var hm = require('header-metadata');

// Get the filename from the Filename header (set by client)
var filename = hm.current.get('Filename') || 'unknown-file.dat';
console.info('Processing file: ' + filename);

// Check if attachments API is available
if (!session.input.attachments) {
    console.error('Attachments API not available - DataPower may not be configured to parse attachments');
    console.error('Please ensure Multi-Protocol Gateway has "Parse Multipart" enabled');
    console.error('Falling back to manual extraction - use extract-attachment-simple.js instead');
    session.reject('Attachments API not available - check DataPower configuration');
    return;
}

// Check if attachments exist
var attachmentCount = session.input.attachments.count;
console.info('Number of attachments: ' + attachmentCount);

if (attachmentCount === 0) {
    console.error('No attachments found in message');
    session.reject('No attachments found - multipart message required');
} else {
    console.info('Has attachment - yes');
    
    // Get the first attachment (index 0)
    var attachment = session.input.attachments[0];
    
    // Get attachment headers
    var attachmentHeaders = attachment.header.get();
    console.info('Attachment headers: ' + JSON.stringify(attachmentHeaders));
    
    // Get Content-Type from attachment
    var contentType = attachment.header.get('Content-Type') || 'application/octet-stream';
    console.info('Attachment Content-Type: ' + contentType);
    
    // Get Content-Transfer-Encoding from attachment
    var contentTransferEncoding = attachment.header.get('Content-Transfer-Encoding') || 'binary';
    console.info('Attachment Content-Transfer-Encoding: ' + contentTransferEncoding);
    
    // Get Content-Disposition to extract filename if not provided
    var contentDisposition = attachment.header.get('Content-Disposition') || '';
    if (contentDisposition && filename === 'unknown-file.dat') {
        var filenameMatch = contentDisposition.match(/filename="([^"]+)"/i);
        if (filenameMatch) {
            filename = filenameMatch[1];
            console.info('Extracted filename from Content-Disposition: ' + filename);
        }
    }
    
    // Read the attachment body as buffer
    attachment.body.readAsBuffer(function(error, buffer) {
        if (error) {
            console.error('Failed to read attachment: ' + error);
            session.reject('Failed to read attachment');
            return;
        }
        
        console.info('Attachment read successfully. Size: ' + buffer.length + ' bytes');
        
        // Write the attachment content as the outbound body
        session.output.write(buffer);
        
        // Set headers for AMQP routing
        hm.current.set('Content-Type', contentType);
        hm.current.set('Content-Transfer-Encoding', contentTransferEncoding);
        hm.current.set('Filename', filename);
        hm.current.remove('Content-Length'); // Let DataPower recalculate
        
        console.info('Headers set - Content-Type: ' + contentType + ', Content-Transfer-Encoding: ' + contentTransferEncoding + ', Filename: ' + filename);
        
        // Set AMQP properties
        var correlationId = filename;
        hm.current.set('AMQPCorrelationId', correlationId);
        hm.current.set('AMQPSubject', 'file-upload');
        
        // Set custom AMQP application properties
        var customProperties = {
            'Filename': filename
        };
        var encodedProperties = amqp.encodeProperties(customProperties);
        hm.current.set('AMQPApplicationProperties', encodedProperties);
        
        console.info('AMQP properties set. Correlation-id: ' + correlationId);
        
        // Route to AMQP backend
        sm.routingUrl = 'amqp-broker://ActiveMQ?to=DP.E3.DOW.OUTBOUND';
        console.info('Routing to: ' + sm.routingUrl);
    });
}

// Made with Bob using official DataPower API