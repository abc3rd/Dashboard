package com.omegaui.governorkit.core

import java.math.BigDecimal
import java.math.MathContext
import java.security.SecureRandom
import java.util.UUID

/**
 * Exact Kotlin port of ucp-governor-kit/governor.py + ucp/receiver.py + ucp/core.py:
 * - Handshake: hello -> ready -> accept -> active -> execute -> result -> ack -> deactivate
 * - Never invokes an AI model (model_calls = 0)
 * - Request deduplication (redelivery = true) and exact saved-result cache replay
 * - Exact BigDecimal token_cost() math; returns UNKNOWN when counts or rates are missing
 */
class UcpGovernorController(
    private val installedDefinitions: MutableMap<String, Map<String, Any?>> = LinkedHashMap()
) {
    companion object {
        const val GOVERNOR_PROTOCOL = "ucp-governor/1"
        const val REPEAT_PROTOCOL = "ucp-repeat/1"
        const val RECEIVER_VERSION = "1.0.0"

        /**
         * Canonical echo-packet.json bundled verbatim from abc3rd/Dashboard/ucp-governor-kit/echo-packet.json
         */
        const val BUNDLED_ECHO_PACKET_JSON =
            """{"definition":{"action":"echo","aliases":["echo this","repeat these words"],"cacheable":true,"description":"","enabled":true,"id":"00000000-0000-4000-8000-000000000001","name":"Echo text","params":{"text":{"required":true,"type":"string"}},"policy":"confirm","revision":1,"template":"","weight":1000},"definition_digest":"c379040bedbb60f7e88585c0d051a0fbf9398d53fb39990b91553c01f2dbdf08","digest":"dfb06a23fd31f0e40541f9d4c010cb2da93331bad3652269641e8bc94ab39667","params":{"text":"Hello ✓ café"},"protocol":"ucp-repeat/1","type":"portable"}"""

        /**
         * Canonical dictionary.json bundled verbatim from abc3rd/Dashboard/ucp-governor-kit/dictionary.json
         */
        const val BUNDLED_DICTIONARY_JSON =
            """{"definitions":[{"action":"echo","aliases":["echo this","repeat these words"],"cacheable":true,"description":"","enabled":true,"id":"00000000-0000-4000-8000-000000000001","name":"Echo text","params":{"text":{"required":true,"type":"string"}},"policy":"confirm","revision":1,"template":"","weight":1000},{"action":"template","aliases":["say hello","greet them"],"cacheable":true,"description":"","enabled":true,"id":"00000000-0000-4000-8000-000000000002","name":"Greeting","params":{"name":{"default":"friend","type":"string"}},"policy":"confirm","revision":1,"template":"Hello {name}!","weight":1000},{"action":"arithmetic","aliases":["calculate this","do the math"],"cacheable":true,"description":"","enabled":true,"id":"00000000-0000-4000-8000-000000000003","name":"Calculate","params":{"expression":{"required":true,"type":"string"}},"policy":"confirm","revision":1,"template":"","weight":1000},{"action":"note_save","aliases":["save this note"],"cacheable":false,"description":"","enabled":true,"id":"00000000-0000-4000-8000-000000000004","name":"Save note","params":{"text":{"required":true,"type":"string"}},"policy":"confirm","revision":1,"template":"","weight":1000},{"action":"cache_get","aliases":["lookup saved result"],"cacheable":false,"description":"","enabled":true,"id":"00000000-0000-4000-8000-000000000005","name":"Saved result lookup","params":{"key":{"required":true,"type":"string"}},"policy":"confirm","revision":1,"template":"","weight":1000},{"action":"ai_prompt","aliases":["summarize this","give me the short version"],"cacheable":true,"description":"","enabled":true,"id":"00000000-0000-4000-8000-000000000006","name":"AI summary handoff","params":{"text":{"required":true,"type":"string"}},"policy":"confirm","revision":1,"template":"Summarize the following content in five concise bullet points. Preserve key facts and identify missing information.\n\n{text}","weight":1000}],"protocol":"ucp-repeat/1"}"""

        private val TEMPLATE_VAR = Regex("""\{([A-Za-z][A-Za-z0-9_]*)\}""")
        private val SECURE_RANDOM = SecureRandom()

        fun defaultWithBundledDictionary(): UcpGovernorController {
            val ctrl = UcpGovernorController()
            ctrl.installDictionaryJson(BUNDLED_DICTIONARY_JSON)
            return ctrl
        }

        /**
         * Exact port of governor.py token_cost(usage, rates).
         * Cached input is a subset of total input:
         * uncached_input = input_tokens - cached_input_tokens
         * cost = (uncached_input * input_rate + cached_input * cached_rate + billable_output * output_rate) / 1_000_000
         */
        fun tokenCost(usage: Map<String, Any?>?, rates: Map<String, Any?>?): Map<String, Any?> {
            if (usage == null || rates == null) {
                return mapOf("status" to "unknown", "cost" to null)
            }
            val expectedUsage = setOf("input_tokens", "cached_input_tokens", "billable_output_tokens")
            CanonicalJson.need(usage.keys == expectedUsage, "Need input, cached input, and billable output counts")
            val total = asNonNegLong(usage["input_tokens"], "Counts must be nonnegative integers")
            val cached = asNonNegLong(usage["cached_input_tokens"], "Counts must be nonnegative integers")
            val out = asNonNegLong(usage["billable_output_tokens"], "Counts must be nonnegative integers")
            CanonicalJson.need(cached <= total, "Cached input exceeds total input")

            val expectedRates = setOf("input_per_million", "cached_input_per_million", "output_per_million", "currency")
            CanonicalJson.need(rates.keys == expectedRates, "Invalid rates")
            val currency = rates["currency"] as? String
            CanonicalJson.need(!currency.isNullOrEmpty(), "Need currency")

            val inRate = parseNonNegDecimal(rates["input_per_million"])
            val cacheRate = parseNonNegDecimal(rates["cached_input_per_million"])
            val outRate = parseNonNegDecimal(rates["output_per_million"])

            val uncached = total - cached
            val numerator = BigDecimal.valueOf(uncached).multiply(inRate)
                .add(BigDecimal.valueOf(cached).multiply(cacheRate))
                .add(BigDecimal.valueOf(out).multiply(outRate))
            val cost = numerator.divide(BigDecimal.valueOf(1_000_000L), MathContext.DECIMAL128)
                .stripTrailingZeros()
            val costStr = if (cost.compareTo(BigDecimal.ZERO) == 0) "0" else cost.toPlainString()

            return mapOf(
                "status" to "calculated_from_supplied_counts",
                "currency" to currency,
                "cost" to costStr,
                "uncached_input_tokens" to uncached,
                "cached_input_tokens" to cached,
                "billable_output_tokens" to out
            )
        }

        private fun asNonNegLong(value: Any?, errorMessage: String): Long {
            val l = when (value) {
                is Long -> value
                is Int -> value.toLong()
                else -> throw UcpError(errorMessage)
            }
            CanonicalJson.need(l >= 0L, errorMessage)
            return l
        }

        private fun parseNonNegDecimal(value: Any?): BigDecimal {
            val s = value as? String ?: throw UcpError("Rates must be decimal strings")
            CanonicalJson.need(s.length <= 40, "Rates must be decimal strings")
            val bd = runCatching { BigDecimal(s) }.getOrElse { throw UcpError("Invalid rate") }
            CanonicalJson.need(bd >= BigDecimal.ZERO, "Invalid rate")
            return bd
        }

        fun generateNonceHex(): String {
            val bytes = ByteArray(16)
            SECURE_RANDOM.nextBytes(bytes)
            val sb = StringBuilder(32)
            for (b in bytes) sb.append(String.format("%02x", b))
            return sb.toString()
        }
    }

    var nonce: String? = null
        private set
    var isActive: Boolean = false
        private set

    private val receipts = LinkedHashMap<String, String>()
    private val requestLog = LinkedHashMap<String, Pair<String, Map<String, Any?>>>()
    private val resultCache = LinkedHashMap<String, Any?>()

    @Suppress("UNCHECKED_CAST")
    fun installDictionaryJson(dictionaryJson: String) {
        val db = CanonicalJson.loadsObject(dictionaryJson)
        CanonicalJson.need(db["protocol"] == REPEAT_PROTOCOL, "Unsupported dictionary protocol")
        val defs = db["definitions"] as? List<*> ?: throw UcpError("Missing definitions list")
        for (item in defs) {
            val def = item as? Map<String, Any?> ?: throw UcpError("Invalid definition object")
            val id = def["id"] as? String ?: throw UcpError("Definition missing id")
            installedDefinitions[id] = def
        }
    }

    @Suppress("UNCHECKED_CAST")
    fun respond(msg: Map<String, Any?>): Map<String, Any?> {
        CanonicalJson.need(msg["protocol"] == GOVERNOR_PROTOCOL, "Unsupported governor frame")
        val kind = msg["type"] as? String ?: throw UcpError("Missing frame type")

        if (kind == "hello") {
            CanonicalJson.need(
                msg.keys == setOf("protocol", "type") || msg.keys == setOf("protocol", "type", "nonce"),
                "Invalid hello frame"
            )
            val chosen = (msg["nonce"] as? String) ?: generateNonceHex()
            CanonicalJson.need(chosen.length in 1..128, "Invalid nonce")
            nonce = chosen
            isActive = false
            receipts.clear()
            return mapOf(
                "protocol" to GOVERNOR_PROTOCOL,
                "type" to "ready",
                "nonce" to chosen,
                "packet_protocol" to REPEAT_PROTOCOL,
                "capabilities" to listOf(
                    "validated_local_execution",
                    "ai_prompt_preparation",
                    "persistent_request_deduplication",
                    "exact_saved_result",
                    "result_ack"
                ),
                "model_calls" to 0
            )
        }

        CanonicalJson.need(nonce != null && msg["nonce"] == nonce, "Handshake nonce missing or mismatched")

        if (kind == "deactivate") {
            CanonicalJson.need(msg.keys == setOf("protocol", "type", "nonce"), "Invalid deactivate frame")
            val oldNonce = nonce!!
            isActive = false
            nonce = null
            receipts.clear()
            return mapOf(
                "protocol" to GOVERNOR_PROTOCOL,
                "type" to "inactive",
                "nonce" to oldNonce,
                "model_calls" to 0
            )
        }

        if (kind == "accept") {
            CanonicalJson.need(msg.keys == setOf("protocol", "type", "nonce"), "Invalid accept frame")
            isActive = true
            return mapOf(
                "protocol" to GOVERNOR_PROTOCOL,
                "type" to "active",
                "nonce" to nonce!!,
                "model_calls" to 0,
                "message" to "UCP controller is ready. AI connection is not established."
            )
        }

        CanonicalJson.need(isActive, "Complete hello/ready/accept/active before execution")

        if (kind == "execute") {
            CanonicalJson.need(msg.keys == setOf("protocol", "type", "nonce", "request"), "Invalid execute frame")
            val req = msg["request"] as? Map<String, Any?> ?: throw UcpError("Invalid execution request")
            val result = handleExecutionRequest(req)
            val bodyForDigest = result.filterKeys { it != "redelivery" }
            val receipt = CanonicalJson.digest(bodyForDigest)
            val rid = req["request_id"] as String
            receipts[rid] = receipt
            val localUsage = mapOf(
                "source" to "local",
                "model" to null,
                "model_calls" to 0,
                "input_tokens" to 0,
                "cached_input_tokens" to 0,
                "output_tokens" to 0
            )
            val reply = mapOf(
                "protocol" to GOVERNOR_PROTOCOL,
                "type" to "result",
                "request_id" to rid,
                "status" to (result["status"] ?: "error"),
                "message" to ((result["label"] as? String) ?: result["output"].toString()),
                "data" to result["output"],
                "assets" to emptyList<Any>(),
                "usage" to localUsage
            )
            return mapOf(
                "protocol" to GOVERNOR_PROTOCOL,
                "type" to "result",
                "nonce" to nonce!!,
                "request_id" to rid,
                "result_digest" to receipt,
                "result" to result,
                "reply" to reply,
                "usage" to localUsage
            )
        }

        if (kind == "ack") {
            CanonicalJson.need(
                msg.keys == setOf("protocol", "type", "nonce", "request_id", "result_digest"),
                "Invalid ACK"
            )
            val rid = msg["request_id"] as? String ?: throw UcpError("Invalid ACK request_id")
            val rd = msg["result_digest"] as? String ?: throw UcpError("Invalid ACK result_digest")
            CanonicalJson.need(receipts[rid] == rd, "ACK does not match a delivered result")
            return mapOf(
                "protocol" to GOVERNOR_PROTOCOL,
                "type" to "acknowledged",
                "nonce" to nonce!!,
                "request_id" to rid,
                "receipt_only" to true
            )
        }

        if (kind == "cost") {
            CanonicalJson.need(msg.keys == setOf("protocol", "type", "nonce", "usage", "rates"), "Invalid cost frame")
            val costResult = tokenCost(msg["usage"] as? Map<String, Any?>, msg["rates"] as? Map<String, Any?>)
            val out = LinkedHashMap<String, Any?>()
            out["protocol"] = GOVERNOR_PROTOCOL
            out["type"] = "cost"
            out["nonce"] = nonce!!
            out.putAll(costResult)
            return out
        }

        throw UcpError("Unknown governor frame type")
    }

    @Suppress("UNCHECKED_CAST")
    private fun handleExecutionRequest(req: Map<String, Any?>): Map<String, Any?> {
        CanonicalJson.need(
            req.keys == setOf("protocol", "type", "request_id", "packet", "mode", "confirmed"),
            "Invalid execution request"
        )
        CanonicalJson.need(req["protocol"] == REPEAT_PROTOCOL && req["type"] == "execution_request", "Unsupported request")
        val rid = req["request_id"] as? String ?: throw UcpError("Request ID must be UUID")
        CanonicalJson.need(isValidUuid(rid), "Request ID must be UUID")
        val confirmed = req["confirmed"] as? Boolean ?: throw UcpError("Invalid confirmed flag")
        val mode = req["mode"] as? String ?: throw UcpError("Invalid mode")
        CanonicalJson.need(mode == "run" || mode == "saved", "Invalid request policy")

        val requestDigest = CanonicalJson.digest(req)
        val packet = req["packet"] as? Map<String, Any?> ?: throw UcpError("Packet must be an object")
        val (def, params) = validatePacket(packet)

        val defId = def["id"] as String
        val installed = installedDefinitions[defId]
        CanonicalJson.need(
            installed != null && (installed["enabled"] == true) && CanonicalJson.digest(installed) == CanonicalJson.digest(def),
            "Receiver must have this exact enabled definition installed; review/import it first"
        )
        val policy = def["policy"] as? String
        CanonicalJson.need(policy == "local" || confirmed, "Action requires explicit confirmation")

        val previous = requestLog[rid]
        if (previous != null) {
            CanonicalJson.need(previous.first == requestDigest, "Request ID reused with different content")
            val redelivered = LinkedHashMap(previous.second)
            redelivered["redelivery"] = true
            return redelivered
        }

        val cacheKey = CanonicalJson.digest(
            mapOf(
                "definition_digest" to CanonicalJson.digest(def),
                "params" to params,
                "receiver_version" to RECEIVER_VERSION
            )
        )
        val cacheable = def["cacheable"] == true
        val res: Map<String, Any?> = if (mode == "saved") {
            CanonicalJson.need(cacheable, "This action is not cacheable")
            CanonicalJson.need(resultCache.containsKey(cacheKey), "No saved result for these exact inputs")
            mapOf(
                "status" to "ok",
                "output" to resultCache[cacheKey],
                "saved_result" to true,
                "label" to "Returned saved result — no model call.",
                "cache_key" to cacheKey
            )
        } else {
            val action = def["action"] as String
            val out = runAction(action, def, params)
            val isHandoff = action == "ai_prompt"
            if (cacheable) {
                resultCache[cacheKey] = out
            }
            mapOf(
                "status" to if (isHandoff) "ai_handoff" else "ok",
                "output" to out,
                "saved_result" to false,
                "label" to if (isHandoff) {
                    "Prepared AI handoff — model usage depends on the receiver."
                } else {
                    "Executed locally — no model call."
                },
                "cache_key" to if (cacheable) cacheKey else null
            )
        }

        requestLog[rid] = requestDigest to res
        return res
    }

    @Suppress("UNCHECKED_CAST")
    private fun validatePacket(packet: Map<String, Any?>): Pair<Map<String, Any?>, Map<String, Any?>> {
        val kind = packet["type"] as? String ?: throw UcpError("Invalid packet type")
        val expected = if (kind == "portable") {
            setOf("protocol", "type", "definition_digest", "params", "digest", "definition")
        } else {
            setOf("protocol", "type", "definition_digest", "params", "digest", "id", "revision")
        }
        CanonicalJson.need(
            packet.keys == expected && packet["protocol"] == REPEAT_PROTOCOL && (kind == "portable" || kind == "compact"),
            "Invalid packet fields/version"
        )
        val body = packet.filterKeys { it != "digest" }
        CanonicalJson.need(CanonicalJson.digest(body) == packet["digest"], "Packet checksum mismatch")

        val def: Map<String, Any?> = if (kind == "portable") {
            packet["definition"] as? Map<String, Any?> ?: throw UcpError("Missing definition")
        } else {
            val id = packet["id"] as? String ?: throw UcpError("Missing id")
            val rev = packet["revision"]
            val found = installedDefinitions[id]
            CanonicalJson.need(found != null && found["revision"] == rev, "Unknown command or revision mismatch")
            found!!
        }
        CanonicalJson.need(CanonicalJson.digest(def) == packet["definition_digest"], "Definition digest mismatch")
        CanonicalJson.need(def["enabled"] == true, "Command disabled")
        val params = packet["params"] as? Map<String, Any?> ?: throw UcpError("Invalid params")
        return def to params
    }

    private fun runAction(action: String, def: Map<String, Any?>, params: Map<String, Any?>): Any {
        return when (action) {
            "echo" -> (params["text"] ?: "").toString()
            "template", "ai_prompt" -> {
                val template = def["template"] as? String ?: ""
                TEMPLATE_VAR.replace(template) { m ->
                    val key = m.groupValues[1]
                    CanonicalJson.need(params.containsKey(key), "Missing template parameter: $key")
                    val v = params[key]
                    if (v is Boolean) (if (v) "true" else "false") else v.toString()
                }
            }
            "cache_get" -> {
                val key = params["key"] as? String ?: throw UcpError("Invalid cache key")
                resultCache[key] ?: throw UcpError("No saved result for key")
            }
            else -> throw UcpError("Unsupported local action: $action")
        }
    }

    private fun isValidUuid(s: String): Boolean =
        runCatching { UUID.fromString(s).toString() == s }.getOrDefault(false)

    data class HandshakeDemoSummary(
        val nonce: String,
        val requestId: String,
        val outputText: String,
        val resultDigest: String,
        val ackVerified: Boolean,
        val repeatRedelivery: Boolean,
        val totalModelCalls: Int,
        val totalTokens: Int,
        val frames: List<String>
    )

    /**
     * Exact equivalent of `python governor.py --home <dir> --demo` — 0 model calls, 0 tokens.
     */
    fun runOfflineDemoHandshake(): HandshakeDemoSummary {
        val frames = ArrayList<String>()
        val hello = mapOf("protocol" to GOVERNOR_PROTOCOL, "type" to "hello")
        val ready = respond(hello)
        val sessionNonce = ready["nonce"] as String
        val accept = mapOf("protocol" to GOVERNOR_PROTOCOL, "type" to "accept", "nonce" to sessionNonce)
        val active = respond(accept)

        val packet = CanonicalJson.loadsObject(BUNDLED_ECHO_PACKET_JSON)
        val reqId = UUID.randomUUID().toString()
        val req = mapOf(
            "protocol" to REPEAT_PROTOCOL,
            "type" to "execution_request",
            "request_id" to reqId,
            "packet" to packet,
            "mode" to "run",
            "confirmed" to true
        )
        val execFrame = mapOf("protocol" to GOVERNOR_PROTOCOL, "type" to "execute", "nonce" to sessionNonce, "request" to req)
        val res = respond(execFrame)
        val resultDigest = res["result_digest"] as String
        val ack = mapOf(
            "protocol" to GOVERNOR_PROTOCOL,
            "type" to "ack",
            "nonce" to sessionNonce,
            "request_id" to reqId,
            "result_digest" to resultDigest
        )
        val acked = respond(ack)
        val repeated = respond(execFrame)

        for (obj in listOf(hello, ready, accept, active, execFrame, res, ack, acked, repeated)) {
            frames.add(CanonicalJson.canonical(obj))
        }

        @Suppress("UNCHECKED_CAST")
        val resBody = res["result"] as Map<String, Any?>
        @Suppress("UNCHECKED_CAST")
        val repBody = repeated["result"] as Map<String, Any?>

        return HandshakeDemoSummary(
            nonce = sessionNonce,
            requestId = reqId,
            outputText = (resBody["output"] ?: "").toString(),
            resultDigest = resultDigest,
            ackVerified = acked["type"] == "acknowledged" && acked["receipt_only"] == true,
            repeatRedelivery = repBody["redelivery"] == true,
            totalModelCalls = 0,
            totalTokens = 0,
            frames = frames
        )
    }
}
