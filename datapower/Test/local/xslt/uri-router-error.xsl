<xsl:stylesheet version="1.0"
  xmlns:xsl="http://www.w3.org/1999/XSL/Transform"
  xmlns:dp="http://www.datapower.com/extensions"
  extension-element-prefixes="dp">

  <xsl:output method="text" omit-xml-declaration="yes"/>

  <xsl:variable name="origContentType"
                select="dp:variable('var://service/original-content-type')"/>

  <xsl:variable name="txid"
                select="dp:variable('var://service/transaction-id')"/>
  <xsl:variable name="errMsg"
                select="dp:variable('var://service/error-message')"/>
  <xsl:variable name="errSubcode"
                select="dp:variable('var://service/error-subcode')"/>

  <xsl:template match="/">
    <!-- Log the gateway-level error -->
    <xsl:message terminate="no"
                 dp:type="uri-router"
                 dp:priority="error">
      [uri-router][error-rule] tx=<xsl:value-of select="$txid"/>
      subcode=<xsl:value-of select="$errSubcode"/>
      msg=<xsl:value-of select="normalize-space($errMsg)"/>
    </xsl:message>

    <!-- Set a generic 502 status -->
    <dp:set-variable name="'var://service/HTTP/response-code'"
                     value="'502'"/>
    <dp:set-variable name="'var://service/HTTP/response-reason-phrase'"
                     value="'Bad Gateway'"/>

    <xsl:choose>
      <!-- XML error if original request was XML-ish -->
      <xsl:when test="contains($origContentType, 'xml')">
        <dp:set-variable name="'var://service/response-content-type'"
                         value="'application/xml'"/>

        <error>
          <code>502</code>
          <message>Gateway error</message>
          <transactionId><xsl:value-of select="$txid"/></transactionId>
          <details>
            <xsl:choose>
              <xsl:when test="string-length(normalize-space($errMsg)) &gt; 0">
                <xsl:value-of select="normalize-space($errMsg)"/>
              </xsl:when>
              <xsl:otherwise>Internal gateway failure</xsl:otherwise>
            </xsl:choose>
          </details>
          <subcode><xsl:value-of select="$errSubcode"/></subcode>
        </error>
      </xsl:when>

      <!-- Default: JSON error -->
      <xsl:otherwise>
        <dp:set-variable name="'var://service/response-content-type'"
                         value="'application/json'"/>

        <xsl:text>{
  "error": "Gateway error",
  "code": 502,
  "transactionId": "</xsl:text>
        <xsl:value-of select="$txid"/>
        <xsl:text>",
  "details": "</xsl:text>
        <xsl:choose>
          <xsl:when test="string-length(normalize-space($errMsg)) &gt; 0">
            <xsl:value-of select="translate(normalize-space($errMsg), '&quot;', '')"/>
          </xsl:when>
          <xsl:otherwise>Internal gateway failure</xsl:otherwise>
        </xsl:choose>
        <xsl:text>",
  "subcode": "</xsl:text>
        <xsl:value-of select="$errSubcode"/>
        <xsl:text>"
}</xsl:text>
      </xsl:otherwise>
    </xsl:choose>
  </xsl:template>
</xsl:stylesheet>
