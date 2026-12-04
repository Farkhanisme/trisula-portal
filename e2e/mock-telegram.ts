const PORT = 3101;

const PNG_BYTES = Uint8Array.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]);

function json(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    headers: { "content-type": "application/json" },
  });
}

Bun.serve({
  port: PORT,
  fetch(request) {
    const url = new URL(request.url);

    if (url.pathname === "/health") {
      return new Response("ok");
    }

    if (/^\/bot[^/]+\/sendDocument$/.test(url.pathname)) {
      return json({
        ok: true,
        result: {
          message_id: 77,
          document: { file_id: "mock-file", file_unique_id: "mock-unique" },
        },
      });
    }

    if (/^\/bot[^/]+\/getFile$/.test(url.pathname)) {
      return json({
        ok: true,
        result: { file_path: "documents/mock.png" },
      });
    }

    if (/^\/file\/bot[^/]+\/documents\/mock\.png$/.test(url.pathname)) {
      return new Response(PNG_BYTES, {
        headers: { "content-type": "image/png" },
      });
    }

    return new Response("not found", { status: 404 });
  },
});

console.log(`Mock Telegram listening on http://127.0.0.1:${PORT}`);
