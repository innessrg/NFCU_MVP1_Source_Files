/**
 * Diagnostic script to check what's in the INPUT context
 */

var hm = require('header-metadata');

console.info('=== DIAGNOSTIC START ===');

// Check Content-Type
var contentType = hm.current.get('Content-Type');
console.info('Content-Type: ' + contentType);

// Check original content type
var originalContentType = hm.original.get('Content-Type');
console.info('Original Content-Type: ' + originalContentType);

// Check service variable
console.info('Checking service variables...');
try {
    var origCT = session.name('var').getVariable('var://service/original-content-type');
    console.info('var://service/original-content-type: ' + origCT);
} catch (e) {
    console.error('Could not read original-content-type: ' + e);
}

// Try to read INPUT context
console.info('Reading INPUT context...');
session.INPUT.readAsBuffer(function(err, buf) {
    if (err) {
        console.error('Failed to read INPUT: ' + err);
    } else {
        console.info('INPUT size: ' + buf.length + ' bytes');
        console.info('INPUT first 200 chars: ' + buf.toString('utf8').substring(0, 200));
    }
});

// Try to read input context
console.info('Reading input context...');
session.input.readAsBuffer(function(err, buf) {
    if (err) {
        console.error('Failed to read input: ' + err);
    } else {
        console.info('input size: ' + buf.length + ' bytes');
        console.info('input first 200 chars: ' + buf.toString('utf8').substring(0, 200));
    }
});

// Check if attachments exist
console.info('Checking for attachments...');
session.input.attachment.get(0, function(err, att) {
    if (err) {
        console.error('Attachment 0 error: ' + JSON.stringify(err));
    } else if (!att) {
        console.info('Attachment 0 is null/undefined');
    } else {
        console.info('Attachment 0 EXISTS!');
        console.info('Attachment headers: ' + JSON.stringify(att.headers.get()));
    }
});

console.info('=== DIAGNOSTIC END ===');

// Made with Bob
