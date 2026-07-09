/**
 * GatewayScript: Set Headers and Route to AMQP Backend
 * 
 * Purpose:
 *   Sets all necessary headers and AMQP properties, then routes to ActiveMQ
 *   Can be used after attachment extraction or with any message content
 *
 * Configuration:
 *   - Requires an AMQP Backend object named "ActiveMQ" in DataPower
 *   - Queue name: DP.E3.DOW.OUTBOUND
 *
 * Use in: Multi-Protocol Gateway Request Rule
 */

var sm = require('service-metadata');
var amqp = require('amqp');
var hm = require('header-metadata');

// Create custom logger for amqpAttachment category (same as extract-attachment-simple.js)
var logger = console.options({'category': 'amqpAttachment'});

// Get values from headers or use defaults
var filename = hm.current.get('Filename') || 'unknown-file.dat';
var fileContentType = hm.current.get('Content-Type') || 'application/octet-stream';
var contentTransferEncoding = hm.current.get('Content-Transfer-Encoding') || 'binary';

logger.info('========================================');
logger.info('DEBUG: Setting Headers and Routing to AMQP');
logger.info('========================================');

// Set headers
//hm.current.set('Content-Type', fileContentType);
//hm.current.set('Content-Transfer-Encoding', contentTransferEncoding);
hm.current.set('Filename', filename);
//hm.current.remove('Content-Length'); // Let DataPower recalculate

logger.info('DEBUG: Headers set - Content-Type: ' + fileContentType + ', Content-Transfer-Encoding: ' + contentTransferEncoding + ', Filename: ' + filename);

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
logger.info('DEBUG: File: ' + filename + ' (' + fileContentType + ', ' + contentTransferEncoding + ')');
logger.info('========================================');

// Made with Bob