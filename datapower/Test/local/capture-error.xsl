<?xml version="1.0" encoding="UTF-8"?>
<xsl:stylesheet version="1.0" 
    xmlns:xsl="http://www.w3.org/1999/XSL/Transform"
    xmlns:dp="http://www.datapower.com/extensions"
    extension-element-prefixes="dp"
    exclude-result-prefixes="dp">
    
    <!--
        DataPower Error Handler - Generate Error XML
        
        Reads DataPower error variables and creates error XML response
        Sets AMQP headers for error queue routing
        
        IMPORTANT: Set Transform Input to NULL to prevent invalid XML failures
        
        NOTE: This does NOT capture the original payload in the error XML.
        If you need to capture the original payload, use GatewayScript instead:
        - Use decode-amqp-message.js to decode AMQP and capture payload
        
        Usage: Add this as an Error Rule action in your MPGW
        Configure Transform action with Input = NULL
    -->
    
    <xsl:output method="xml" encoding="UTF-8" indent="yes"/>
    
    <xsl:template match="/">
        
        <!-- Read DataPower error variables -->
        <xsl:variable name="errorMessage" select="dp:variable('var://service/error-message')"/>
        <xsl:variable name="errorSubcode" select="dp:variable('var://service/error-subcode')"/>
        
        <!-- Read correlation ID from REQUEST headers -->
        <xsl:variable name="correlationId">
            <xsl:choose>
                <xsl:when test="dp:request-header('AMQPCorrelationId')">
                    <xsl:value-of select="dp:request-header('AMQPCorrelationId')"/>
                </xsl:when>
                <xsl:when test="dp:request-header('X-Global-Transaction-ID')">
                    <xsl:value-of select="dp:request-header('X-Global-Transaction-ID')"/>
                </xsl:when>
                <xsl:otherwise>NO-CORR-ID</xsl:otherwise>
            </xsl:choose>
        </xsl:variable>
        
        <!-- Set AMQP headers for error queue (RESPONSE headers) -->
        <dp:set-http-response-header name="'AMQPBodyType'" value="'data'"/>
        <dp:set-http-response-header name="'AMQPDurable'" value="'true'"/>
        <dp:set-http-response-header name="'AMQPCorrelationId'" value="$correlationId"/>
        <dp:set-http-response-header name="'Content-Type'" value="'text/xml'"/>
        
        <!-- Generate error XML (values are automatically XML-escaped) -->
        <ErrorInfo>
            <ErrorCode>
                <xsl:choose>
                    <xsl:when test="$errorSubcode">
                        <xsl:value-of select="$errorSubcode"/>
                    </xsl:when>
                    <xsl:otherwise>0x00000000</xsl:otherwise>
                </xsl:choose>
            </ErrorCode>
            <ErrorMessage>
                <xsl:choose>
                    <xsl:when test="$errorMessage">
                        <xsl:value-of select="$errorMessage"/>
                    </xsl:when>
                    <xsl:otherwise>Unknown error</xsl:otherwise>
                </xsl:choose>
            </ErrorMessage>
            <CorrelationId>
                <xsl:value-of select="$correlationId"/>
            </CorrelationId>
            <Timestamp>
                <xsl:value-of select="dp:time-value()"/>
            </Timestamp>
        </ErrorInfo>
        
    </xsl:template>
    
</xsl:stylesheet>

