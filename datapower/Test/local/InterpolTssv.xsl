<xsl:stylesheet xmlns:xsl="http://www.w3.org/1999/XSL/Transform" version="1.0">
<xsl:output omit-xml-declaration="yes" indent="yes"/>
<xsl:strip-space elements="*"/>
<xsl:template match="/InterRequest">
<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/" xmlns:std="http://interpol.int/WSEASFProxy/SLTD">
<soap:Header>
<std:UsernameToken>
<std:Username>DHS.CONTROL.US</std:Username>
<std:Password>pmuckhdvfr321</std:Password>
</std:UsernameToken>
<std:UserInformation>
<std:UserName>IESTA</std:UserName>
</std:UserInformation>
</soap:Header>
<soap:Body>
<std:Search>
<std:DIN>
<xsl:value-of select="DIN"/>
</std:DIN>
<std:CountryOfRegistration>
<xsl:value-of select="CountryOfRegistration"/>
</std:CountryOfRegistration>
<std:TypeOfDocument>
<xsl:value-of select="TypeOfDocument"/>
</std:TypeOfDocument>
<std:NbRecord>
<xsl:value-of select="NbRecord"/>
</std:NbRecord>
</std:Search>
</soap:Body>
</soap:Envelope>
</xsl:template>
</xsl:stylesheet>