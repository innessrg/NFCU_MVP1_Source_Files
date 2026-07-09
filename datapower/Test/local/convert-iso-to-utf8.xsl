<?xml version="1.0" encoding="UTF-8"?>
<xsl:stylesheet version="1.0" 
    xmlns:xsl="http://www.w3.org/1999/XSL/Transform"
    xmlns:dp="http://www.datapower.com/extensions" 
    extension-element-prefixes="dp">
    
    <xsl:output method="xml" encoding="UTF-8" omit-xml-declaration="no"/>
    
    <xsl:template match="/">
        <!-- Read input as ISO-8859-1 and convert to UTF-8 -->
        <xsl:variable name="inputContent" select="dp:decode(dp:variable('var://service/mpgw/request'), 'iso-8859-1')"/>
        <xsl:copy-of select="$inputContent"/>
    </xsl:template>
    
</xsl:stylesheet>