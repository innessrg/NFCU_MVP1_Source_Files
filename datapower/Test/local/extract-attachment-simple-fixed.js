/**
 * GatewayScript: Extract File Attachment from Multipart and Route to Backend
 * File: local:///extract-attachment-simple-fixed.js
 * Version: 1.1.0
 * Last Updated: 2026-03-03
 *
 * Purpose:
 *   Extracts binary file attachments from multipart/form-data or multipart/mixed
 *   requests using hybrid string/buffer parsing. Converts multipart to string for
 *   boundary detection, then uses buffer operations for file extraction to preserve
 *   binary integrity. Routes extracted file to backend (ActiveMQ or HTTP test endpoint).
 *
 * Processing Flow:
 *   1. Read filename from HTTP header (optional, can extract from Content-Disposition)
 *   2. Parse multipart boundary from Content-Type header
 *   3. Read entire multipart message as binary buffer
 *   4. Convert to string (latin1 encoding) for boundary searching
 *   5. Locate file attachment part (supports two formats)
 *   6. Extract file content between part headers and boundary
 *   7. Trim trailing multipart artifacts (whitespace only, no dashes)
 *   8. Write extracted bytes to output stream
 *   9. Set backend headers (Content-Type, Filename, AMQP properties)
 *   10. Route to configured backend
 *
 * Key Concepts:
 *   Buffer: A fixed-size chunk of memory that stores raw binary data (bytes).
 *           Unlike strings, buffers preserve exact byte values without encoding
 *           conversion, making them essential for binary files (PDFs, images, etc.).
 *           Example: A PDF's binary data remains intact in a buffer.
 *
 *   Boundary: A unique string delimiter in multipart/form-data that separates
 *             different parts of the message. Format: "--" + random string.
 *             Example: "--WebKitFormBoundary7MA4YWxkTrZu0gW"
 *             Each part is enclosed between boundaries:
 *               --boundary
 *               Content-Disposition: form-data; name="fileData"; filename="file.pdf"
 *               Content-Type: application/pdf
 *
 *               [binary file data here]
 *               --boundary--
 *
 *   Latin1 Encoding: A character encoding where each byte (0-255) maps to exactly
 *                    one character. Used for string conversion during boundary
 *                    searching because it preserves byte values. After finding
 *                    boundaries, the script switches back to buffer operations.
 *
 * Supported Multipart Formats:
 *   Format 1 - Form-data (standard web forms):
 *     Content-Disposition: form-data; name="fileData"; filename="file.pdf"
 *     Example: curl -F "fileData=@file.pdf"
 *
 *   Format 2 - Attachment (customer/enterprise format):
 *     Content-Disposition: attachment; filename=CBAJO191030226104357.eft
 *     Used by enterprise systems and the customer's EFT file uploads
 *
 * DataPower-Specific APIs Used:
 *   session.input/output: DataPower global object for reading/writing message data
 *   header-metadata: Module for accessing and modifying HTTP/AMQP headers
 *   service-metadata: Module for controlling backend routing (sm.routingUrl)
 *   amqp: Module for encoding AMQP application properties
 *   console.options(): DataPower extension for custom log categories
 *   session.input.readAsBuffer(): Async method to read entire message as binary buffer
 *   session.reject(): DataPower method to reject transaction with error message
 *
 * Key Features:
 *   - Hybrid string/buffer parsing (string for boundaries, buffer for file data)
 *   - Supports both form-data and attachment formats
 *   - Preserves binary data integrity for PDFs, images, EFT files, etc.
 *   - Extracts filename from Content-Disposition if not in HTTP header
 *   - Trims trailing multipart artifacts for clean file output (whitespace only)
 *   - Sets AMQP application properties for message tracking
 *   - Comprehensive DEBUG logging for troubleshooting
 *   - Supports files up to configured buffer size (200 MB)
 *
 * Bug Fixes Applied:
 *   1. Fixed partStart bug - now uses partStart instead of fileDataStart for header extraction
 *   2. Fixed dash trimming - removed byte 45 (dash) from trim logic to prevent binary corruption
 *   3. Fixed boundary handling - uses exact boundaryToken without stripping/re-adding dashes
 *   4. Improved logging - added length checks and better debugging output
 *
 * Differences from cbp.js:
 *   - Uses string conversion (latin1) for boundary detection vs pure buffer matching
 *   - Trims trailing bytes vs no cleanup
 *   - Extracts Content-Type from part headers vs hardcoded octet-stream
 *   - More verbose DEBUG logging vs cleaner logs
 *   - Sets AMQP application properties vs just correlation ID
 *
 * Known Limitations & Edge Cases:
 *   - Files >200MB may exceed buffer limits (uses readAsBuffer, not streaming)
 *   - Base64-encoded attachments are NOT decoded (assumes binary transfer encoding)
 *   - Only extracts FIRST file attachment (ignores subsequent files in multipart)
 *   - Boundary tokens with regex special characters may cause parsing failures
 *   - Whitespace trimming may remove legitimate trailing bytes (space, CR, LF, tab)
 *   - Backend routing hardcoded to ActiveMQ queue (not configurable)
 *   - Filename not sanitized (potential security risk if used downstream)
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

    var boundaryToken = boundaryMatch[1].replace(/"/g, '');
    logger.info('DEBUG: Extracted boundary token: [' + boundaryToken + ']');
    logger.info('DEBUG: Boundary token length: ' + boundaryToken.length + ' characters');

    // Convert to string to find boundaries
    // Use 'latin1' encoding to preserve byte values (each byte = one character)
    var bodyStr = inputBuffer.toString('latin1');
    logger.info('DEBUG: Converted buffer to string for parsing (latin1 encoding)');
    
    // Find the start of the file attachment part
    // Support two formats:
    // 1. Form-data format: name="fileData"
    // 2. Attachment format: Content-Disposition: attachment (customer format)
    var fileDataStart = bodyStr.indexOf('name="fileData"');
    var attachmentStart = bodyStr.indexOf('Content-Disposition: attachment');
    
    var partStart = -1;
    var formatType = '';
    
    if (fileDataStart !== -1) {
        partStart = fileDataStart;
        formatType = 'form-data (name="fileData")';
        logger.info('DEBUG: Found fileData part at position: ' + fileDataStart + ' (form-data format)');
    } else if (attachmentStart !== -1) {
        partStart = attachmentStart;
        formatType = 'Content-Disposition: attachment';
        logger.info('DEBUG: Found attachment part at position: ' + attachmentStart + ' (attachment format)');
    } else {
        logger.error('DEBUG ERROR: No file attachment found in multipart message');
        logger.error('DEBUG: Expected either:');
        logger.error('DEBUG:   1. Form-data format with name="fileData"');
        logger.error('DEBUG:   2. Content-Disposition: attachment format');
        logger.error('DEBUG: Example 1: curl -F "fileData=@yourfile.ext"');
        logger.error('DEBUG: Example 2: Content-Disposition: attachment; filename="file.ext"');
        session.reject('No file attachment found - expected name="fileData" or Content-Disposition: attachment');
        return;
    }
    
    logger.info('DEBUG: Using multipart format: ' + formatType);

    // Find the end of headers (double CRLF or double LF)
    var headersEnd = bodyStr.indexOf('\r\n\r\n', partStart);
    if (headersEnd === -1) {
        headersEnd = bodyStr.indexOf('\n\n', partStart);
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
    var partHeaders = bodyStr.substring(partStart, headersEnd);
    logger.info('DEBUG: Part headers extracted: ' + partHeaders.substring(0, Math.min(200, partHeaders.length)) + (partHeaders.length > 200 ? '...' : ''));
    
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
    
    // Extract Content-Transfer-Encoding from part headers
    var contentTransferEncoding = 'binary'; // default
    var cteMatch = partHeaders.match(/Content-Transfer-Encoding:\s*([^\r\n]+)/i);
    if (cteMatch) {
        contentTransferEncoding = cteMatch[1].trim();
        logger.info('DEBUG: Extracted Content-Transfer-Encoding from part: ' + contentTransferEncoding);
    } else {
        logger.info('DEBUG: No Content-Transfer-Encoding in part headers, using default: ' + contentTransferEncoding);
    }

    // Find the next boundary (end of file data)
    // Extract boundary token exactly, then try common patterns
    var boundaryPatterns = [
        '\r\n--' + boundaryToken,
        '\n--' + boundaryToken,
        '--' + boundaryToken
    ];
    
    var fileDataEnd = -1;
    for (var i = 0; i < boundaryPatterns.length; i++) {
        fileDataEnd = bodyStr.indexOf(boundaryPatterns[i], headersEnd);
        if (fileDataEnd !== -1) {
            logger.info('DEBUG: End boundary found using pattern ' + (i + 1) + ': [' + boundaryPatterns[i] + '] at position: ' + fileDataEnd);
            break;
        }
    }
    
    if (fileDataEnd === -1) {
        logger.error('DEBUG ERROR: Could not find end boundary');
        logger.error('DEBUG: Boundary token: [' + boundaryToken + ']');
        logger.error('DEBUG: Body length: ' + bodyStr.length + ', Headers end: ' + headersEnd);
        logger.error('DEBUG: Body sample after headers (first 100 chars): ' + bodyStr.substring(headersEnd, headersEnd + 100));
        logger.error('DEBUG: Body sample at end (last 100 chars): ' + bodyStr.substring(bodyStr.length - 100));
        session.reject('Malformed multipart message');
        return;
    }

    logger.info('DEBUG: File data spans from ' + headersEnd + ' to ' + fileDataEnd);
    logger.info('DEBUG: Calculated file size: ' + (fileDataEnd - headersEnd) + ' bytes');

    // Extract file bytes using buffer slice (not string)
    // Work with buffer directly to preserve binary data (PDFs, images, etc.)
    var fileBuffer = inputBuffer.slice(headersEnd, fileDataEnd);
    
    // Trim trailing whitespace bytes (CRLF, LF, spaces) from the END only
    // This removes multipart artifacts without corrupting binary content
    var endPos = fileBuffer.length;
    
    // Scan backwards to find last non-whitespace byte
    while (endPos > 0) {
        var byte = fileBuffer[endPos - 1];
        // Check if byte is whitespace: space(32), CR(13), LF(10), tab(9) ONLY
        if (byte === 32 || byte === 13 || byte === 10 || byte === 9) {
            endPos--;
        } else {
            break;
        }
    }
    
    // Slice to remove trailing bytes
    if (endPos < fileBuffer.length) {
        logger.info('DEBUG: Trimming ' + (fileBuffer.length - endPos) + ' trailing whitespace bytes');
        fileBuffer = fileBuffer.slice(0, endPos);
    }
    
    // Validate extracted file
    if (fileBuffer.length === 0) {
        logger.error('DEBUG ERROR: Extracted file is empty after trimming');
        session.reject('Empty file attachment');
        return;
    }
    
    logger.info('DEBUG: File buffer extracted and cleaned: ' + fileBuffer.length + ' bytes');

    // Write file content to output (preserves binary data)
    session.output.write(fileBuffer);

    // Set headers
    hm.current.set('Content-Type', fileContentType);
    hm.current.set('Content-Transfer-Encoding', contentTransferEncoding);
    hm.current.set('Filename', filename);
    hm.current.remove('Content-Length'); // Let DataPower recalculate
    logger.info('DEBUG: Headers set - Content-Type: ' + fileContentType + ', Content-Transfer-Encoding: ' + contentTransferEncoding + ', Filename: ' + filename);

    // Set AMQP properties
    hm.current.set('AMQPCorrelationId', filename);
    hm.current.set('AMQPSubject', 'file-upload');
    
    var encodedProps = amqp.encodeProperties({ Filename: filename });
    hm.current.set('AMQPApplicationProperties', encodedProps);
    logger.info('DEBUG: AMQP properties set - CorrelationId: ' + filename + ', Subject: file-upload');

    // Route to ActiveMQ AMQP backend
  //  sm.routingUrl = 'amqp-broker://ActiveMQ?to=DP.E3.DOW.OUTBOUND';
      sm.routingUrl = 'amqp-broker://ActiveMQS?to=TEST';
    
    logger.info('========================================');
    logger.info('DEBUG: ROUTING TO BACKEND');
    logger.info('DEBUG: Backend: ActiveMQ, Queue: DP.E3.DOW.OUTBOUND');
    logger.info('DEBUG: URL: ' + sm.routingUrl);
    logger.info('DEBUG: File: ' + filename + ' (' + fileBuffer.length + ' bytes, ' + fileContentType + ')');
    logger.info('========================================');
});

