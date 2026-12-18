# UCP Governor Kit Android (`com.omegaui.governorkit`)

**Publisher:** Omega UI, LLC · **Release:** Given freely today (`https://governor.omegaui.com`) · **Target API:** 36 (`compileSdk 36.1`, `targetSdk 36`, `minSdk 26`).

Native Kotlin + Jetpack Compose Android implementation of the canonical [`ucp-governor-kit`](../ucp-governor-kit) Python gate-before-wake and deterministic handshake engine.

## What It Implements
- **Gate-Before-Wake (`GovernorGate.kt`)**: Exact port of `governor_gate.py` + `toolshed.py`. Hashes input state with SHA-256; unchanged state returns `NOOP` (`0` LLM tokens, `0` model calls) logged to `governor-noop-log.jsonl`; changed state emits a compact `UCP1:` diff packet only.
- **Offline Protocol Controller (`UcpProtocol.kt`)**: Exact port of `governor.py`, `ucp/core.py`, and `ucp/receiver.py` — `ucp-governor/1` handshake (`hello -> ready -> accept -> active -> execute -> result -> ack -> deactivate -> cost`), byte-for-byte SHA-256 compatibility with `echo-packet.json`, request deduplication (`redelivery: true`), and exact `BigDecimal` `tokenCost()` math (`UNKNOWN` when counts/rates absent).
- **Per-Entity Token Ledger (`TokenLedger.kt`)**: Separates `COUNTED`, `ESTIMATED`, and `UNCOUNTABLE` entries with explicit `ACTIVE` vs `ELAPSED` timing. Uncountable entities are named explicitly and never folded into exact totals.
- **TyRQ Synergy Gauge (`TyRqSynergyGauge.kt`)**: Custom Compose `Canvas` gauge with magenta `#EA00EA` brand marker visualizing verified zero-token local work.
- **Deep Links & Bilingual Localization**: `ucpgovernor://` and `https://governor.omegaui.com/{gate,ledger,report,play}` routes; English (`values/strings.xml`) and Spanish (`values-es/strings.xml`).
- **Offline & Zero Secrets**: Zero network permissions, zero bundled API keys, zero personal names in UI.

## Build & Verify
```powershell
$env:JAVA_HOME = 'C:\Program Files\Android\Android Studio1\jbr'
.\gradlew.bat testDebugUnitTest assembleDebug bundleRelease
```
