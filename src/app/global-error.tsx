"use client";

/**
 * Last-resort boundary (root layout failed). Global CSS may not be loaded
 * here, so styles are inline.
 */
export default function GlobalError({
  error,
  retry,
  reset,
}: {
  error: Error & { digest?: string };
  retry?: () => void;
  reset?: () => void;
}) {
  const again = retry ?? reset ?? (() => window.location.reload());
  return (
    <html lang="en">
      <body style={{ margin: 0, fontFamily: "system-ui, sans-serif", background: "#eff3f2", color: "#172c2b" }}>
        <main style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", padding: 24 }}>
          <div role="alert" style={{ maxWidth: 440, background: "#fff", border: "1px solid #e2e9e6", borderRadius: 12, padding: 32 }}>
            <h1 style={{ margin: 0, fontSize: 18 }}>Labelmaker could not start</h1>
            <p style={{ color: "#526a67", fontSize: 14 }}>
              Your saved data is not affected. Reload to try again.
            </p>
            <button
              type="button"
              onClick={() => again()}
              style={{ height: 36, padding: "0 14px", border: 0, borderRadius: 8, background: "#18776f", color: "#fff", fontWeight: 600, cursor: "pointer" }}
            >
              Reload
            </button>
            <pre style={{ marginTop: 16, fontSize: 11, color: "#607772", whiteSpace: "pre-wrap" }}>{error.message}</pre>
          </div>
        </main>
      </body>
    </html>
  );
}
