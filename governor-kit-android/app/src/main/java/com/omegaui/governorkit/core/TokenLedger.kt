package com.omegaui.governorkit.core

import java.io.File
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.UUID

enum class CountBasis {
    COUNTED,
    ESTIMATED,
    UNCOUNTABLE
}

enum class TimingBasis {
    ACTIVE,
    ELAPSED
}

data class TokenLedgerEntry(
    val id: String = UUID.randomUUID().toString(),
    val timestampEst: String,
    val entityName: String,
    val whereLabel: String,
    val commandInitiated: String,
    val basis: CountBasis,
    val timing: TimingBasis,
    val uncachedInputTokens: Long?,
    val cacheReadTokens: Long?,
    val outputTokens: Long?,
    val modelCalls: Int?,
    val uncountableReason: String? = null,
    val notes: String = ""
) {
    val totalInputTokens: Long?
        get() = if (uncachedInputTokens != null && cacheReadTokens != null) {
            uncachedInputTokens + cacheReadTokens
        } else null

    val grandTotalTokens: Long?
        get() {
            val inp = totalInputTokens ?: return null
            val out = outputTokens ?: return null
            return inp + out
        }
}

data class BucketTotal(
    val entries: Int,
    val modelCalls: Int,
    val uncachedInput: Long,
    val cacheRead: Long,
    val output: Long
) {
    val totalInput: Long get() = uncachedInput + cacheRead
    val grandTotal: Long get() = totalInput + output
}

data class LedgerSummary(
    val countedOnly: BucketTotal,
    val estimatedOnly: BucketTotal,
    val uncountableEntities: List<TokenLedgerEntry>,
    val commandsInitiated: List<String>
)

data class SynergyMetrics(
    val noopCount: Int,
    val wakeCount: Int,
    val localHandshakeCount: Int,
    val totalGateChecks: Int,
    val zeroTokenActionRatio: Float, // 0f..1f
    val lastBeforeEstimatedTokens: Int?,
    val lastAfterEstimatedTokens: Int?,
    val lastReductionPercent: Double?
)

/**
 * Per-entity token ledger + report generator following Prompt 112 & Prompt 113 rules:
 * - Tracks who counted how many where, one stated basis (COUNTED vs ESTIMATED, ACTIVE vs ELAPSED)
 * - Uncountable entities are named explicitly and NEVER folded into counted/estimated totals
 * - Every report names: (1) Governor Kit commands initiated, (2) projected vs actual estimate,
 *   and (3) why tokens did or did not shrink
 */
class TokenLedgerStore(private val storageFile: File) {

    private val entries = ArrayList<TokenLedgerEntry>()

    init {
        storageFile.parentFile?.mkdirs()
        loadFromDisk()
    }

    fun allEntries(): List<TokenLedgerEntry> = entries.toList()

    fun record(entry: TokenLedgerEntry): TokenLedgerEntry {
        if (entry.basis == CountBasis.UNCOUNTABLE) {
            CanonicalJson.need(
                entry.uncachedInputTokens == null && entry.cacheReadTokens == null && entry.outputTokens == null,
                "Uncountable entities must have null token counts and never fold into totals"
            )
            CanonicalJson.need(!entry.uncountableReason.isNullOrBlank(), "Uncountable entry requires a reason")
        }
        entries.add(entry)
        persistToDisk()
        return entry
    }

    fun summarize(): LedgerSummary {
        val counted = entries.filter { it.basis == CountBasis.COUNTED }
        val estimated = entries.filter { it.basis == CountBasis.ESTIMATED }
        val uncountable = entries.filter { it.basis == CountBasis.UNCOUNTABLE }

        return LedgerSummary(
            countedOnly = sumBucket(counted),
            estimatedOnly = sumBucket(estimated),
            uncountableEntities = uncountable,
            commandsInitiated = entries.map { it.commandInitiated }.filter { it.isNotBlank() }.distinct()
        )
    }

