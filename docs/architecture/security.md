# Browser session security

## Gateway and Identity

The existing [login operation](../api/openapi.yaml) accepts an optional `X-Browser-Session` header. Clients omitting the header keep the bearer-only API. The browser opts into credentialed requests for the following operations.

| Header value | JSON body | Result |
| --- | --- | --- |
| `start` | Email and password | Validate credentials, replace the previous browser session and set the cookie. |
| `restore` | `{}` | Return the current user and a JWT capped at the original expiry. No cookie returns 204. Invalid or expired sessions return 401. |
| `logout` | `{}` | Revoke the session and expire the cookie. Repeating the operation returns 204. |

The gateway requires JSON and an exact, allowed Origin for browser commands. Only the gateway extracts the session ID from the cookie. It forwards the ID in a private header to Identity and ignores any caller-supplied session ID header. Cookie and session headers are redacted in the respective loggers. Responses use `Cache-Control: no-store`. Credential checks retain the login rate limit. Restore and logout use the global limit.

Identity generates 32 random bytes for a session ID. Its own PostgreSQL database holds the SHA-256 digest, user reference and absolute expiry. The session ID never appears in response JSON. Password, role and password-change flag updates invalidate sessions in the same transaction. Account deletion cascades. Expired rows are ignored on restore and removed on subsequent sign-ins. Redis and Kafka do not participate in recovery.

The React app waits for restoration before routing a protected page. A temporary backend failure offers a retry. Logout removes in-memory state and clears the user query cache. Other tabs receive a sign-out signal without credentials. The app reports failed logout requests so users can retry. An already copied bearer JWT remains valid until expiry. A refresh never extends that deadline.

## Hosting

- In development use `http://localhost:5173` with the local gateway on port 4000. Serve deployed sites over HTTPS.
- The gateway issues `__Host-etb` with `Secure`, `HttpOnly`, `SameSite=Strict`, `Path=/` and no Domain attribute. Use one site for the client and gateway, for example `https://app.example.com` and `https://api.example.com`. Configure the client build with the gateway origin in `VITE_API_URL` and list the exact app origin in the gateway's `CORS_ORIGINS`.
- With a Vercel frontend, a direct call to an unrelated `trycloudflare.com` hostname cannot reliably restore this cookie. Use same-site HTTPS domains or route `/api/*` through a same-origin reverse proxy to the trusted gateway before the SPA fallback. For the proxy arrangement, set `VITE_API_URL` to the app origin, preserve Origin and Set-Cookie, and disable caching of auth responses.
- Keep Identity and the remaining services private. Protect internal transport and ensure proxy logs omit authorization, cookie and session headers. Use service-specific credentials and migrate as the owning database role.

References include the [OWASP session management guidance](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html), [OWASP CSRF guidance](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html) and [MDN cookie attributes](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Set-Cookie).
