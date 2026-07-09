<?xml version="1.0" encoding="UTF-8"?>
<!--
The purpose stylesheet is to capture and format DataPower errors such as 1.) XML parsing (JAXP) and 2.) XML Schema validation (JSXB). These are detected using DataPower variables. These are then formatted into a SOAP fault. -->

<xsl:stylesheet version="1.0" 
    xmlns:xsl="http://www.w3.org/1999/XSL/Transform" 
    xmlns:dp="http://www.datapower.com/extensions" 
    exclude-result-prefixes="dp" extension-element-prefixes="dp">
    
    <xsl:output method="xml"/>

    <xsl:template match="/">
<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:xsd="http://www.w3.org/2001/XMLSchema"><soap:Body><SearchResponse xmlns="http://interpol.int/WSEASFProxy/SLTD"><SearchResult><resultCode>NO_CONNECT</resultCode><resultOtherCode>05</resultOtherCode><requestId>5c06e800-e166-46c2-945c-20984bd68064</requestId><data/></SearchResult></SearchResponse></soap:Body></soap:Envelope>
    </xsl:template>
</xsl:stylesheet>