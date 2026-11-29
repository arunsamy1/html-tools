# ML-DSA (Post-Quantum) Certificate Suite — Working Notes

**Last updated:** 2026-11-29
**Artifact:** `mldsa-certificate-suite.html` (new; 122 KB; zero dependencies)
**Status:** built and machine-verified; awaiting hands-on test in Chrome

> Point me at this file in a later session to resume without re-deriving anything.
> Everything below marked ✅ was verified by running it on this machine, not recalled.

---

## 1. Scope decision (do not undo)

ML-DSA support lives in **a separate, new file**. The five original generators stay
on RSA/ECDSA and were **not** modified:

| File | Algorithms | Touched? |
|---|---|---|
| `certificate-suite.html` | RSA / ECDSA | **no** |
| `root-ca-generator.html` | RSA / ECDSA | **no** |
| `intermediate-ca-generator.html` | RSA / ECDSA | **no** |
| `leaf-certificate-generator.html` | RSA / ECDSA | **no** |
| `client-certificate-generator.html` | RSA / ECDSA | **no** |
| `mldsa-certificate-suite.html` | **ML-DSA only** | new |

This was an explicit instruction. Do not merge the two suites or add ML-DSA to the
originals. `git diff` on the five originals is empty.

The new file mirrors the original suite's four-tab layout (Root CA → Intermediate CA →
Leaf → Client), its hand-rolled DER/ASN.1, its ZIP bundling, and shares the
`certgen.prefs.v1` localStorage key so theme/text-size carry across both tools.

---

## 2. The short answer on feasibility

**Yes — ML-DSA works for a webserver + your own CA, but only for private PKI.**
This changed recently; it was not possible until late 2026.

