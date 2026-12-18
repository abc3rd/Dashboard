package com.omegaui.governorkit

import com.omegaui.governorkit.core.CanonicalJson
import com.omegaui.governorkit.core.CountBasis
import com.omegaui.governorkit.core.GovernorGate
import com.omegaui.governorkit.core.TimingBasis
import com.omegaui.governorkit.core.TokenLedgerEntry
import com.omegaui.governorkit.core.TokenLedgerStore
import com.omegaui.governorkit.core.UcpError
import com.omegaui.governorkit.core.UcpGovernorController
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.File

class GovernorKitCoreTest {

    @get:Rule
    val tempFolder = TemporaryFolder()

    @Test
    fun canonicalJsonMatchesPythonEchoPacketDigestsByteForByte() {
        val packet = CanonicalJson.loadsObject(UcpGovernorController.BUNDLED_ECHO_PACKET_JSON)
        @Suppress("UNCHECKED_CAST")
        val definition = packet["definition"] as Map<String, Any?>
        val body = packet.filterKeys { it != "digest" }

        assertEquals(
            "c379040bedbb60f7e88585c0d051a0fbf9398d53fb39990b91553c01f2dbdf08",
            CanonicalJson.digest(definition)
        )
        assertEquals(
            "dfb06a23fd31f0e40541f9d4c010cb2da93331bad3652269641e8bc94ab39667",
            CanonicalJson.digest(body)
        )
    }

    @Test
    fun gateUnchangedInputProducesNoopZeroTokensZeroModelCallsAndLogsJsonl() {
        val stateDir = tempFolder.newFolder("gate-noop")
        val gate = GovernorGate(stateDir)
        val payload = "PROMPT-113 unchanged state payload\nstatus=READY\ntarget_api=36"

        val first = gate.gate("BRIDGE.PROMPT", payload, nowEpochSeconds = 1797560000L)
        assertTrue(first is GovernorGate.GateDecision.Wake)

        val second = gate.gate("BRIDGE.PROMPT", payload, nowEpochSeconds = 1797560900L)
        assertTrue("Second identical run must be NOOP", second is GovernorGate.GateDecision.Noop)
        val noop = second as GovernorGate.GateDecision.Noop
        assertEquals("NOOP", noop.result)
        assertEquals(0, noop.llmTokens)
        assertEquals(0, noop.modelCalls)
        assertEquals(1, gate.noopCount())

        val logLine = gate.noopLogFile.readLines(Charsets.UTF_8).single()
        println("GATE_NOOP_PROOF_LOG=$logLine")
        assertTrue(logLine.contains("\"result\":\"NOOP\""))
        assertTrue(logLine.contains("\"llm_tokens\":0"))
        assertTrue(logLine.contains("\"model_calls\":0"))
    }

    @Test
    fun gateChangedInputProducesCompactDiffPacketSmallerThanFullContext() {
        val stateDir = tempFolder.newFolder("gate-diff")
        val gate = GovernorGate(stateDir)
        val baseLines = (1..40).joinToString("\n") { i ->
            "section_$i: unchanged deterministic context record number $i for omega hub bridge state"
        }
        val modified = baseLines + "\nsection_41: changed line status=VERIFIED_API_36"

        val baselineWake = gate.gate("LANES.15M", baseLines, nowEpochSeconds = 1797561000L)
        assertTrue(baselineWake is GovernorGate.GateDecision.Wake)

        val changed = gate.gate("LANES.15M", modified, nowEpochSeconds = 1797561900L)
        assertTrue(changed is GovernorGate.GateDecision.Wake)
        val wake = changed as GovernorGate.GateDecision.Wake

        println(
            "GATE_CHANGED_PROOF: fullBytes=${wake.fullPayloadBytes} packetBytes=${wake.packetBytes} " +
                "estFullTokens=${wake.estimatedFullTokens} estPacketTokens=${wake.estimatedPacketTokens} " +
                "estSaved=${wake.estimatedTokensSaved} reductionPct=${String.format("%.2f", wake.estimatedReductionPercent)}% " +
                "qrPayload=${wake.qrPayload}"
        )

        assertTrue("UCP1 packet must start with UCP1:", wake.qrPayload.startsWith("UCP1:"))
        assertTrue("Packet bytes must be much smaller than full payload", wake.packetBytes < wake.fullPayloadBytes / 4)
        assertTrue("Estimated packet tokens must be much smaller than full context", wake.estimatedPacketTokens < wake.estimatedFullTokens / 4)
        assertTrue("Diff slice must include the changed line", wake.diffSlice.contains("VERIFIED_API_36"))
        assertFalse("Diff slice must not repeat unchanged section_1", wake.diffSlice.contains("section_1:"))
    }

    @Test
    fun offlineGovernorHandshakeExecutesWithZeroModelCallsAndDeduplicatesRepeats() {
        val controller = UcpGovernorController.defaultWithBundledDictionary()
        val summary = controller.runOfflineDemoHandshake()

        println(
            "HANDSHAKE_DEMO_PROOF: output='${summary.outputText}' ackVerified=${summary.ackVerified} " +
                "repeatRedelivery=${summary.repeatRedelivery} modelCalls=${summary.totalModelCalls} tokens=${summary.totalTokens}"
        )

        assertEquals("Hello ✓ café", summary.outputText)
        assertTrue(summary.ackVerified)
        assertTrue(summary.repeatRedelivery)
        assertEquals(0, summary.totalModelCalls)
        assertEquals(0, summary.totalTokens)
        assertEquals(9, summary.frames.size)
    }

