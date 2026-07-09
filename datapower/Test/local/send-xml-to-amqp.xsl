<?xml version="1.0" encoding="UTF-8"?>
<xsl:stylesheet version="1.0"
    xmlns:xsl="http://www.w3.org/1999/XSL/Transform"
    xmlns:dp="http://www.datapower.com/extensions"
    extension-element-prefixes="dp"
    exclude-result-prefixes="dp">

    <xsl:output method="text" encoding="UTF-8"/>

    <xsl:template match="/">
        
        <!-- Send to AMQP using dp:url-open (fire and forget) -->
        <dp:url-open target="amqp-broker://ActiveMQ?to=DP.E3.DOW.OUTBOUND"
                     response="ignore">
        </dp:url-open>

        <!-- Return simple acknowledgment -->
        <xsl:text>Message sent to AMQP queue</xsl:text>

    </xsl:template>

</xsl:stylesheet>

<!-- Made with Bob -->
