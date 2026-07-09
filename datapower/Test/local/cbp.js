/**
 * GatewayScript: Extract File from Multipart and Route to Backend
 * File: local:///cbp.js
 *
 * Purpose:
 *   Extracts binary file attachments from multipart/form-data requests using
 *   pure buffer-based parsing (no string conversion) to preserve binary integrity.
 *   Routes extracted file to backend (ActiveMQ or HTTP test endpoint).
 *
 * Processing Flow:
 *   1. Read filename from HTTP header
 *   2. Parse multipart boundary from Content-Type header
 *   3. Read entire multipart message as binary buffer
 *   4. Locate fileData part using byte-level pattern matching
 *   5. Extract file content between part headers and boundary
 *   6. Write extracted bytes to output stream
 *   7. Set backend headers (Content-Type, Filename, AMQPCorrelationId)
 *   8. Route to configured backend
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
 * DataPower-Specific APIs Used:
 *   session.input/output: DataPower global object for reading/writing message data
 *   header-metadata: Module for accessing and modifying HTTP/AMQP headers
 *   service-metadata: Module for controlling backend routing (sm.routingUrl)
 *   console.options(): DataPower extension for custom log categories
 *   msg.readAsBuffer(): Async method to read entire message as binary buffer
 *
 * Key Features:
 *   - Pure buffer operations (no string conversion)
 *   - Preserves binary data integrity for PDFs, images, etc.
 *   - Byte-level boundary detection
 *   - Supports files up to configured buffer size (200 MB)
 */

var hm = require('header-metadata');
var msg = session.input;

// Create custom logger for amqpAttachment category
var logger = console.options({'category': 'amqpAttachment'});

// Get filename from HTTP header (required for AMQP correlation)
var filename = hm.current.get('Filename') || 'unknown-file.dat';
logger.info('Filename from HTTP header: ' + filename);

// Extract multipart boundary from Content-Type header
var ct = hm.current.get('Content-Type') || '';
var boundaryMatch = ct.match(/boundary="?([^";]+)/);

if (!boundaryMatch) {
  logger.error('No boundary found in Content-Type: ' + ct);
  session.output.write('No boundary found');
  return;
}

// Prepend -- to boundary as per multipart spec
var boundary = '--' + boundaryMatch[1];
var boundaryBuf = new Buffer(boundary, 'ascii');
logger.info('Multipart boundary: ' + boundary);

/**
 * Helper function: Find byte pattern in buffer
 * Performs byte-by-byte comparison to locate needle in haystack
 * @param {Buffer} haystack - Buffer to search in
 * @param {Buffer} needle - Pattern to search for
 * @param {number} startPos - Starting position (optional)
 * @return {number} Position of match or -1 if not found
 */
function findInBuffer(haystack, needle, startPos) {
  startPos = startPos || 0;
  for (var i = startPos; i <= haystack.length - needle.length; i++) {
    var found = true;
    for (var j = 0; j < needle.length; j++) {
      if (haystack[i + j] !== needle[j]) {
        found = false;
        break;
      }
    }
    if (found) return i;
  }
  return -1;
}

/**
 * Helper function: Find last occurrence of pattern in buffer
 * Used to locate the final boundary marker before file content ends
 * @param {Buffer} haystack - Buffer to search in
 * @param {Buffer} needle - Pattern to search for
 * @return {number} Position of last match or -1 if not found
 */
function findLastInBuffer(haystack, needle) {
  var lastPos = -1;
  var pos = 0;
  while ((pos = findInBuffer(haystack, needle, pos)) !== -1) {
    lastPos = pos;
    pos++;
  }
  return lastPos;
}

