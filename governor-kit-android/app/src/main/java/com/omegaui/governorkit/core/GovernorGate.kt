package com.omegaui.governorkit.core

import java.io.File

/**
 * Exact Kotlin port of ucp-governor-kit/governor_gate.py + toolshed.py diff-packet builder.
 *
 * Gate-before-wake:
 * - Hashes the input payload bytes (SHA-256).
 * - Unchanged hash -> NOOP, 0 LLM tokens, 0 model calls, appended to governor-noop-log.jsonl.
 * - Changed/new hash -> WAKE with compact UCP1:{...} packet and bounded line-diff slice (max 1200 chars),
 *   never forwarding the full unchanged context.
 */
class GovernorGate(private val stateDir: File) {

    init {
        stateDir.mkdirs()
    }

    val noopLogFile: File
        get() = File(stateDir, "governor-noop-log.jsonl")

    sealed class GateDecision {
        abstract val ts: Long
        abstract val code: String
        abstract val hash: String
        abstract val result: String

        data class Noop(
            override val ts: Long,
            override val code: String,
            override val hash: String,
            val llmTokens: Int = 0,
            val modelCalls: Int = 0
        ) : GateDecision() {
            override val result: String = "NOOP"

            fun toJsonLine(): String = CanonicalJson.canonical(
                mapOf(
                    "ts" to ts,
                    "code" to code,
                    "result" to result,
                    "llm_tokens" to llmTokens,
                    "model_calls" to modelCalls
                )
            )
        }

        data class Wake(
            override val ts: Long,
            override val code: String,
            override val hash: String,
            val prevHash: String,
            val packetJson: String,
            val qrPayload: String,
            val diffSlice: String,
            val fullPayloadBytes: Int,
            val packetBytes: Int,
            val estimatedFullTokens: Int,
            val estimatedPacketTokens: Int
        ) : GateDecision() {
            override val result: String = "WAKE"

            val estimatedTokensSaved: Int
                get() = (estimatedFullTokens - estimatedPacketTokens).coerceAtLeast(0)

            val estimatedReductionPercent: Double
                get() = if (estimatedFullTokens <= 0) 0.0
                else (estimatedTokensSaved.toDouble() / estimatedFullTokens.toDouble()) * 100.0
        }
    }

    data class NoopLogEntry(
        val ts: Long,
        val code: String,
        val result: String,
        val llmTokens: Int,
        val modelCalls: Int
    )

    companion object {
        private val SAFE_CODE_REGEX = Regex("^[A-Za-z0-9._-]{1,64}$")
        const val MAX_DIFF_CHARS = 1200

        /**
         * Matches toolshed.py: est_tokens(s) = max(1, (len(s) + 3) // 4) — explicitly labeled estimate.
         */
        fun estimateTokensCharsDiv4(text: String): Int {
            if (text.isEmpty()) return 0
            return ((text.length + 3) / 4).coerceAtLeast(1)
        }

        /**
         * Produces a compact line-level delta between previous and current text, bounded to MAX_DIFF_CHARS.
         */
        fun buildDiffSlice(prevText: String?, currentText: String): String {
            if (prevText.isNullOrEmpty()) {
                return currentText.take(MAX_DIFF_CHARS)
            }
            val prevLines = prevText.lines()
            val curLines = currentText.lines()
            val prevSet = prevLines.toSet()
            val curSet = curLines.toSet()
            val added = curLines.filter { it.isNotBlank() && it !in prevSet }
            val removed = prevLines.filter { it.isNotBlank() && it !in curSet }

            val sb = StringBuilder()
            for (line in removed) {
                if (sb.length + line.length + 3 > MAX_DIFF_CHARS) break
                sb.append("- ").append(line).append('\n')
            }
            for (line in added) {
                if (sb.length + line.length + 3 > MAX_DIFF_CHARS) break
                sb.append("+ ").append(line).append('\n')
            }
            val diff = sb.toString().trim()
            return if (diff.isNotEmpty()) diff.take(MAX_DIFF_CHARS) else currentText.take(MAX_DIFF_CHARS)
        }
    }

    fun gate(code: String, payloadText: String, nowEpochSeconds: Long = System.currentTimeMillis() / 1000L): GateDecision {
        return gate(code, payloadText.toByteArray(Charsets.UTF_8), payloadText, nowEpochSeconds)
    }

