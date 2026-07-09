/**
 * DataPower GatewayScript: Unwrap AMQP Message (Simplified)
 * 
 * Purpose: Extract the actual payload from AMQP message framing
 * Uses the simpler amqp.decode() method instead of Reader/unwrap
 * 
 * Usage: Add this as the FIRST action in your MPGW processing policy
 * 
 * Author: DataPower Integration Team
 * Date: 2026-05-18
 */

var amqp = require('amqp');

session.input.readAsBuffer(function(error, data) {
    if (error) {
        console.error('Error reading input: ' + error);
        session.reject('Failed to read input: ' + error);
        return;
    }
    
    try {
        console.info('Raw AMQP message size: ' + data.length + ' bytes');
        
        // Use the simpler decode method to extract payload
        var payload = amqp.decode(data);
        
        console.info('Payload type: ' + typeof payload);
        
        // Write the decoded payload
        session.output.write(payload);
        
        console.info('Successfully decoded AMQP message');
        
    } catch (e) {
        console.error('Error decoding AMQP message: ' + e.toString());
        console.error('Stack: ' + e.stack);
        session.reject('Failed to decode AMQP message: ' + e.toString());
    }
});


