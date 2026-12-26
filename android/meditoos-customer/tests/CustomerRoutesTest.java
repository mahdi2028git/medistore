package ir.meditoos.customer;
public class CustomerRoutesTest {
  private static void expect(String url, CustomerRoutes.Action expected) {
    if(CustomerRoutes.action(url)!=expected)throw new AssertionError(url);
  }
  public static void main(String[] args) {
    for(String p:new String[]{"/","/?q=2078834#catalog","/products/2078834","/cart","/orders","/account","/login?next=cart","/customer-profile#password-settings","/email-access?mode=reset","/contact","/contact-us","/about","/services","/production-order","/production-catalog?model=cloth-women-patient"})
      expect("https://meditoos.ir"+p,CustomerRoutes.Action.INTERNAL);
    for(String u:new String[]{"https://meditoos.ir/login?next=workshop-daily-report&mode=report","https://meditoos.ir/login?next=workshop%2Ddaily%2Dreport","https://meditoos.ir/dashboard","https://meditoos.ir/production","https://meditoos.ir/surveys","https://meditoos.ir/workshop-daily-report","https://meditoos.ir/api/me","https://meditoos.ir/customer-profile/../dashboard","https://meditoos.ir/%64ashboard","https://meditoos.ir@evil.example/","http://meditoos.ir/","https://meditoos.ir:444/","file:///data/local/tmp/a","javascript:alert(1)","https://accounts.google.com/","tel:1234"})
      expect(u,CustomerRoutes.Action.BLOCK);
    expect("https://meditoos.ir/api/customer-google/start?next=account",CustomerRoutes.Action.GOOGLE_BROWSER);
    expect("tel:+982191015246",CustomerRoutes.Action.DIAL);
  }
}
