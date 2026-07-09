<?xml version="1.0" encoding="UTF-8"?>
<!--
  DataPower XSLT: Set AMQP Headers for OUTPUT Queue
  
  Purpose: Set proper AMQP headers on response so payload is visible in ActiveMQ UI
  
  Key Headers:
    - AMQPBodyType: 'data' (makes payload visible as text/binary)
    - AMQPDurable: 'true' (message persistence)
    - AMQPCorrelationId: Preserves from request for message tracking
    - Content-Type: Preserves from backend or sets default
    - AMQPPriority: '4' (message priority)
  
  Usage: Add this as an XSLT Transform action in your MPGW Response Rule
  
  Note: This is functionally equivalent to set-amqp-headers.js
        but implemented in XSLT for environments that prefer XSLT over GatewayScript
  
  Author: DataPower Integration Team
  Date: 2026-06-06
-->
<xsl:stylesheet version="1.0" 
                xmlns:xsl="http://www.w3.org/1999/XSL/Transform"
                xmlns:dp="http://www.datapower.com/extensions"
                extension-element-prefixes="dp"
                exclude-result-prefixes="dp">
  
  <xsl:output method="xml" encoding="UTF-8" omit-xml-declaration="no"/>
  
  <!-- ========================================================================
       MAIN TEMPLATE
       ======================================================================== -->
  
  <xsl:template match="/">
    
    <!-- Log start of processing -->
    <xsl:message dp:priority="info">
      <xsl:text>=== XSLT: Setting AMQP Headers ===</xsl:text>
    </xsl:message>
    
    <!-- ====================================================================
         READ EXISTING HEADERS WITH FALLBACK LOGIC
         ==================================================================== -->
    
    <!-- Get correlation ID from REQUEST headers with fallback chain:
         1. Try AMQPCorrelationId
         2. Try X-Global-Transaction-ID
         3. Use fallback value -->
    <xsl:variable name="correlationId">
      <xsl:choose>
        <xsl:when test="dp:request-header('AMQPCorrelationId')">
          <xsl:value-of select="dp:request-header('AMQPCorrelationId')"/>
        </xsl:when>
        <xsl:when test="dp:request-header('X-Global-Transaction-ID')">
          <xsl:value-of select="dp:request-header('X-Global-Transaction-ID')"/>
        </xsl:when>
        <xsl:otherwise>
          <xsl:text>NO-CORRELATION-ID</xsl:text>
        </xsl:otherwise>
      </xsl:choose>
    </xsl:variable>
    
    <!-- Get content type from REQUEST headers with fallback to default -->
    <xsl:variable name="contentType">
      <xsl:choose>
        <xsl:when test="dp:request-header('Content-Type')">
          <xsl:value-of select="dp:request-header('Content-Type')"/>
        </xsl:when>
        <xsl:otherwise>
          <xsl:text>text/xml</xsl:text>
        </xsl:otherwise>
      </xsl:choose>
    </xsl:variable>
    
    <!-- Log retrieved values -->
    <xsl:message dp:priority="info">
      <xsl:text>Correlation ID: </xsl:text>
      <xsl:value-of select="$correlationId"/>
    </xsl:message>
    <xsl:message dp:priority="info">
      <xsl:text>Content-Type: </xsl:text>
      <xsl:value-of select="$contentType"/>
    </xsl:message>
    
    <!-- ====================================================================
         SET AMQP RESPONSE HEADERS
         ==================================================================== -->
    
    <!-- REQUIRED: Set body type to 'data' for visible payload -->
    <dp:set-http-response-header name="'AMQPBodyType'" value="'data'"/>
    
    <!-- REQUIRED: Set persistence to true for durable messages -->
    <dp:set-http-response-header name="'AMQPDurable'" value="'true'"/>
    
    <!-- RECOMMENDED: Set correlation ID for message tracking -->
    <dp:set-http-response-header name="'AMQPCorrelationId'" value="$correlationId"/>
    
    <!-- RECOMMENDED: Set content type -->
    <dp:set-http-response-header name="'Content-Type'" value="$contentType"/>
    
    <!-- OPTIONAL: Set message priority -->
    <dp:set-http-response-header name="'AMQPPriority'" value="'4'"/>
    
    <!-- Log success -->
    <xsl:message dp:priority="info">
      <xsl:text>AMQP headers set successfully:</xsl:text>
    </xsl:message>
    <xsl:message dp:priority="info">
      <xsl:text>  AMQPBodyType: data</xsl:text>
    </xsl:message>
    <xsl:message dp:priority="info">
      <xsl:text>  AMQPDurable: true (Persistent)</xsl:text>
    </xsl:message>
    <xsl:message dp:priority="info">
      <xsl:text>  AMQPCorrelationId: </xsl:text>
      <xsl:value-of select="$correlationId"/>
    </xsl:message>
    <xsl:message dp:priority="info">
      <xsl:text>  Content-Type: </xsl:text>
      <xsl:value-of select="$contentType"/>
    </xsl:message>
    <xsl:message dp:priority="info">
      <xsl:text>  AMQPPriority: 4</xsl:text>
    </xsl:message>
    
    <!-- ====================================================================
         PASS THROUGH PAYLOAD
         ==================================================================== -->
    
    <!-- Copy input document to output unchanged -->
    <xsl:copy-of select="."/>
    
    <xsl:message dp:priority="info">
      <xsl:text>=== End AMQP Header Setting ===</xsl:text>
    </xsl:message>
    
  </xsl:template>
  
</xsl:stylesheet>

