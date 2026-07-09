/**
 * GatewayScript: Extract Attachment from Multipart and Send to AMQP
 * Manually parses multipart message without requiring DataPower to parse attachments
 *
 * Purpose:
 *   1. Read raw multipart message
 *   2. Extract file attachment bytes
 *   3. Send only the file content to AMQP backend
 */

var sm = require('service-metadata');
var hm = require('header-metadata');
var amqp = require('amqp');

// Create custom logger for amqpAttachment category
var logger = console.options({'category': 'amqpAttachment'});

// Get filename from client header (will be used as fallback)
var filename = hm.current.get('Filename');
logger.info('========================================');
logger.info('DEBUG: Starting file extraction process');
logger.info('DEBUG: Filename from HTTP header: ' + (filename || 'not provided'));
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
    logger.info('DEBUG: Boundary length: ' + boundary.length + ' characters');

    // Convert to string to find boundaries
    var bodyStr = inputBuffer.toString('utf8');
    logger.info('DEBUG: Converted buffer to string for parsing');
    
    // Find the start of the file data part
    var fileDataStart = bodyStr.indexOf('name="fileData"');
    if (fileDataStart === -1) {
        logger.error('DEBUG ERROR: fileData part not found in multipart message');
        logger.error('DEBUG: Expected multipart part with name="fileData"');
        logger.error('DEBUG: Please ensure the multipart form-data includes a part named "fileData"');
        logger.error('DEBUG: Example: curl -F "fileData=@yourfile.ext"');
        session.reject('No file attachment found - expected part name="fileData"');
        return;
    }
    logger.info('DEBUG: Found fileData part at position: ' + fileDataStart);

    // Find the end of headers (double CRLF or double LF)
    var headersEnd = bodyStr.indexOf('\r\n\r\n', fileDataStart);
    if (headersEnd === -1) {
        headersEnd = bodyStr.indexOf('\n\n', fileDataStart);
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

    // Extract Content-Disposition and Content-Type from the part headers
    var partHeaders = bodyStr.substring(fileDataStart, headersEnd);
    logger.info('DEBUG: Part headers extracted: ' + partHeaders.substring(0, 200));
    
    // Extract filename from Content-Disposition if not provided in HTTP header
    // Try multiple patterns to match different formats
    var cdMatch = partHeaders.match(/filename\s*=\s*"([^"]+)"/i);
    if (!cdMatch) {
        // Try without quotes
        cdMatch = partHeaders.match(/filename\s*=\s*([^\s;"\r\n]+)/i);
    }
    
    if (cdMatch && cdMatch[1]) {
        var cdFilename = cdMatch[1].trim();
        logger.info('DEBUG: Filename from Content-Disposition: ' + cdFilename);
        if (!filename) {
            filename = cdFilename;
            logger.info('DEBUG: Using Content-Disposition filename (HTTP header not provided)');
        } else {
            logger.info('DEBUG: HTTP header filename takes precedence: ' + filename);
        }
    } else {
        logger.info('DEBUG: No filename in Content-Disposition header');
        logger.info('DEBUG: Part headers for debugging: ' + partHeaders);
        if (!filename) {
            filename = 'unknown-file.dat';
            logger.info('DEBUG: Using default filename: ' + filename);
        }
    }
    
    var fileContentType = 'application/octet-stream'; // default
    var ctMatch = partHeaders.match(/Content-Type:\s*([^\r\n]+)/i);
    if (ctMatch) {
        fileContentType = ctMatch[1].trim();
        logger.info('DEBUG: Extracted Content-Type from part: ' + fileContentType);
    } else {
        logger.info('DEBUG: No Content-Type in part headers, using default: ' + fileContentType);
    }

    // Find the next boundary (end of file data)
    // Try different boundary formats in order of likelihood
    logger.info('DEBUG: Searching for end boundary starting from position: ' + headersEnd);
    
    var boundaryPatterns = [
        '\r\n--' + boundary,
        '\n--' + boundary,
        '--' + boundary
    ];
    
    var fileDataEnd = -1;
    for (var i = 0; i < boundaryPatterns.length; i++) {
        fileDataEnd = bodyStr.indexOf(boundaryPatterns[i], headersEnd);
        if (fileDataEnd !== -1) {
            logger.info('DEBUG: End boundary found using pattern ' + (i + 1) + ' at position: ' + fileDataEnd);
            break;
        }
    }
    
    if (fileDataEnd === -1) {
        logger.error('DEBUG ERROR: Could not find end boundary');
        logger.error('DEBUG: Boundary string: [' + boundary + ']');
        logger.error('DEBUG: Body length: ' + bodyStr.length + ', Headers end: ' + headersEnd);
        logger.error('DEBUG: Body sample after headers (first 100 chars): ' + bodyStr.substring(headersEnd, headersEnd + 100));
        logger.error('DEBUG: Body sample at end (last 100 chars): ' + bodyStr.substring(bodyStr.length - 100));
        session.reject('Malformed multipart message');
        return;
    }

    logger.info('DEBUG: File data spans from ' + headersEnd + ' to ' + fileDataEnd);
    logger.info('DEBUG: Calculated file size: ' + (fileDataEnd - headersEnd) + ' bytes');

    // Extract file bytes using buffer slice (not string)
    var fileBuffer = inputBuffer.slice(headersEnd, fileDataEnd);
    
    // Validate extracted file
    if (fileBuffer.length === 0) {
        logger.error('DEBUG ERROR: Extracted file is empty');
        session.reject('Empty file attachment');
        return;
    }
    
    logger.info('DEBUG: File buffer extracted successfully: ' + fileBuffer.length + ' bytes');

    // Write file content to output
    session.output.write(fileBuffer);

    // Set headers
    hm.current.set('Content-Type', fileContentType);
    hm.current.set('Filename', filename);
    hm.current.remove('Content-Length'); // Let DataPower recalculate
    logger.info('DEBUG: Headers set - Content-Type: ' + fileContentType + ', Filename: ' + filename);

    // Set AMQP properties
    hm.current.set('AMQPCorrelationId', filename);
    hm.current.set('AMQPSubject', 'file-upload');
    
    var encodedProps = amqp.encodeProperties({ Filename: filename });
    hm.current.set('AMQPApplicationProperties', encodedProps);
    logger.info('DEBUG: AMQP properties set - CorrelationId: ' + filename + ', Subject: file-upload');

    // Route to AMQP backend
    sm.routingUrl = 'amqp-broker://ActiveMQ?to=DP.E3.DOW.OUTBOUND';
    
    logger.info('========================================');
    logger.info('DEBUG: ROUTING TO BACKEND');
    logger.info('DEBUG: Backend: ActiveMQ, Queue: DP.E3.DOW.OUTBOUND');
    logger.info('DEBUG: URL: ' + sm.routingUrl);
    logger.info('DEBUG: File: ' + filename + ' (' + fileBuffer.length + ' bytes, ' + fileContentType + ')');
    logger.info('========================================');
});

// Made with Bob