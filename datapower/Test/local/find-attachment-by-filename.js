// Non-XML: manually parse multipart/form-data and extract fileData part
var msg = session.input;
msg.readAsBuffer(function(err, buf) {
  if (err) {
    console.error('Buffer read error:', err);
    session.output.write('Read error');
    return;
  }

  console.info('Raw body size:', buf.length);

  // Get boundary from Content-Type header
  var ct = msg.headers['Content-Type'] || '';
  var boundaryMatch = ct.match(/boundary="?([^";]+)/);
  if (!boundaryMatch) {
    console.error('No boundary found in Content-Type:', ct);
    session.output.write('No boundary');
    return;
  }

  var boundary = '--' + boundaryMatch[1];
  console.info('Boundary:', boundary);

  // Split into parts (binary-safe)
  var bodyStr = buf.toString('binary');
  var parts = bodyStr.split(boundary);
  
  for (var i = 1; i < parts.length - 1; i++) {  // skip first/last
    var part = parts[i];
    console.debug('Part', i, 'size:', part.length);
    
    if (part.indexOf('name="fileData"') !== -1) {
      // Find end of headers (look for \r\n\r\n)
      var hdrEnd = part.indexOf('\r\n\r\n');
      if (hdrEnd === -1) continue;
      
      var contentStart = hdrEnd + 4;
      var contentEnd = part.lastIndexOf('\r\n--');
      var fileBytes = new Buffer(part.substr(contentStart, contentEnd - contentStart), 'binary');
      
      console.info('fileData found! Extracted', fileBytes.length, 'bytes');
      
      // Write JUST the file bytes to output
      session.input.body.write(fileBytes);
      
      // Set proper Content-Type for backend
      var hm = require('header-metadata');
      hm.current.set('Content-Type', 'application/octet-stream');
      hm.current.remove('Content-Length');
      
      return;
    }
  }
  
  console.error('fileData part not found');
  session.output.write('fileData not found');
});
