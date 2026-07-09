// DataPower GatewayScript Router
// Reads routes from routes.json and performs content-based routing
// Following DataPower documentation for file access

var sm = require('service-metadata');
var urlopen = require('urlopen');

// Get request URI
var requestURI = sm.getVar('var://service/URI');

console.info('GWS Router - Request URI: ' + requestURI);

// Read input first (required for proper async handling)
session.input.readAsBuffers(function(inputError, input) {
    if (inputError) {
        console.error('Error reading input: ' + inputError);
        session.output.write('Error processing request');
        return;
    }
    
    // Load routes.json from DataPower file system
    urlopen.open('local:///gws/routes.json', function(openError, response) {
        if (openError) {
            console.error('Failed to open routes.json: ' + openError.errorMessage);
            sm.setVar('var://service/error-protocol-response', '500');
            session.output.write(JSON.stringify({
                error: {
                    code: 500,
                    message: 'Failed to load routing configuration',
                    uri: requestURI
                }
            }));
            return;
        }
        
        // Check status code
        if (response.statusCode !== 200) {
            console.error('Unable to open routes.json, statusCode: ' + response.statusCode + 
                         ', reasonPhrase: ' + response.reasonPhrase);
            sm.setVar('var://service/error-protocol-response', '500');
            session.output.write(JSON.stringify({
                error: {
                    code: 500,
                    message: 'Routing configuration unavailable',
                    uri: requestURI
                }
            }));
            return;
        }
        
        // Read file as Buffer
        response.readAsBuffer(function(readError, data) {
            if (readError) {
                console.error('Error reading routes.json: ' + readError.toString());
                sm.setVar('var://service/error-protocol-response', '500');
                session.output.write(JSON.stringify({
                    error: {
                        code: 500,
                        message: 'Error reading routing configuration',
                        uri: requestURI
                    }
                }));
                return;
            }
            
            // Parse JSON
            var routesData;
            try {
                routesData = JSON.parse(data.toString());
            } catch (parseError) {
                console.error('Error parsing routes.json: ' + parseError.toString());
                sm.setVar('var://service/error-protocol-response', '500');
                session.output.write(JSON.stringify({
                    error: {
                        code: 500,
                        message: 'Invalid routing configuration',
                        uri: requestURI
                    }
                }));
                return;
            }
            
            // Find matching route
            var matchedRoute = null;
            var routes = routesData.routes;
            
            for (var i = 0; i < routes.length; i++) {
                if (routes[i].uri === requestURI) {
                    matchedRoute = routes[i];
                    break;
                }
            }
            
            if (matchedRoute) {
                // Route found - set routing URL
                console.info('Matched route - Routing to: ' + matchedRoute.target);
                sm.setVar('var://service/routing-url', matchedRoute.target);
                
                // Set SSL profile if specified
                if (matchedRoute.sslprofile) {
                    console.info('Setting SSL Profile: ' + matchedRoute.sslprofile);
                    sm.setVar('var://service/routing-url-sslprofile', matchedRoute.sslprofile);
                }
                
                // Write input to output to continue processing
                session.output.write(input);
                
            } else {
                // No route found - return 404
                console.error('No route found for URI: ' + requestURI);
                sm.setVar('var://service/error-protocol-response', '404');
                sm.setVar('var://service/error-protocol-reason-phrase', 'Not Found');
                
                session.output.write(JSON.stringify({
                    error: {
                        code: 404,
                        message: 'Route not found',
                        uri: requestURI,
                        timestamp: new Date().toISOString()
                    }
                }));
            }
        });
    });
});

// Made with Bob
