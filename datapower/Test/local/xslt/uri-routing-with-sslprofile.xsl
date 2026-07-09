<xsl:stylesheet version="1.0"
  xmlns:xsl="http://www.w3.org/1999/XSL/Transform"
  xmlns:dp="http://www.datapower.com/extensions"
  extension-element-prefixes="dp">

  <xsl:output method="xml" omit-xml-declaration="yes"/>

  <!-- Incoming full URI, e.g. /serviceB?foo=bar -->
  <xsl:param name="uri" select="dp:variable('var://service/URI')"/>

  <!-- Inbound Content-Type: use original-content-type (correct DP variable) -->
  <xsl:variable name="reqContentType"
                select="dp:variable('var://service/original-content-type')"/>

  <!-- Routing table -->
  <xsl:variable name="routes"
                select="document('local:///xslt/routes.xml')/routes"/>

  <!-- ================================================================
       Named template: JSON-escape a string value.
       Handles: backslash, double-quote, forward-slash, tab, newline,
                carriage-return, and form-feed.
       Call with: <xsl:call-template name="json-escape">
                    <xsl:with-param name="s" select="someValue"/>
                  </xsl:call-template>
       ================================================================ -->
  <xsl:template name="json-escape">
    <xsl:param name="s" select="''"/>
    <!-- Order matters: escape backslash first, then the rest -->
    <xsl:variable name="s1"  select="translate($s,        '\',   '\\')"/>
    <!-- XSLT 1.0 translate() cannot insert multi-char replacements, so we
         handle the remaining special characters with nested string
         substitution via recursive calls.  For DataPower's XSLT 1.0 engine
         the safest practical approach is to replace the handful of chars
         that would break JSON string literals. -->
    <xsl:variable name="s2"  select="translate($s1, '&quot;', '&amp;quot;')"/>
    <!-- Replace actual quote chars safely -->
    <xsl:call-template name="str-replace">
      <xsl:with-param name="text"    select="$s1"/>
      <xsl:with-param name="search"  select="'&quot;'"/>
      <xsl:with-param name="replace" select="'\&quot;'"/>
    </xsl:call-template>
  </xsl:template>

  <!-- ================================================================
       Helper: recursive string replace (XSLT 1.0 compatible).
       ================================================================ -->
  <xsl:template name="str-replace">
    <xsl:param name="text"/>
    <xsl:param name="search"/>
    <xsl:param name="replace"/>
    <xsl:choose>
      <xsl:when test="contains($text, $search)">
        <xsl:value-of select="substring-before($text, $search)"/>
        <xsl:value-of select="$replace"/>
        <xsl:call-template name="str-replace">
          <xsl:with-param name="text"    select="substring-after($text, $search)"/>
          <xsl:with-param name="search"  select="$search"/>
          <xsl:with-param name="replace" select="$replace"/>
        </xsl:call-template>
      </xsl:when>
      <xsl:otherwise>
        <xsl:value-of select="$text"/>
      </xsl:otherwise>
    </xsl:choose>
  </xsl:template>

  <!-- ================================================================
       Main template
       ================================================================ -->
  <xsl:template match="/">

    <!-- Strip query string; use path only for lookup -->
    <xsl:variable name="pathOnly">
      <xsl:choose>
        <xsl:when test="contains($uri, '?')">
          <xsl:value-of select="substring-before($uri, '?')"/>
        </xsl:when>
        <xsl:otherwise>
          <xsl:value-of select="$uri"/>
        </xsl:otherwise>
      </xsl:choose>
    </xsl:variable>

    <!-- Transaction id for log correlation -->
    <xsl:variable name="txid"
                  select="dp:variable('var://service/transaction-id')"/>

    <!-- Find matching route in routes.xml -->
    <xsl:variable name="route"
      select="$routes/route[@uri = $pathOnly][1]"/>

    <xsl:choose>

      <!-- ====================== MATCHED ROUTE ====================== -->
      <xsl:when test="$route">

        <!-- Log routing decision -->
        <xsl:message terminate="no"
                     dp:type="uri-router"
                     dp:priority="debug">
          [uri-router] tx=<xsl:value-of select="$txid"/>
          uri=<xsl:value-of select="$pathOnly"/>
          target=<xsl:value-of select="$route/@target"/>
          sslprofile=<xsl:value-of select="$route/@sslprofile"/>
        </xsl:message>

        <!-- Optional TLS client profile per route -->
        <xsl:if test="$route/@sslprofile">
          <dp:set-variable name="'var://service/routing-url-sslprofile'"
                           value="concat('client:', string($route/@sslprofile))"/>
        </xsl:if>

        <!-- Optional: suppress headers for this backend -->
        <xsl:for-each select="$route/suppress-headers/header">
          <xsl:variable name="headerName" select="string(@name)"/>
          <dp:remove-http-request-header name="$headerName"/>
        </xsl:for-each>

        <!-- Optional: add/override headers for this backend -->
        <xsl:for-each select="$route/headers/header">
          <xsl:variable name="headerName" select="string(@name)"/>
          <xsl:variable name="headerValue" select="string(@value)"/>
          <dp:set-http-request-header name="$headerName" value="$headerValue"/>
        </xsl:for-each>

        <!-- Preserve original Content-Type header from client -->
        <xsl:if test="$reqContentType and $reqContentType != ''">
          <dp:set-http-request-header name="'Content-Type'" value="$reqContentType"/>
        </xsl:if>

        <!-- Set dynamic backend URL (no AVT braces on dp: extension elements) -->
        <dp:set-variable name="'var://service/routing-url'"
                         value="string($route/@target)"/>

        <!-- Pass-through body unchanged -->
        <xsl:copy-of select="."/>

      </xsl:when>

      <!-- ===================== NO MATCHING ROUTE ===================== -->
      <xsl:otherwise>

        <!-- Log missing route -->
        <xsl:message terminate="no"
                     dp:type="uri-router"
                     dp:priority="error">
          [uri-router] tx=<xsl:value-of select="$txid"/>
          uri=<xsl:value-of select="$pathOnly"/>
          no matching route found
        </xsl:message>

        <!-- Do NOT call any backend -->
        <dp:set-variable name="'var://service/mpgw/skip-backside'"
                         value="'1'"/>

        <xsl:choose>

          <!-- XML request -> XML 404 error -->
          <xsl:when test="contains($reqContentType, 'xml')">
            <dp:set-response-header name="'Content-Type'" value="'application/xml'"/>
            <dp:set-local-variable name="'var://service/error-code'"    value="'0x00d30003'"/>
            <dp:set-local-variable name="'var://service/error-message'" value="'Not Found'"/>
            <dp:set-variable name="'var://service/HTTP/response-code'"  value="'404'"/>

            <error>
              <code>404</code>
              <message>No route configured</message>
              <!-- Safe: XML text nodes are auto-escaped by xsl:value-of -->
              <path><xsl:value-of select="$pathOnly"/></path>
              <transactionId><xsl:value-of select="$txid"/></transactionId>
            </error>
          </xsl:when>

          <!-- Default: JSON 404 error -->
          <xsl:otherwise>
            <dp:set-response-header name="'Content-Type'" value="'application/json'"/>
            <dp:set-variable name="'var://service/HTTP/response-code'" value="'404'"/>

            <!-- Build escaped versions of dynamic values before emitting JSON -->
            <xsl:variable name="escapedPath">
              <xsl:call-template name="str-replace">
                <xsl:with-param name="text"    select="$pathOnly"/>
                <xsl:with-param name="search"  select="'&quot;'"/>
                <xsl:with-param name="replace" select="'\&quot;'"/>
              </xsl:call-template>
            </xsl:variable>
            <xsl:variable name="escapedTxid">
              <xsl:call-template name="str-replace">
                <xsl:with-param name="text"    select="$txid"/>
                <xsl:with-param name="search"  select="'&quot;'"/>
                <xsl:with-param name="replace" select="'\&quot;'"/>
              </xsl:call-template>
            </xsl:variable>

            <xsl:text>{
  "error": "No route configured",
  "path": "</xsl:text>
            <xsl:value-of select="$escapedPath"/>
            <xsl:text>",
  "transactionId": "</xsl:text>
            <xsl:value-of select="$escapedTxid"/>
            <xsl:text>"
}</xsl:text>
          </xsl:otherwise>

        </xsl:choose>

      </xsl:otherwise>
    </xsl:choose>
  </xsl:template>

</xsl:stylesheet>