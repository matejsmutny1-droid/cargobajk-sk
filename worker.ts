import {handleShop,maintainShop,type ShopEnv} from './lib/shop/server';
import handler from "vinext/server/fetch-handler";
import {webAnalyticsEnabled} from './lib/web-analytics';

export default {
  async scheduled(_event: ScheduledController, env: ShopEnv, ctx: ExecutionContext) { ctx.waitUntil(maintainShop(env)); },
  async fetch(request: Request, env: unknown, ctx: unknown) {
    const url = new URL(request.url);
    if (url.hostname === 'www.cargobajk.sk' || (url.hostname === 'cargobajk.sk' && url.protocol === 'http:')) {
      url.hostname = 'cargobajk.sk'; url.protocol = 'https:';
      return Response.redirect(url.toString(), 308);
    }
    if (url.pathname.startsWith('/api/shop/')) return handleShop(request,env as ShopEnv);
    // Historical malformed URLs reported by Search Console.
    // Match only these known URLs; genuine missing pages must retain their HTTP 404.
    const legacyPath = ({'/bicykle:1nfp05z': '/bicykle', '/:vtx8to': '/'} as Record<string, string>)[url.pathname];
    if (legacyPath) {
      url.pathname = legacyPath;
      return Response.redirect(url.toString(), 308);
    }
    if (url.pathname === '/testovacie-jazdy' || url.pathname === '/en/testovacie-jazdy') {
      url.pathname = url.pathname.replace('/testovacie-jazdy', '/vyber-bicykla');
      return Response.redirect(url.toString(), 308);
    }
    const requestHeaders = new Headers(request.headers);
    requestHeaders.set('x-site-web-analytics', webAnalyticsEnabled(url) ? 'enabled' : 'disabled');
    requestHeaders.set('x-site-language', /^\/en(?:\/|$)/.test(new URL(request.url).pathname) ? 'en' : 'sk');
    const response = await handler.fetch(new Request(request, {headers: requestHeaders}), env, ctx);
    if (!(response.headers.get('content-type') ?? '').includes('text/html')) return response;
    const headers = new Headers(response.headers);
    if (/^\/(?:en\/)?(?:sprava-ponuky|potvrdenie-ponuky|nezavazna-ponuka|sukromie|kosik|objednavka)(?:\/|$)/.test(url.pathname) || url.hostname !== 'cargobajk.sk') {
      headers.set('X-Robots-Tag', 'noindex, nofollow');
    }
    // Revalidate documents so an older page cannot retain a broken router build.
    headers.set('Cache-Control', 'no-store');
    return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
  },
};
