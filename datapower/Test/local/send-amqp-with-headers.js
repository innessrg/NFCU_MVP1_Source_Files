/**
 * GatewayScript: Set AMQP Backend Routing
 *
 * Purpose:
 *   Routes HTTP requests to an AMQP queue using the Filename
 *   HTTP header as the AMQP correlation-id.
 *
 * Input (HTTP Request):
 *   POST /service
 *   Headers:
 *     Filename: CBAJO191022726134958.eft
 *   Body: multipart/mixed (file content, passed through unchanged)
 *
 * Output (AMQP Message):
 *   Queue: DP.E3.DOW.OUTBOUND
 *   Properties:
 *     correlation-id: CBAJO191022726134958.eft
 *   Body: multipart/mixed (unchanged)
 *
 * Author: Bob (AI Assistant)
 * Date: 2026-02-27
 */

var sm = require('service-metadata');
var hm = require('header-metadata');

// Read the Filename HTTP header and use it as the AMQP correlation-id
var filename = hm.current.get('Filename') || 'no-filename-provided.eft';

console.info('Received Filename header: ' + filename);

// Set the filename as the AMQP message-id
hm.current.set('AMQPMsgId', filename);

console.info('AMQP message-id set to: ' + filename);

// Set the AMQP broker URL as the backend routing URL
sm.routingUrl = 'amqp-broker://ActiveMQ?to=DP.E3.DOW.OUTBOUND';

console.info('Backend routing URL set to: ' + sm.routingUrl);

// Made with Bob