    @Test(expected = UcpError::class)
    fun controllerRejectsTamperedPacketDigest() {
        val controller = UcpGovernorController.defaultWithBundledDictionary()
        val ready = controller.respond(mapOf("protocol" to "ucp-governor/1", "type" to "hello"))
        val nonce = ready["nonce"] as String
        controller.respond(mapOf("protocol" to "ucp-governor/1", "type" to "accept", "nonce" to nonce))

        val tampered = CanonicalJson.loadsObject(UcpGovernorController.BUNDLED_ECHO_PACKET_JSON).toMutableMap()
        tampered["params"] = mapOf("text" to "tampered")
        val req = mapOf(
            "protocol" to "ucp-repeat/1",
            "type" to "execution_request",
            "request_id" to "11111111-1111-4111-8111-111111111111",
            "packet" to tampered,
            "mode" to "run",
            "confirmed" to true
        )
        controller.respond(mapOf("protocol" to "ucp-governor/1", "type" to "execute", "nonce" to nonce, "request" to req))
    }

    @Test
    fun tokenCostMatchesPythonExactMathAndReturnsUnknownWhenRatesMissing() {
        val unknown = UcpGovernorController.tokenCost(null, null)
        assertEquals("unknown", unknown["status"])
        assertNull(unknown["cost"])

        val calc = UcpGovernorController.tokenCost(
            usage = mapOf("input_tokens" to 1000L, "cached_input_tokens" to 800L, "billable_output_tokens" to 100L),
            rates = mapOf(
                "input_per_million" to "2",
                "cached_input_per_million" to "0.5",
                "output_per_million" to "8",
                "currency" to "USD"
            )
        )
        assertEquals("calculated_from_supplied_counts", calc["status"])
        assertEquals("USD", calc["currency"])
        assertEquals("0.0016", calc["cost"])
        assertEquals(200L, calc["uncached_input_tokens"])
    }

    @Test
    fun tokenLedgerSeparatesCountedEstimatedAndUncountableEntitiesAndGeneratesCompleteReport() {
        val ledgerFile = File(tempFolder.root, "ledger.jsonl")
        val store = TokenLedgerStore(ledgerFile)

        store.record(
            TokenLedgerEntry(
                timestampEst = "2026-12-17 23:55:00 EST",
                entityName = "GovernorGate (on-device)",
                whereLabel = "Android SHA-256 gate",
                commandInitiated = "GovernorGate.gate(BRIDGE.PROMPT) -> NOOP",
                basis = CountBasis.COUNTED,
                timing = TimingBasis.ACTIVE,
                uncachedInputTokens = 0L,
                cacheReadTokens = 0L,
                outputTokens = 0L,
                modelCalls = 0
            )
        )
        store.record(
            TokenLedgerEntry(
                timestampEst = "2026-12-17 23:56:00 EST",
                entityName = "UCP1 Packet Estimator",
                whereLabel = "Android diff builder",
                commandInitiated = "GovernorGate.gate(LANES.15M) -> WAKE",
                basis = CountBasis.ESTIMATED,
                timing = TimingBasis.ACTIVE,
                uncachedInputTokens = 45L,
                cacheReadTokens = 0L,
                outputTokens = 0L,
                modelCalls = 0
            )
        )
        store.record(
            TokenLedgerEntry(
                timestampEst = "2026-12-17 23:57:00 EST",
                entityName = "External Web Chat UI",
                whereLabel = "Browser session",
                commandInitiated = "manual-paste",
                basis = CountBasis.UNCOUNTABLE,
                timing = TimingBasis.ELAPSED,
                uncachedInputTokens = null,
                cacheReadTokens = null,
                outputTokens = null,
                modelCalls = null,
                uncountableReason = "Web interface does not expose API token counts"
            )
        )

        val summary = store.summarize()
        assertEquals(1, summary.countedOnly.entries)
        assertEquals(0L, summary.countedOnly.grandTotal)
        assertEquals(1, summary.estimatedOnly.entries)
        assertEquals(45L, summary.estimatedOnly.grandTotal)
        assertEquals(1, summary.uncountableEntities.size)
        assertEquals("External Web Chat UI", summary.uncountableEntities.single().entityName)

        val synergy = store.computeSynergy(noopCount = 1, wakeCount = 1, localHandshakeCount = 1, lastWake = null)
        val report = store.generateMarkdownReport(
            synergy = synergy,
            projectedEstimateNote = "0 tokens on NOOP; UNKNOWN USD without rate card",
            shrinkExplanation = "Unchanged input gated to NOOP (0 tokens); changed input emitted diff-only UCP1 packet.",
            noopLogExcerpt = emptyList()
        )
        assertTrue(report.contains("Governor Kit Commands Initiated"))
        assertTrue(report.contains("Projected vs Actual Token Use"))
        assertTrue(report.contains("External Web Chat UI"))
        assertTrue(report.contains("Why Tokens Did or Did Not Shrink"))
    }

    @Test
    fun resourceStringsContainZeroForbiddenPhrasesAndSupportSpanish() {
        val enFile = File("src/main/res/values/strings.xml")
        val esFile = File("src/main/res/values-es/strings.xml")
        assertTrue("English strings.xml must exist", enFile.exists())
        assertTrue("Spanish values-es/strings.xml must exist", esFile.exists())

        val en = enFile.readText(Charsets.UTF_8).lowercase()
        val es = esFile.readText(Charsets.UTF_8).lowercase()
        for (forbidden in listOf("forever free", "always here", "gratis para siempre", "siempre aquí")) {
            assertFalse("Forbidden phrase found in en: $forbidden", en.contains(forbidden))
            assertFalse("Forbidden phrase found in es: $forbidden", es.contains(forbidden))
        }
        assertTrue(en.contains("given freely today"))
        assertTrue(es.contains("entregado libremente hoy"))
    }
}
