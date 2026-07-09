/**
 * GatewayScript: Extract Payload Content Only (No Multipart Wrapper)
 * Extracts the "payload" part content and sends ONLY that to AMQP
 *
 * Purpose:
 *   1. Parse multipart/form-data message
 *   2. Extract the "payload" part content (e.g., JSON)
 *   3. Send ONLY the payload content to AMQP (no multipart structure)
 *
 * Use Case:
 *   When you want to send just the JSON/XML payload to AMQP,
 *   stripping away both the file attachment AND the multipart wrapper.
 *
 * Input Example:
 *   multipart with "payload" (JSON) and "fileData" (file)
 *
 * Output to AMQP:
 *   Just the JSON: {"message": "hello world", ...}
 */

var sm = require('service-metadata');
var hm = require('header-metadata');
var amqp = require('amqp');

// Create custom logger for amqpAttachment category
var logger = console.options({'category': 'amqpAttachment'});

// Get filename from client header (for metadata)
var filename = hm.current.get('Filename') || 'payload-data';

logger.info('========================================');
logger.info('DEBUG: Starting payload extraction (ignoring file attachment)');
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

    // Convert to string to find boundaries
    var bodyStr = inputBuffer.toString('utf8');
    logger.info('DEBUG: Converted buffer to string for parsing');
    
    // Find the start of the payload part
    var payloadStart = bodyStr.indexOf('name="payload"');
    if (payloadStart === -1) {
        logger.error('DEBUG ERROR: payload part not found in multipart message');
        logger.error('DEBUG: Expected multipart part with name="payload"');
        session.reject('No payload part found - expected part name="payload"');
        return;
    }
    logger.info('DEBUG: Found payload part at position: ' + payloadStart);

    // Find the end of headers (double CRLF or double LF)
    var headersEnd = bodyStr.indexOf('\r\n\r\n', payloadStart);
    if (headersEnd === -1) {
        headersEnd = bodyStr.indexOf('\n\n', payloadStart);
        if (headersEnd === -1) {
            logger.error('DEBUG ERROR: Could not find end of headers');
            session.reject('Malformed multipart message');
            return;
        }
        logger.info('DEBUG: Headers end found with \\n\\n at position: ' + headersEnd);
        headersEnd += 2; // Skip \n\n
    } else {
        logger.info('DEBUG: Headers end found with \\r\\n\\r\\n at position: ' + headersEnd);
        headersEnd += 4; // Skip \r\n\r\n
    }

    // Extract part headers
    var partHeaders = bodyStr.substring(payloadStart, headersEnd);
    logger.info('DEBUG: Part headers extracted: ' + partHeaders.substring(0, 200));
    
    // Extract Content-Type from part headers
    var payloadContentType = 'application/json'; // default for payload
    var ctMatch = partHeaders.match(/Content-Type:\s*([^\r\n]+)/i);
    if (ctMatch) {
        payloadContentType = ctMatch[1].trim();
        logger.info('DEBUG: Extracted Content-Type from part: ' + payloadContentType);
    } else {
        logger.info('DEBUG: No Content-Type in part headers, using default: ' + payloadContentType);
    }

    // Find the next boundary (end of payload data)
    logger.info('DEBUG: Searching for end boundary starting from position: ' + headersEnd);
    
    var boundaryPatterns = [
        '\r\n--' + boundary,
        '\n--' + boundary,
        '--' + boundary
    ];
    
    var payloadDataEnd = -1;
    for (var i = 0; i < boundaryPatterns.length; i++) {
        payloadDataEnd = bodyStr.indexOf(boundaryPatterns[i], headersEnd);
        if (payloadDataEnd !== -1) {
            logger.info('DEBUG: End boundary found using pattern ' + (i + 1) + ' at position: ' + payloadDataEnd);
            break;
        }
    }
    
    if (payloadDataEnd === -1) {
        logger.error('DEBUG ERROR: Could not find end boundary');
        logger.error('DEBUG: Boundary string: [' + boundary + ']');
        session.reject('Malformed multipart message');
        return;
    }

    logger.info('DEBUG: Payload data spans from ' + headersEnd + ' to ' + payloadDataEnd);
    logger.info('DEBUG: Calculated payload size: ' + (payloadDataEnd - headersEnd) + ' bytes');

    // Extract payload bytes using buffer slice (not string)
    var payloadBuffer = inputBuffer.slice(headersEnd, payloadDataEnd);
    
    // Convert to string to trim trailing whitespace/newlines
    var payloadStr = payloadBuffer.toString('utf8').trim();
    
    // Convert back to buffer
    payloadBuffer = Buffer.from(payloadStr, 'utf8');
    
    // Validate extracted payload
    if (payloadBuffer.length === 0) {
        logger.error('DEBUG ERROR: Extracted payload is empty');
        session.reject('Empty payload content');
        return;
    }
    
    logger.info('DEBUG: Payload buffer extracted and trimmed: ' + payloadBuffer.length + ' bytes');

    // Write ONLY the payload content to output (no multipart structure, no trailing whitespace)
    session.output.write(payloadBuffer);

    // Set headers
    hm.current.set('Content-Type', payloadContentType);
    hm.current.set('Filename', filename);
    hm.current.remove('Content-Length'); // Let DataPower recalculate
    logger.info('DEBUG: Headers set - Content-Type: ' + payloadContentType);

    // Set AMQP properties
    hm.current.set('AMQPCorrelationId', filename);
    hm.current.set('AMQPSubject', 'payload-upload');
    
    var encodedProps = amqp.encodeProperties({ 
        Filename: filename,
        ContentType: payloadContentType,
        MessageType: 'payload-only'
    });
    hm.current.set('AMQPApplicationProperties', encodedProps);
    logger.info('DEBUG: AMQP properties set - CorrelationId: ' + filename);

    // Route to AMQP backend
    sm.routingUrl = 'amqp-broker://ActiveMQ?to=DP.E3.DOW.OUTBOUND';
    
    logger.info('========================================');
    logger.info('DEBUG: ROUTING TO BACKEND');
    logger.info('DEBUG: Backend: ActiveMQ, Queue: DP.E3.DOW.OUTBOUND');
    logger.info('DEBUG: URL: ' + sm.routingUrl);
    logger.info('DEBUG: Payload only (' + payloadBuffer.length + ' bytes, ' + payloadContentType + ')');
    logger.info('========================================');
});