    fun gate(
        code: String,
        payloadBytes: ByteArray,
        payloadTextForDiff: String? = null,
        nowEpochSeconds: Long = System.currentTimeMillis() / 1000L
    ): GateDecision {
        CanonicalJson.need(SAFE_CODE_REGEX.matches(code), "Invalid gate code: $code")
        val curHash = CanonicalJson.sha256Hex(payloadBytes)
        val stateFile = File(stateDir, "gate-$code.json")
        val prevSnapshotFile = File(stateDir, "gate-$code.prev.txt")

        var prevHash: String? = null
        if (stateFile.exists()) {
            try {
                val prevObj = CanonicalJson.loadsObject(stateFile.readText(Charsets.UTF_8))
                prevHash = prevObj["hash"] as? String
            } catch (_: Exception) {
                prevHash = null
            }
        }
        val prevText = if (prevSnapshotFile.exists()) {
            runCatching { prevSnapshotFile.readText(Charsets.UTF_8) }.getOrNull()
        } else null

        val newStateJson = CanonicalJson.canonical(
            mapOf(
                "code" to code,
                "hash" to curHash,
                "ts" to nowEpochSeconds
            )
        )
        writeAtomic(stateFile, newStateJson)

        if (prevHash == curHash) {
            val noop = GateDecision.Noop(
                ts = nowEpochSeconds,
                code = code,
                hash = curHash,
                llmTokens = 0,
                modelCalls = 0
            )
            noopLogFile.appendText(noop.toJsonLine() + "\n", Charsets.UTF_8)
            return noop
        }

        val currentText = payloadTextForDiff ?: payloadBytes.toString(Charsets.UTF_8)
        val diffSlice = buildDiffSlice(prevText, currentText)
        writeAtomic(prevSnapshotFile, currentText)

        // Core gate packet matching governor_gate.py + toolshed.py compact diff
        val packetMap = linkedMapOf<String, Any>(
            "ucp" to code,
            "hash" to curHash.take(16),
            "prev" to (prevHash ?: "").take(16),
            "diff" to diffSlice
        )
        val packetJson = CanonicalJson.canonical(packetMap)
        val qrPayload = "UCP1:$packetJson"

        return GateDecision.Wake(
            ts = nowEpochSeconds,
            code = code,
            hash = curHash,
            prevHash = prevHash ?: "",
            packetJson = packetJson,
            qrPayload = qrPayload,
            diffSlice = diffSlice,
            fullPayloadBytes = payloadBytes.size,
            packetBytes = qrPayload.toByteArray(Charsets.UTF_8).size,
            estimatedFullTokens = estimateTokensCharsDiv4(currentText),
            estimatedPacketTokens = estimateTokensCharsDiv4(qrPayload)
        )
    }

    fun readNoopLog(limit: Int = 50): List<NoopLogEntry> {
        if (!noopLogFile.exists()) return emptyList()
        return noopLogFile.readLines(Charsets.UTF_8)
            .filter { it.isNotBlank() }
            .takeLast(limit)
            .mapNotNull { line ->
                runCatching {
                    val obj = CanonicalJson.loadsObject(line)
                    NoopLogEntry(
                        ts = (obj["ts"] as? Long) ?: 0L,
                        code = (obj["code"] as? String) ?: "",
                        result = (obj["result"] as? String) ?: "NOOP",
                        llmTokens = ((obj["llm_tokens"] as? Long) ?: 0L).toInt(),
                        modelCalls = ((obj["model_calls"] as? Long) ?: 0L).toInt()
                    )
                }.getOrNull()
            }
            .reversed()
    }

    fun noopCount(): Int {
        if (!noopLogFile.exists()) return 0
        return noopLogFile.readLines(Charsets.UTF_8).count { it.isNotBlank() }
    }

    private fun writeAtomic(target: File, content: String) {
        val tmp = File(target.parentFile, "${target.name}.tmp")
        tmp.writeText(content, Charsets.UTF_8)
        if (target.exists()) target.delete()
        if (!tmp.renameTo(target)) {
            target.writeText(content, Charsets.UTF_8)
            tmp.delete()
        }
    }
}