// Read entire multipart message as binary buffer (preserves all bytes)
msg.readAsBuffer(function(err, buf) {
  if (err) {
    logger.error('Failed to read input buffer: ' + err);
    session.output.write('Read error');
    return;
  }
  
  logger.info('Multipart message size: ' + buf.length + ' bytes');
  
  // Define search patterns as buffers for byte-level matching
  var crlfcrlf = new Buffer('\r\n\r\n', 'ascii');        // End of part headers
  var fileDataMarker = new Buffer('name="fileData"', 'ascii'); // File part identifier (form-data format)
  var attachmentMarker = new Buffer('Content-Disposition: attachment', 'ascii'); // Alternative format
  var crlfDash = new Buffer('\r\n--', 'ascii');          // Boundary prefix pattern
  
  // Locate first boundary in the multipart message
  var boundaryPos = findInBuffer(buf, boundaryBuf, 0);
  if (boundaryPos === -1) {
    logger.error('Multipart boundary not found in buffer');
    session.output.write('Boundary not found');
    return;
  }
  
  // Iterate through multipart parts to find file attachment
  var searchPos = boundaryPos;
  while (searchPos !== -1) {
    // Find the next boundary marker
    var nextBoundary = findInBuffer(buf, boundaryBuf, searchPos + boundaryBuf.length);
    if (nextBoundary === -1) break;
    
    // Define the current part boundaries
    var partStart = searchPos + boundaryBuf.length;
    var partEnd = nextBoundary;
    
    // Check if this part contains name="fileData" (form-data format)
    var fileDataPos = findInBuffer(buf, fileDataMarker, partStart);
    
    // Also check for Content-Disposition: attachment (customer format)
    var attachmentPos = findInBuffer(buf, attachmentMarker, partStart);
    
    if ((fileDataPos !== -1 && fileDataPos < partEnd) || (attachmentPos !== -1 && attachmentPos < partEnd)) {
      if (fileDataPos !== -1 && fileDataPos < partEnd) {
        logger.info('Located fileData part in multipart message (form-data format)');
      } else {
        logger.info('Located attachment part in multipart message (Content-Disposition: attachment format)');
      }
      
      // Find end of part headers (double CRLF)
      var hdrEnd = findInBuffer(buf, crlfcrlf, partStart);
      if (hdrEnd === -1) {
        logger.error('Part headers end marker not found');
        searchPos = nextBoundary;
        continue;
      }
      
      // File content starts after headers (skip CRLFCRLF = 4 bytes)
      var contentStart = hdrEnd + 4;
      
      logger.info('Part boundaries: start=' + partStart + ', end=' + partEnd + ', headerEnd=' + hdrEnd + ', contentStart=' + contentStart);
      
      // Find end of file content (CRLF before closing boundary)
      // Search in sliced buffer to avoid false matches earlier in message
      var contentEnd = findLastInBuffer(buf.slice(contentStart, partEnd), crlfDash);
      logger.info('Content end search result: ' + contentEnd);
      
      if (contentEnd !== -1) {
        // Adjust relative position to absolute buffer position
        contentEnd = contentStart + contentEnd;
      } else {
        // No CRLF-- found, use part end as fallback
        contentEnd = partEnd;
      }
      
      logger.info('Extracting file bytes from position ' + contentStart + ' to ' + contentEnd);
      logger.info('Expected file size: ' + (contentEnd - contentStart) + ' bytes');
      
      // Extract file bytes using buffer slice (preserves binary data)
      var fileBytes = buf.slice(contentStart, contentEnd);
      
      logger.info('========================================');
      logger.info('EXTRACTION COMPLETE');
      logger.info('File size: ' + fileBytes.length + ' bytes');
      logger.info('First 20 bytes (hex): ' + fileBytes.slice(0, 20).toString('hex'));
      logger.info('Last 20 bytes (hex): ' + fileBytes.slice(-20).toString('hex'));
      logger.info('Buffer type verified: ' + (fileBytes instanceof Buffer));
      logger.info('========================================');
      
      // Write extracted file bytes to output stream
      logger.info('Writing ' + fileBytes.length + ' bytes to output stream');
      session.output.write(fileBytes);
      logger.info('Output write completed successfully');
      
      // Set backend headers
      hm.current.set('Content-Type', 'application/octet-stream');
      hm.current.set('Filename', filename);
      hm.current.remove('Content-Length'); // Let DataPower recalculate
      
      // Set AMQP correlation ID for message tracking
      hm.current.set('AMQPCorrelationId', filename);
      logger.info('Headers set: Content-Type=application/octet-stream, Filename=' + filename + ', AMQPCorrelationId=' + filename);
      
      // Configure backend routing
      var sm = require('service-metadata');
      
      // Production: Route to ActiveMQ AMQP backend
      // sm.routingUrl = 'amqp-broker://ActiveMQ?to=DP.E3.DOW.OUTBOUND';
      // logger.info('Routing to ActiveMQ queue: DP.E3.DOW.OUTBOUND');
      
      // Testing: Route to HTTP test endpoint
      sm.routingUrl = 'http://httpbin.org/post';
      logger.info('Routing to test endpoint: ' + sm.routingUrl);
      logger.info('NOTE: Using httpbin.org for testing - switch to ActiveMQ for production');
      
      return;
    }
    
    // Move to next part
    searchPos = nextBoundary;
  }
  
  // fileData part not found in any multipart part
  logger.error('fileData part not found in multipart message');
  session.output.write('fileData not found');
});