    fun computeSynergy(
        noopCount: Int,
        wakeCount: Int,
        localHandshakeCount: Int,
        lastWake: GovernorGate.GateDecision.Wake?
    ): SynergyMetrics {
        val zeroActions = noopCount + localHandshakeCount
        val total = zeroActions + wakeCount
        val ratio = if (total == 0) 0f else (zeroActions.toFloat() / total.toFloat()).coerceIn(0f, 1f)
        return SynergyMetrics(
            noopCount = noopCount,
            wakeCount = wakeCount,
            localHandshakeCount = localHandshakeCount,
            totalGateChecks = noopCount + wakeCount,
            zeroTokenActionRatio = ratio,
            lastBeforeEstimatedTokens = lastWake?.estimatedFullTokens,
            lastAfterEstimatedTokens = lastWake?.estimatedPacketTokens,
            lastReductionPercent = lastWake?.estimatedReductionPercent
        )
    }

    fun generateMarkdownReport(
        synergy: SynergyMetrics,
        projectedEstimateNote: String,
        shrinkExplanation: String,
        noopLogExcerpt: List<GovernorGate.NoopLogEntry>
    ): String {
        val summary = summarize()
        val now = currentEstTimestamp()
        val sb = StringBuilder()
        sb.appendLine("# UCP Governor Kit — On-Device Token Reduction Report")
        sb.appendLine("- **Generated:** $now")
        sb.appendLine("- **Publisher:** Omega UI, LLC")
        sb.appendLine("- **Release:** Given freely today (`https://governor.omegaui.com`)")
        sb.appendLine()
        sb.appendLine("## 1. Governor Kit Commands Initiated")
        if (summary.commandsInitiated.isEmpty()) {
            sb.appendLine("- None recorded yet.")
        } else {
            summary.commandsInitiated.forEach { cmd -> sb.appendLine("- `$cmd`") }
        }
        sb.appendLine()
        sb.appendLine("## 2. Projected vs Actual Token Use (Separated by Basis)")
        sb.appendLine("- **Projected estimate:** $projectedEstimateNote")
        sb.appendLine("- **Counted Only (Exact, Basis: COUNTED):** ${summary.countedOnly.entries} entries | ${summary.countedOnly.modelCalls} model calls | Uncached In: ${summary.countedOnly.uncachedInput} | Cache Read: ${summary.countedOnly.cacheRead} | Output: ${summary.countedOnly.output} | Total: ${summary.countedOnly.grandTotal}")
        sb.appendLine("- **Estimated Only (Heuristic chars/4, Basis: ESTIMATED — NOT mixed with counted):** ${summary.estimatedOnly.entries} entries | ${summary.estimatedOnly.modelCalls} model calls | Total Est: ${summary.estimatedOnly.grandTotal}")
        if (synergy.lastBeforeEstimatedTokens != null && synergy.lastAfterEstimatedTokens != null) {
            sb.appendLine(
                "- **Last Changed-Input Gate Comparison (ESTIMATED chars/4):** Full payload ~${synergy.lastBeforeEstimatedTokens} tokens -> UCP1 diff packet ~${synergy.lastAfterEstimatedTokens} tokens (${String.format("%.1f", synergy.lastReductionPercent ?: 0.0)}% smaller packet)"
            )
        }
        sb.appendLine()
        sb.appendLine("## 3. Uncountable Entities (Named Explicitly — Never Folded Into Totals)")
        if (summary.uncountableEntities.isEmpty()) {
            sb.appendLine("- None recorded.")
        } else {
            summary.uncountableEntities.forEach { u ->
                sb.appendLine("- **${u.entityName}** (${u.whereLabel}, ${u.timing}): ${u.uncountableReason}")
            }
        }
        sb.appendLine()
        sb.appendLine("## 4. Why Tokens Did or Did Not Shrink")
        sb.appendLine(shrinkExplanation)
        sb.appendLine()
        sb.appendLine("## 5. Gate-Before-Wake NOOP Proof (`governor-noop-log.jsonl`)")
        sb.appendLine("- **Verified NOOPs (0 tokens / 0 model calls):** ${synergy.noopCount}")
        sb.appendLine("- **Verified Local Handshakes (0 model calls):** ${synergy.localHandshakeCount}")
        sb.appendLine("- **Changed-Input Wakes (tiny UCP1 packet only):** ${synergy.wakeCount}")
        if (noopLogExcerpt.isNotEmpty()) {
            sb.appendLine("```jsonl")
            noopLogExcerpt.take(5).forEach { e ->
                sb.appendLine(
                    CanonicalJson.canonical(
                        mapOf(
                            "ts" to e.ts,
                            "code" to e.code,
                            "result" to e.result,
                            "llm_tokens" to e.llmTokens,
                            "model_calls" to e.modelCalls
                        )
                    )
                )
            }
            sb.appendLine("```")
        }
        return sb.toString().trimEnd()
    }

