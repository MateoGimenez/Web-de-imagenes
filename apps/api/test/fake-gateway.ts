/** Pasarela falsa: reemplaza a `fetch` y registra cada pedido que hace la API. */
export interface GatewayCall {
  url: string;
  method: string;
  headers: Record<string, string>;
  body: string;
}

type Handler = (call: GatewayCall) => { status?: number; body: unknown };

export function fakeGateway(handler: Handler) {
  const calls: GatewayCall[] = [];
  const fetchFn: typeof fetch = (input, init) => {
    const call: GatewayCall = {
      url: input instanceof Request ? input.url : String(input),
      method: init?.method ?? 'GET',
      headers: Object.fromEntries(new Headers(init?.headers).entries()),
      body: typeof init?.body === 'string' ? init.body : '',
    };
    calls.push(call);
    const { status = 200, body } = handler(call);
    return Promise.resolve(
      new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
  };
  return { fetch: fetchFn, calls };
}
