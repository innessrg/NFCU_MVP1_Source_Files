<?xml version="1.0" encoding="utf-8"?>
<xsl:stylesheet xmlns:xsl="http://www.w3.org/1999/XSL/Transform" version="1.0"
  xmlns:dp="http://www.datapower.com/extensions"
  extension-element-prefixes="dp"
  exclude-result-prefixes="dp">
  <xsl:output method="xml"/>
  <xsl:template match="/">
     <!-- make sure these values are blank or they will override MQMD -->
    <dp:set-response-header name="'ReplyToQM'" value="''"/>
  </xsl:template>
</xsl:stylesheet>