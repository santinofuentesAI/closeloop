import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  assertPublicDns,
  parsePublicHttpUrl,
  safeFetchPublicUrl,
} from "../../src/utils/url-safety.js";

describe("URL Safety & Redirect SSRF Guard (Antithesis hardening)", () => {
  it("allows legitimate domains starting with fc/fd (fda.gov, fdic.gov) while blocking IPv6 ULA, loopback, CGNAT, and ::ffff: mapped private IPs", () => {
    assert.equal(parsePublicHttpUrl("https://fda.gov/drugs").hostname, "fda.gov");
    assert.equal(parsePublicHttpUrl("https://fdic.gov/resources").hostname, "fdic.gov");
    assert.equal(parsePublicHttpUrl("https://fcl.co.cr/").hostname, "fcl.co.cr");

    const privateTargets = [
      "http://127.0.0.1:8080/admin",
      "http://169.254.169.254/latest/meta-data/",
      "http://100.64.0.1/internal",
      "http://[::1]/",
      "http://[::]/",
      "http://[fc00::1]/",
      "http://[fd12:3456::1]/",
      "http://[fe80::1]/",
      "http://[::ffff:127.0.0.1]/",
      "http://[::ffff:7f00:1]/",
      "http://myservice.internal/",
    ];
    for (const target of privateTargets) {
      assert.throws(
        () => parsePublicHttpUrl(target),
        /SSRF|bloqueada/i,
        `Expected ${target} to be blocked`
      );
    }
  });

  it("blocks HTTP redirects pointing to localhost or cloud metadata endpoints", async () => {
    const mockRedirectToMetadata: typeof fetch = async () =>
      new Response(null, {
        status: 302,
        headers: { Location: "http://169.254.169.254/latest/meta-data/" },
      });

    await assert.rejects(
      () =>
        safeFetchPublicUrl(
          "https://public-site.example/start",
          {},
          mockRedirectToMetadata
        ),
      /SSRF|bloqueada/i
    );

    let hops = 0;
    const mockSafeRedirect: typeof fetch = async (input) => {
      hops += 1;
      const url = String(input);
      if (url.includes("/old")) {
        return new Response(null, {
          status: 301,
          headers: { Location: "https://public-site.example/new" },
        });
      }
      return new Response("ok", { status: 200 });
    };

    const finalRes = await safeFetchPublicUrl(
      "https://public-site.example/old",
      {},
      mockSafeRedirect
    );
    assert.equal(finalRes.status, 200);
    assert.equal(hops, 2);
  });

  it("blocks numeric hosts and DNS answers that point at loopback", async () => {
    assert.throws(() => parsePublicHttpUrl("http://2130706433/latest"), /SSRF|bloqueada/i);
    await assert.rejects(
      () =>
        assertPublicDns(new URL("https://cliente.example/"), async () => [{ address: "127.0.0.1" }]),
      /SSRF|privada/i
    );
    await assert.rejects(
      () =>
        safeFetchPublicUrl(
          "https://cliente.example/inicio",
          {},
          async () => new Response("no", { status: 200 }),
          3,
          async () => [{ address: "10.1.2.3" }]
        ),
      /SSRF|privada/i
    );
  });
});
