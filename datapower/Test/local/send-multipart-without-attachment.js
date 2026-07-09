/**
 * GatewayScript: Send Multipart Payload WITHOUT File Attachment to AMQP
 * Removes the file attachment part and sends only the other form fields
 *
 * Purpose:
 *   1. Parse multipart/form-data message
 *   2. Remove the fileData attachment part
 *   3. Reconstruct multipart message with remaining parts
 *   4. Send to AMQP backend
 *
 * Use Case:
 *   When you want to send form metadata to AMQP but NOT the file attachment.
 *   The file might be processed separately or stored elsewhere.
 *
 * Example Input:
 *   --boundary
 *   Content-Disposition: form-data; name="orderId"
 *   
 *   12345
 *   --boundary
 *   Content-Disposition: form-data; name="fileData"; filename="file.xml"
 *   Content-Type: application/xml
 *   
 *   <xml>...</xml>
 *   --boundary--
 *
 * Example Output (to AMQP):
 *   --boundary
 *   Content-Disposition: form-data; name="orderId"
 *   
 *   12345
 *   --boundary--
 */

var sm = require('service-metadata');
var hm = require('header-metadata');
var amqp = require('amqp');

// Create custom logger for amqpAttachment category
var logger = console.options({'category': 'amqpAttachment'});

// Get filename from client header (for logging only)
var filename = hm.current.get('Filename') || 'not-provided';

logger.info('========================================');
logger.info('DEBUG: Starting multipart processing (removing attachment)');
logger.info('DEBUG: Filename header: ' + filename);
logger.info('========================================');

// Read the raw input
session.input.readAsBuffer(function(error, inputBuffer) {
    if (error) {
        logger.error('DEBUG ERROR: Failed to read input: ' + error);
        session.reject('Failed to read input');
        return;
    }

    logger.info('DEBUG: Input buffer read successfully');
    logger.info('DEBUG: Total input size: ' + inputBuffer.length + ' bytes');

    // Get Content-Type to extract boundary
    var contentTypeHeader = hm.current.get('Content-Type') || '';
    logger.info('DEBUG: Content-Type header: ' + contentTypeHeader);
    
    var boundaryMatch = contentTypeHeader.match(/boundary=([^;]+)/i);
    
    if (!boundaryMatch) {
        logger.error('DEBUG ERROR: No boundary in Content-Type: ' + contentTypeHeader);
        session.reject('Not a multipart message');
        return;
    }

    var boundary = boundaryMatch[1].replace(/"/g, '').replace(/^-+/, '');
    logger.info('DEBUG: Extracted boundary: [' + boundary + ']');

    // Convert to string for parsing
    var bodyStr = inputBuffer.toString('utf8');
    
    // Split by boundary
    var parts = bodyStr.split('--' + boundary);
    logger.info('DEBUG: Found ' + parts.length + ' parts in multipart message');
    
    var filteredParts = [];
    var removedCount = 0;
    
    // Process each part
    for (var i = 0; i < parts.length; i++) {
        var part = parts[i];
        
        // Skip empty parts and the final boundary marker
        if (!part || part.trim() === '' || part.trim() === '--') {
            continue;
        }
        
        // Check if this part contains fileData
        if (part.indexOf('name="fileData"') !== -1) {
            logger.info('DEBUG: Removing fileData part (part ' + i + ')');
            removedCount++;
            continue; // Skip this part
        }
        
        // Keep all other parts
        filteredParts.push(part);
        logger.info('DEBUG: Keeping part ' + i + ' (not fileData)');
    }
    
    logger.info('DEBUG: Removed ' + removedCount + ' attachment part(s)');
    logger.info('DEBUG: Kept ' + filteredParts.length + ' non-attachment part(s)');
    
    // Reconstruct multipart message without the file attachment
    var reconstructed = '';
    
    for (var j = 0; j < filteredParts.length; j++) {
        reconstructed += '--' + boundary + filteredParts[j];
    }
    
    // Add final boundary
    reconstructed += '--' + boundary + '--\r\n';
    
    var outputBuffer = Buffer.from(reconstructed, 'utf8');
    logger.info('DEBUG: Reconstructed multipart size: ' + outputBuffer.length + ' bytes');
    logger.info('DEBUG: Size reduction: ' + (inputBuffer.length - outputBuffer.length) + ' bytes');
    
    // Validate we have content
    if (filteredParts.length === 0) {
        logger.warn('DEBUG WARNING: No parts remaining after removing attachment');
        logger.warn('DEBUG: Sending empty multipart message');
    }
    
    // Write the reconstructed multipart (without attachment) to output
    session.output.write(outputBuffer);
    logger.info('DEBUG: Multipart payload (without attachment) written to output');

    // Preserve the original Content-Type (includes boundary)
    hm.current.set('Content-Type', contentTypeHeader);
    hm.current.set('Filename', filename);
    hm.current.remove('Content-Length'); // Let DataPower recalculate
    logger.info('DEBUG: Headers set - Content-Type preserved with boundary');

    // Set AMQP properties
    hm.current.set('AMQPCorrelationId', filename);
    hm.current.set('AMQPSubject', 'multipart-no-attachment');
    
    var encodedProps = amqp.encodeProperties({ 
        Filename: filename,
        MessageType: 'multipart-without-file',
        OriginalSize: inputBuffer.length.toString(),
        FilteredSize: outputBuffer.length.toString()
    });
    hm.current.set('AMQPApplicationProperties', encodedProps);
    logger.info('DEBUG: AMQP properties set - CorrelationId: ' + filename);

    // Route to AMQP backend
    sm.routingUrl = 'amqp-broker://ActiveMQ?to=DP.E3.DOW.OUTBOUND';
    
    logger.info('========================================');
    logger.info('DEBUG: ROUTING TO BACKEND');
    logger.info('DEBUG: Backend: ActiveMQ, Queue: DP.E3.DOW.OUTBOUND');
    logger.info('DEBUG: URL: ' + sm.routingUrl);
    logger.info('DEBUG: Payload: Multipart without attachment (' + outputBuffer.length + ' bytes)');
    logger.info('DEBUG: Removed: ' + removedCount + ' attachment part(s)');
    logger.info('========================================');
});

// Made with Bob