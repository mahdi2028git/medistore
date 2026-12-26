package ir.meditoos.customer;

import java.net.URI;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;

final class CustomerRoutes {
    private static final Set<String> PAGES=new HashSet<>(Arrays.asList("/", "/cart", "/orders", "/account", "/login", "/contact", "/contact-us", "/about", "/services", "/customer-profile", "/email-access", "/production-order", "/production-catalog"));
    enum Action { INTERNAL, GOOGLE_BROWSER, DIAL, BLOCK }
    static Action action(String value) {
        try {
            URI u=URI.create(value);
            if ("tel".equals(u.getScheme()) && "+982191015246".equals(u.getSchemeSpecificPart())) return Action.DIAL;
            if (!"https".equals(u.getScheme()) || !"meditoos.ir".equalsIgnoreCase(u.getHost()) || (u.getPort()!=-1 && u.getPort()!=443) || u.getUserInfo()!=null) return Action.BLOCK;
            String p=u.getRawPath();
            if(p==null) return Action.BLOCK;
            if((p.equals("/login")||p.equals("/login/"))&&u.getQuery()!=null&&Arrays.asList(u.getQuery().split("&")).contains("next=workshop-daily-report"))return Action.BLOCK;
            if(p.equals("/api/customer-google/start")) return Action.GOOGLE_BROWSER;
            if(p.length()>1 && p.endsWith("/"))p=p.substring(0,p.length()-1);
            return PAGES.contains(p) || p.matches("/products/[0-9]+") ? Action.INTERNAL : Action.BLOCK;
        } catch (IllegalArgumentException ex) { return Action.BLOCK; }
    }
}