    private fun sumBucket(list: List<TokenLedgerEntry>): BucketTotal = BucketTotal(
        entries = list.size,
        modelCalls = list.sumOf { it.modelCalls ?: 0 },
        uncachedInput = list.sumOf { it.uncachedInputTokens ?: 0L },
        cacheRead = list.sumOf { it.cacheReadTokens ?: 0L },
        output = list.sumOf { it.outputTokens ?: 0L }
    )

    private fun persistToDisk() {
        val lines = entries.map { e ->
            CanonicalJson.canonical(
                mapOf(
                    "id" to e.id,
                    "timestampEst" to e.timestampEst,
                    "entityName" to e.entityName,
                    "whereLabel" to e.whereLabel,
                    "commandInitiated" to e.commandInitiated,
                    "basis" to e.basis.name,
                    "timing" to e.timing.name,
                    "uncachedInputTokens" to e.uncachedInputTokens,
                    "cacheReadTokens" to e.cacheReadTokens,
                    "outputTokens" to e.outputTokens,
                    "modelCalls" to e.modelCalls,
                    "uncountableReason" to e.uncountableReason,
                    "notes" to e.notes
                )
            )
        }
        storageFile.writeText(lines.joinToString("\n") + if (lines.isNotEmpty()) "\n" else "", Charsets.UTF_8)
    }

    private fun loadFromDisk() {
        if (!storageFile.exists()) return
        entries.clear()
        storageFile.readLines(Charsets.UTF_8).filter { it.isNotBlank() }.forEach { line ->
            runCatching {
                val obj = CanonicalJson.loadsObject(line)
                entries.add(
                    TokenLedgerEntry(
                        id = (obj["id"] as? String) ?: UUID.randomUUID().toString(),
                        timestampEst = (obj["timestampEst"] as? String) ?: "",
                        entityName = (obj["entityName"] as? String) ?: "",
                        whereLabel = (obj["whereLabel"] as? String) ?: "",
                        commandInitiated = (obj["commandInitiated"] as? String) ?: "",
                        basis = CountBasis.valueOf((obj["basis"] as? String) ?: "COUNTED"),
                        timing = TimingBasis.valueOf((obj["timing"] as? String) ?: "ACTIVE"),
                        uncachedInputTokens = obj["uncachedInputTokens"] as? Long,
                        cacheReadTokens = obj["cacheReadTokens"] as? Long,
                        outputTokens = obj["outputTokens"] as? Long,
                        modelCalls = (obj["modelCalls"] as? Long)?.toInt(),
                        uncountableReason = obj["uncountableReason"] as? String,
                        notes = (obj["notes"] as? String) ?: ""
                    )
                )
            }
        }
    }

    companion object {
        private val EST_FORMATTER: DateTimeFormatter =
            DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss 'EST'")

        fun currentEstTimestamp(now: Instant = Instant.now()): String {
            return EST_FORMATTER.format(now.atZone(ZoneId.of("America/New_York")))
        }
    }
}
