// DataPower GatewayScript to detect encoding and convert ISO-8859-1 to UTF-8
// Logs detection, then converts if needed

// Configuration
var ENCODING_SCAN_LIMIT = 1000;  // Number of bytes to scan for encoding detection (1000 = first 1KB)
var VALIDATE_XML = true;          // Set to false to skip XML validation

session.input.readAsBuffer(function(error, buffer) {
    if (error) {
        console.debug('Error reading input: ' + error);
        session.reject(error);
        return;
    }
    
    try {
        console.debug('=== Encoding Detection and Conversion ===');
        console.debug('Buffer length: ' + buffer.length + ' bytes');
        
        var detectedEncoding = 'UNKNOWN';
        var needsConversion = false;
        
        // First, try to read XML encoding declaration
        var xmlDeclarationEncoding = null;
        var firstBytes = buffer.toString('latin1', 0, Math.min(buffer.length, 200));
        var xmlDeclMatch = firstBytes.match(/<\?xml[^>]*encoding\s*=\s*["']([^"']+)["']/i);
        if (xmlDeclMatch) {
            xmlDeclarationEncoding = xmlDeclMatch[1].toUpperCase();
            console.debug('XML Declaration encoding: ' + xmlDeclarationEncoding);
        }
        
        // Check for UTF-8 BOM
        if (buffer.length >= 3 && buffer[0] === 0xEF && buffer[1] === 0xBB && buffer[2] === 0xBF) {
            detectedEncoding = 'UTF-8';
            console.debug('DETECTED: UTF-8 (BOM present)');
        }
        // Use XML declaration if present
        else if (xmlDeclarationEncoding) {
            if (xmlDeclarationEncoding === 'UTF-8') {
                detectedEncoding = 'UTF-8';
                console.debug('DETECTED: UTF-8 (from XML declaration)');
            } else if (xmlDeclarationEncoding === 'ISO-8859-1' || xmlDeclarationEncoding === 'LATIN1') {
                detectedEncoding = 'ISO-8859-1';
                needsConversion = true;
                console.debug('DETECTED: ISO-8859-1 (from XML declaration, will convert to UTF-8)');
            } else {
                detectedEncoding = xmlDeclarationEncoding;
                console.debug('DETECTED: ' + xmlDeclarationEncoding + ' (from XML declaration)');
                console.debug('WARNING: Unsupported encoding - treating as ISO-8859-1');
                needsConversion = true;
            }
        }
        // Analyze content for UTF-8 validity as fallback
        else {
            var isValidUTF8 = true;
            var hasHighBytes = false;
            
            for (var i = 0; i < Math.min(buffer.length, ENCODING_SCAN_LIMIT); i++) {
                var byte = buffer[i];
                
                if (byte > 127) {
                    hasHighBytes = true;
                }
                
                // Check UTF-8 multi-byte sequences
                if (byte >= 0xC0 && byte <= 0xDF) {
                    if (i + 1 >= buffer.length || (buffer[i + 1] & 0xC0) !== 0x80) {
                        isValidUTF8 = false;
                        break;
                    }
                    i++;
                } else if (byte >= 0xE0 && byte <= 0xEF) {
                    if (i + 2 >= buffer.length || 
                        (buffer[i + 1] & 0xC0) !== 0x80 || 
                        (buffer[i + 2] & 0xC0) !== 0x80) {
                        isValidUTF8 = false;
                        break;
                    }
                    i += 2;
                } else if (byte >= 0xF0 && byte <= 0xF7) {
                    if (i + 3 >= buffer.length || 
                        (buffer[i + 1] & 0xC0) !== 0x80 || 
                        (buffer[i + 2] & 0xC0) !== 0x80 || 
                        (buffer[i + 3] & 0xC0) !== 0x80) {
                        isValidUTF8 = false;
                        break;
                    }
                    i += 3;
                } else if (byte >= 0x80 && byte < 0xC0) {
                    isValidUTF8 = false;
                    break;
                }
            }
            
            // Determine encoding based on byte analysis
            if (!hasHighBytes) {
                detectedEncoding = 'ASCII';
                console.debug('DETECTED: ASCII (no conversion needed)');
            } else if (isValidUTF8) {
                detectedEncoding = 'UTF-8';
                console.debug('DETECTED: UTF-8 (valid UTF-8 byte sequences)');
            } else {
                // Invalid UTF-8 - check for ISO-8859-1 byte patterns
                // ISO-8859-1 uses bytes 0xA0-0xFF for printable characters
                var hasISO88591Bytes = false;
                var iso88591Count = 0;
                
                for (var j = 0; j < Math.min(buffer.length, ENCODING_SCAN_LIMIT); j++) {
                    var b = buffer[j];
                    // Check for common ISO-8859-1 printable characters (0xA0-0xFF)
                    if (b >= 0xA0 && b <= 0xFF) {
                        hasISO88591Bytes = true;
                        iso88591Count++;
                    }
                }
                
                if (hasISO88591Bytes) {
                    detectedEncoding = 'ISO-8859-1';
                    needsConversion = true;
                    console.debug('DETECTED: ISO-8859-1 (found ' + iso88591Count + ' bytes in 0xA0-0xFF range, invalid UTF-8)');
                    console.debug('Will convert to UTF-8');
                } else {
                    detectedEncoding = 'UNKNOWN';
                    console.debug('DETECTED: UNKNOWN encoding (invalid UTF-8, no ISO-8859-1 patterns, no XML declaration)');
                    console.debug('WARNING: Cannot determine encoding - will NOT convert');
                }
            }
        }
        
        // Convert if needed
        var outputBuffer;
        if (needsConversion) {
            console.debug('Converting ISO-8859-1 to UTF-8...');
            console.debug('');
            
            // Log the ORIGINAL message BEFORE any stripping
            console.debug('=== ORIGINAL MESSAGE (BEFORE STRIPPING) ===');
            var originalHexDump = '';
            for (var orig = 0; orig < Math.min(buffer.length, 200); orig++) {
                var origHex = buffer[orig].toString(16).toUpperCase();
                if (origHex.length === 1) origHex = '0' + origHex;
                originalHexDump += origHex + ' ';
                if ((orig + 1) % 16 === 0) originalHexDump += '\n';
            }
            console.debug('Original hex (first 200 bytes):');
            console.debug(originalHexDump);
            console.debug('');
            console.debug('Original full message:');
            console.debug(buffer.toString('latin1'));
            console.debug('');
            
            // Check if content starts with XML declaration or root element
            // Look for either "<?xml" or "<" followed by a letter
            var xmlStartIndex = -1;
            var hasXmlDeclaration = false;
            
            // Check for <?xml declaration
            if (buffer.length >= 5 &&
                buffer[0] === 0x3C && buffer[1] === 0x3F &&
                buffer[2] === 0x78 && buffer[3] === 0x6D && buffer[4] === 0x6C) {
                xmlStartIndex = 0;
                hasXmlDeclaration = true;
                console.debug('XML declaration found at start - no prefix to strip');
            } else {
                // Look for first '<' that starts XML content
                for (var idx = 0; idx < buffer.length; idx++) {
                    if (buffer[idx] === 0x3C) {  // '<' character
                        // Check if it's <?xml or a root element
                        if (idx + 4 < buffer.length &&
                            buffer[idx + 1] === 0x3F &&
                            buffer[idx + 2] === 0x78 &&
                            buffer[idx + 3] === 0x6D &&
                            buffer[idx + 4] === 0x6C) {
                            hasXmlDeclaration = true;
                        }
                        xmlStartIndex = idx;
                        break;
                    }
                }
            }
            
            var strippedBuffer;
            if (xmlStartIndex > 0) {
                // Strip prefix before XML
                strippedBuffer = buffer.slice(xmlStartIndex);
                console.debug('Found XML at byte position ' + xmlStartIndex);
                console.debug('Stripped ' + xmlStartIndex + ' byte(s) prefix before XML');
                
                // Show what was stripped (in hex)
                var strippedHex = '';
                for (var s = 0; s < xmlStartIndex; s++) {
                    strippedHex += buffer[s].toString(16).toUpperCase() + ' ';
                }
                console.debug('Stripped prefix (hex): ' + strippedHex.trim());
            } else if (xmlStartIndex === 0) {
                console.debug('No prefix found - XML starts at beginning');
                strippedBuffer = buffer;
            } else {
                console.debug('WARNING: No XML start found in content!');
                strippedBuffer = buffer;
            }
            
            if (hasXmlDeclaration) {
                console.debug('XML declaration present - will be preserved');
            }
            
            // Decode as ISO-8859-1 (latin1)
            var isoString = strippedBuffer.toString('latin1');
            
            // Log stripped/processed input hex dump
            console.debug('=== AFTER STRIPPING PREFIX (ISO-8859-1) ===');
            var hexDump = '';
            for (var i = 0; i < Math.min(strippedBuffer.length, 200); i++) {
                var hex = strippedBuffer[i].toString(16).toUpperCase();
                if (hex.length === 1) hex = '0' + hex;
                hexDump += hex + ' ';
                if ((i + 1) % 16 === 0) hexDump += '\n';
            }
            console.debug('Hex (first 200 bytes):');
            console.debug(hexDump);
            console.debug('');
            console.debug('Full payload as ISO-8859-1:');
            console.debug(isoString);
            console.debug('');
            
            // Re-encode as UTF-8 (default)
            outputBuffer = Buffer.from(isoString, 'utf8');
            
            // Validate XML after conversion
            if (VALIDATE_XML) {
                try {
                    console.debug('Validating converted XML...');
                    var xmlString = outputBuffer.toString('utf8');
                    var xmlDoc = XML.parse(xmlString);
                    console.debug('XML validation successful - document is well-formed');
                } catch (parseError) {
                    console.error('XML VALIDATION FAILED after conversion: ' + parseError.toString());
                    console.error('Invalid XML - rejecting message');
                    session.reject('Invalid XML after conversion: ' + parseError.toString());
                    return;
                }
            }
            
            // Log converted output
            console.debug('=== CONVERTED OUTPUT (UTF-8) ===');
            var convertedHexDump = '';
            for (var j = 0; j < Math.min(outputBuffer.length, 200); j++) {
                var convertedHex = outputBuffer[j].toString(16).toUpperCase();
                if (convertedHex.length === 1) convertedHex = '0' + convertedHex;
                convertedHexDump += convertedHex + ' ';
                if ((j + 1) % 16 === 0) convertedHexDump += '\n';
            }
            console.debug('Hex (first 200 bytes):');
            console.debug(convertedHexDump);
            console.debug('');
            console.debug('Full payload as UTF-8:');
            console.debug(outputBuffer.toString('utf8'));
            console.debug('');
            
            console.debug('Original size (with prefix): ' + buffer.length + ' bytes');
            console.debug('Stripped size: ' + strippedBuffer.length + ' bytes');
            console.debug('Converted size: ' + outputBuffer.length + ' bytes');
            console.debug('Conversion complete!');
        } else {
            console.debug('No conversion needed - passing through as-is');
            outputBuffer = buffer;
            
            // Validate XML even when no conversion needed
            if (VALIDATE_XML) {
                try {
                    console.debug('Validating XML (no conversion)...');
                    var xmlStr = outputBuffer.toString('utf8');
                    var xmlDocument = XML.parse(xmlStr);
                    console.debug('XML validation successful - document is well-formed');
                } catch (validationError) {
                    console.error('XML VALIDATION FAILED: ' + validationError.toString());
                    console.error('Invalid XML - rejecting message');
                    session.reject('Invalid XML: ' + validationError.toString());
                    return;
                }
            }
        }
        
        console.debug('=== End Detection and Conversion ===\n');
        
        // Write output
        session.output.write(outputBuffer);
        
    } catch (e) {
        console.error('Error in detection/conversion: ' + e.toString());
        session.reject(e.toString());
    }
});

// Made with Bob