| Layer | Status |
|---|---|
| Key generation in browser | ✅ Chrome 155 stable (~Oct 2026), origin trial 151–154. Also in Node 26. |
| X.509 encoding | ✅ **RFC 9881**, Standards Track, Oct 2025 |
| Web server | ✅ OpenSSL 3.5+, **TLS 1.3 only** |
| Publicly-trusted TLS | ❌ No public CA issues them; CA/B Forum ballot still unmerged (PR#622/#624), CT-log size strain is the blocker |
| **Private PKI + Chrome** | ✅ **Works** — Chrome ships ML-DSA trust anchors for private PKI over TLS 1.3 (~Chrome 150) |
| Firefox / Safari | ❌ Neither Web Crypto ML-DSA nor private-PKI ML-DSA trust |
| S/MIME | ✅ CA/B ballot SMC013 adopted Aug 2025 |

Since this suite builds private CA hierarchies for internal and mTLS use, it lands in
the row that works.

---

## 3. Verification actually performed ✅

Local toolchain (both already installed): **OpenSSL 3.5.5** (27 Jan 2026) and
**Node v26.8.1**. Node 26 exposes the same Web Crypto ML-DSA API as Chrome, which makes
the whole thing testable headlessly.

Method: the crypto/DER region was extracted **out of the shipped HTML** and executed
directly, so the tests ran the real code, not a copy.

| Check | Result |
|---|---|
| Inlined `<script>` parses; HTML tags balance | ✅ |
| Root / intermediate / leaf / client build | ✅ in-browser self-verify true on each |
| `openssl verify` on all four certs | ✅ **all OK** |
| Encrypted CA key → decrypt → re-import → sign (tab 2 path) | ✅ 32-byte seed round-trips byte-exact |
| Mixed parameter sets (ML-DSA-65 CA → 44 leaf, 87 client) | ✅ |
| `openssl pkey` reads our PBES2-encrypted key | ✅ |
| TLS 1.3 handshake, hostname-verified | ✅ `Verify return code: 0 (ok)`, `Peer signature type: mldsa44` |
| mTLS, server validating our ML-DSA client cert | ✅ accepted at `depth=0` |

Observed DER sizes: root ML-DSA-65 5,610 B · intermediate 5,621 B · leaf ML-DSA-44
5,081 B · client ML-DSA-87 6,340 B.

---

## 4. Encoding rules that matter (RFC 9881)

These are the traps. Getting any of them wrong produces certificates that look fine
but fail to verify.

**OIDs** — under the NIST sigAlgs arc `2.16.840.1.101.3.4.3`, confirmed against
OpenSSL's own table:

| Parameter set | OID | NIST level |
|---|---|---|
| ML-DSA-44 | `2.16.840.1.101.3.4.3.17` | 2 |
| ML-DSA-65 | `2.16.840.1.101.3.4.3.18` | 3 |
| ML-DSA-87 | `2.16.840.1.101.3.4.3.19` | 5 |

**AlgorithmIdentifier** — a SEQUENCE of *one* component; `parameters` **MUST be absent**.
No `NULL` (unlike RSA), no curve (unlike ECDSA). Verified output:

```
ML-DSA-44 -> 30 0b 06 09 60 86 48 01 65 03 04 03 11
ML-DSA-65 -> 30 0b 06 09 60 86 48 01 65 03 04 03 12
ML-DSA-87 -> 30 0b 06 09 60 86 48 01 65 03 04 03 13
```

**Signature** — the raw ML-DSA signature over the DER `TBSCertificate`, in a BIT STRING
with the usual `0x00` unused-bits prefix. **No ECDSA-style r/s SEQUENCE re-wrapping.**
Context string stays at its default (empty).

**No hash parameter.** ML-DSA takes none, and §8.3 says HashML-DSA (the
`id-hash-ml-dsa-*-with-sha512` variants) **MUST NOT** appear in X.509 certificates.
SHA-256 is still used for display fingerprints and SHA-1 for the SubjectKeyIdentifier
— the latter is an *identifier* only, no security property rests on it. RFC 9881
specifies no ML-DSA-specific SKI derivation, so RFC 5280 §4.2.1.2 method 1 stands.

**keyUsage (§5)** — MUST have at least one of `digitalSignature`, `nonRepudiation`,
`keyCertSign`, `cRLSign`; and MUST NOT have `keyEncipherment`, `dataEncipherment`,
`keyAgreement`, `encipherOnly`, `decipherOnly`. ML-DSA is signature-only.

> ⚠️ The RSA habit of pairing `digitalSignature` with `keyEncipherment` on a TLS leaf
> is **invalid** for ML-DSA. The original suite does exactly that at
> `certificate-suite.html:2206`. In the new file the `KU` map defines only the four
> permitted bits, so a forbidden bit is unreachable by construction.

**Key export formats** — Chrome/Node emit RFC 9881-exact structures, so
`exportKey` output drops straight into a TBSCertificate with no re-encoding:

- `spki` → `SEQUENCE { SEQUENCE { OID }, BIT STRING { 0x00 || raw pubkey } }`
- `pkcs8` → 54 bytes total: `3034 020100 300b…OID 0422 8020 <32-byte seed>`
  (the RECOMMENDED *seed* form; the spec also allows `expandedKey` and `both`)

---

## 5. Where the new file deliberately differs from the RSA/ECDSA suite

1. **No signature-hash dropdown** — ML-DSA takes no hash (see above).
2. **`keyEncipherment` removed from the `KU` map entirely**, not just left unchecked.
3. **`nonRepudiation` added** as a client-cert checkbox (RFC 9881 permits it).
4. **PBKDF2 600,000 iterations** (OWASP's PBKDF2-HMAC-SHA256 figure) vs. 210,000 in the
   original. Still PBES2 / AES-256-CBC, still readable by `openssl pkey`. ✅
5. **Availability gating** — `SubtleCrypto.supports()` (a *static* method on the
   constructor; `crypto.subtle.supports` is `undefined`) with a real-keygen fallback
   probe. Unsupported parameter sets are disabled per-dropdown; a banner names
   Chrome 155 when none are available.
6. **Default prefixes `pq-root-ca` / `pq-intermediate-ca`** so output cannot clobber
   files from the classical suite.
7. **Defaults** — CAs ML-DSA-65, leaf/client ML-DSA-44 (smallest).
8. **Live size readout** per tab, plus a standing private-PKI-only banner. The same
   caveat is appended to every generated `README.txt`, since that is what travels with
   the files once they leave the page.

---

## 6. The size cost — plan around this

| | RSA-2048 | ML-DSA-44 | ML-DSA-65 | ML-DSA-87 |
|---|---|---|---|---|
| Public key | 256 B | 1,312 B | 1,952 B | 2,592 B |
| Signature | 256 B | 2,420 B | 3,309 B | 4,627 B |
| Private key | ~1.2 KB | 32 B seed | 32 B seed | 32 B seed |

A root+intermediate+leaf chain goes from **~2.4 KB to ~16 KB**. That overflows the
initial TCP congestion window and adds a round trip to every handshake. Unavoidable
with ML-DSA, not a defect — and it is precisely why CT log operators are resisting the
CA/B ballot. Note the private key gets *smaller*: a 32-byte seed.

RSA-4096 is **not** a hedge against this. The migration is to a different algorithm
family, not a bigger modulus. NIST IR 8547 (draft) proposes deprecating RSA/ECDSA
after 2030 and disallowing after 2035.

---

## 7. Server-side deployment notes

- Requires **OpenSSL 3.5+**. Check: `openssl list -signature-algorithms | grep -i ml-dsa`
- **TLS 1.3 only.**
- nginx uses the TLS library it was **linked against**, not `/usr/bin/openssl`.
  Ubuntu 24.04's packaged nginx links OpenSSL 3.0.13 → build from source.
  Check: `nginx -V 2>&1 | tr ' ' '\n' | grep -i ssl`
- `ssl_conf_command SignatureAlgorithms ML-DSA-65:ML-DSA-44:ML-DSA-87;`
- Known upstream bug **openssl#31195**: servers can reject a configured leaf whose
  `signatureAlgorithm` is unknown, breaking some ML-DSA chains.
- Many OS keystores still cannot import ML-DSA from PKCS#12.

---

## 8. How to re-verify after any change

Both tools are already installed. The trick is testing the shipped file's own code:

```bash
cd /opt_html/certificate/cert_chain
S=/tmp/mldsa-check && mkdir -p "$S"

# 1. extract the inlined script and syntax-check it
awk '/^<script>$/{f=1;next} /^<\/script>$/{f=0} f' mldsa-certificate-suite.html > "$S/full.js"
{ echo "async function __w(){"; cat "$S/full.js"; echo "}"; } > "$S/w.js"
node --check "$S/w.js"

# 2. carve out the DOM-free crypto region (start of helpers .. just before the `$` helper)
A=$(grep -n 'const TE = new TextEncoder();' "$S/full.js" | head -1 | cut -d: -f1)
B=$(grep -n 'const \$ = id => document.getElementById(id);' "$S/full.js" | head -1 | cut -d: -f1)
{ echo 'let SUPPORTED = ["ML-DSA-44","ML-DSA-65","ML-DSA-87"];'
  sed -n "${A},$((B-1))p" "$S/full.js"; } > "$S/core.mjs"
# ...then append a driver that calls generateKeyPair / makeCertificate and writes PEMs

# 3. judge the output with an independent implementation
openssl verify -CAfile pq-root-ca.crt -untrusted pq-intermediate-ca.crt server.crt
openssl x509 -in server.crt -noout -text | head -20

# 4. prove a real handshake (ML-DSA is TLS 1.3 only)
openssl s_server -cert server.crt -cert_chain pq-intermediate-ca.crt \
  -key server.key -port 8443 -tls1_3 -CAfile pq-root-ca.crt -Verify 2 -www &
openssl s_client -connect 127.0.0.1:8443 -CAfile pq-root-ca.crt \
  -cert client.crt -key client.key -verify_hostname pq.example.com </dev/null
#   expect: Peer signature type: mldsa* / Verify return code: 0 (ok)
```

Run Node with `--no-warnings`; it prints an experimental-feature notice for ML-DSA.

---

## 9. Open items

- [ ] **Hands-on test in Chrome 155+.** All verification so far is Node + OpenSSL.
- [ ] **`extractable: true` on ML-DSA keys in Chrome — unconfirmed.** Chrome's docs show
      `generateKey` examples with `extractable: false`, and this tool needs `true` to
      export PKCS#8. Node allows it; standard Web Crypto rules should permit it. If
      Generate throws on first use in Chrome, this is the cause.
- [ ] **Optional:** mirror the four standalone single-purpose generators as PQ files.
      The crypto core is proven, so this is mostly mechanical. Not started —
      the user asked only for the suite so far.
- [ ] Watch the CA/B Forum combined "Allow ML-DSA" ballot (PR#622/#624) if public
      trust ever becomes relevant.

---

## 10. Sources

- [RFC 9881 — Algorithm Identifiers for ML-DSA](https://www.rfc-editor.org/rfc/rfc9881.pdf) (Standards Track, Oct 2025)
- [LAMPS draft-13 / RFC 9881 datatracker](https://datatracker.ietf.org/doc/draft-ietf-lamps-dilithium-certificates/13/)
- [Chrome: Sign and verify data with WebCrypto](https://developer.chrome.com/docs/modern-web-guidance/guides/security/digital-signatures)
- [Blink intent-to-ship: Algorithm Updates in WebCrypto](http://www.mail-archive.com/blink-dev@chromium.org/msg17351.html)
- [Chrome 155 stable release notes](https://gigazine.net/gsc_news/en/20261007-google-chrome-155/)
- [nginx post-quantum TLS with OpenSSL 3.5](https://www.getpagespeed.com/server-setup/nginx/nginx-post-quantum-cryptography)
- [openssl#31195 — server rejects leaf with unknown sig alg](https://github.com/openssl/openssl/issues/31195)
- [CA/B SCWG minutes, 2026-05-21](https://cabforum.org/2026/05/21/2026-05-21-minutes-of-the-server-certificate-working-group/)
- [ML-DSA certificates and public TLS status](https://quantumzeitgeist.com/ca-browser-ml-dsa-certificates-use/)
- FIPS 204 (ML-DSA), NIST SP 800-57 Pt.1 Rev.5, NIST IR 8547 (draft, PQC transition)
