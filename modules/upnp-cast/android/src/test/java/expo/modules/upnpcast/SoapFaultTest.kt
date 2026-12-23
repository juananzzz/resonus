package expo.modules.upnpcast

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class SoapFaultTest {
  private fun fault(code: String) =
    "<?xml version=\"1.0\"?><s:Envelope xmlns:s=\"http://schemas.xmlsoap.org/soap/envelope/\">" +
      "<s:Body><s:Fault><faultcode>s:Client</faultcode><faultstring>UPnPError</faultstring>" +
      "<detail><u:UPnPError xmlns:u=\"urn:schemas-upnp-org:control-1-0\">" +
      "<u:errorCode>$code</u:errorCode><u:errorDescription>desc</u:errorDescription>" +
      "</u:UPnPError></detail></s:Fault></s:Body></s:Envelope>"

  @Test fun seekModeNotSupportedIsRecognised() {
    val result = Soap.Result(null, fault("710"))
    assertFalse(result.ok)
    assertTrue(result.seekModeUnsupported)
    assertFalse(result.unsupportedAction)
  }

  @Test fun otherFaultsAreNotSeekFaults() {
    assertFalse(Soap.Result(null, fault("701")).seekModeUnsupported)
    assertTrue(Soap.Result(null, fault("401")).unsupportedAction)
    assertFalse(Soap.Result(null, null).seekModeUnsupported)
    assertFalse(Soap.Result("<ok/>", null).seekModeUnsupported)
  }
}
