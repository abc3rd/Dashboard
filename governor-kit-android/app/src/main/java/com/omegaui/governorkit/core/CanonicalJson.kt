package com.omegaui.governorkit.core

import java.security.MessageDigest

class UcpError(message: String) : IllegalArgumentException(message)

/**
 * Exact Kotlin port of ucp/core.py canonical JSON + SHA-256 digest rules:
 * - Keys sorted lexicographically (UTF-16 / Unicode code point order for BMP)
 * - Compact separators: ',' and ':' with no whitespace
 * - ensure_ascii = false (UTF-8 characters emitted directly, matching Python canonical())
 * - Rejects duplicate JSON keys, floats/NaN/Infinity, nesting > 24, integers outside +/-9007199254740991
 */
object CanonicalJson {
    const val MAX_DEPTH = 24
    const val MAX_JSON_BYTES = 65536
    const val MAX_SAFE_INT = 9007199254740991L

    fun need(condition: Boolean, message: String) {
        if (!condition) throw UcpError(message)
    }

    fun sha256Hex(bytes: ByteArray): String {
        val digest = MessageDigest.getInstance("SHA-256").digest(bytes)
        val sb = StringBuilder(digest.size * 2)
        for (b in digest) {
            val v = b.toInt() and 0xFF
            sb.append(HEX_CHARS[v ushr 4])
            sb.append(HEX_CHARS[v and 0x0F])
        }
        return sb.toString()
    }

    fun sha256Hex(text: String): String = sha256Hex(text.toByteArray(Charsets.UTF_8))

    fun canonical(value: Any?): String {
        val sb = StringBuilder()
        writeCanonical(value, sb, 0)
        return sb.toString()
    }

    fun digest(value: Any?): String = sha256Hex(canonical(value))

    fun loads(text: String): Any? {
        need(text.toByteArray(Charsets.UTF_8).size <= MAX_JSON_BYTES, "JSON too large")
        val parser = Parser(text)
        val value = parser.parseValue(0)
        parser.skipWs()
        need(parser.isAtEnd(), "Trailing content after JSON value")
        return value
    }

    @Suppress("UNCHECKED_CAST")
    fun loadsObject(text: String): Map<String, Any?> {
        val parsed = loads(text)
        need(parsed is Map<*, *>, "Expected JSON object")
        return parsed as Map<String, Any?>
    }

    private fun writeCanonical(value: Any?, sb: StringBuilder, depth: Int) {
        need(depth <= MAX_DEPTH, "JSON nesting limit exceeded")
        when (value) {
            null -> sb.append("null")
            is Boolean -> sb.append(if (value) "true" else "false")
            is Int -> {
                sb.append(value)
            }
            is Long -> {
                need(kotlin.math.abs(value) <= MAX_SAFE_INT, "Integer out of interoperable range")
                sb.append(value)
            }
            is String -> writeEscapedString(value, sb)
            is List<*> -> {
                sb.append('[')
                value.forEachIndexed { idx, item ->
                    if (idx > 0) sb.append(',')
                    writeCanonical(item, sb, depth + 1)
                }
                sb.append(']')
            }
            is Map<*, *> -> {
                sb.append('{')
                val entries = value.entries.map { (k, v) ->
                    need(k is String, "JSON keys must be strings")
                    (k as String) to v
                }.sortedBy { it.first }
                entries.forEachIndexed { idx, (k, v) ->
                    if (idx > 0) sb.append(',')
                    writeEscapedString(k, sb)
                    sb.append(':')
                    writeCanonical(v, sb, depth + 1)
                }
                sb.append('}')
            }
            else -> throw UcpError(
                "Only integers, strings, booleans, null, arrays and objects are allowed; use decimal strings for fractional parameters"
            )
        }
    }

    private fun writeEscapedString(s: String, sb: StringBuilder) {
        sb.append('"')
        for (ch in s) {
            when (ch) {
                '"' -> sb.append("\\\"")
                '\\' -> sb.append("\\\\")
                '\b' -> sb.append("\\b")
                '\u000C' -> sb.append("\\f")
                '\n' -> sb.append("\\n")
                '\r' -> sb.append("\\r")
                '\t' -> sb.append("\\t")
                else -> {
                    if (ch.code < 0x20) {
                        sb.append(String.format("\\u%04x", ch.code))
                    } else {
                        sb.append(ch)
                    }
                }
            }
        }
        sb.append('"')
    }

    private class Parser(private val src: String) {
        private var pos = 0

        fun isAtEnd(): Boolean = pos >= src.length

        fun skipWs() {
            while (pos < src.length && src[pos] in charArrayOf(' ', '\t', '\r', '\n')) {
                pos++
            }
        }

        fun parseValue(depth: Int): Any? {
            need(depth <= MAX_DEPTH, "JSON nesting limit exceeded")
            skipWs()
            need(pos < src.length, "Unexpected end of JSON")
            return when (src[pos]) {
                '{' -> parseObject(depth)
                '[' -> parseArray(depth)
                '"' -> parseString()
                't' -> parseLiteral("true", true)
                'f' -> parseLiteral("false", false)
                'n' -> parseLiteral("null", null)
                '-', in '0'..'9' -> parseInteger()
                else -> throw UcpError("Invalid JSON token at index $pos")
            }
        }

        private fun parseObject(depth: Int): Map<String, Any?> {
            pos++ // '{'
            skipWs()
            val map = LinkedHashMap<String, Any?>()
            if (pos < src.length && src[pos] == '}') {
                pos++
                return map
            }
            while (true) {
                skipWs()
                need(pos < src.length && src[pos] == '"', "Expected JSON object key")
                val key = parseString()
                need(!map.containsKey(key), "Duplicate JSON key")
                skipWs()
                need(pos < src.length && src[pos] == ':', "Expected ':' after key")
                pos++
                map[key] = parseValue(depth + 1)
                skipWs()
                need(pos < src.length, "Unterminated JSON object")
                when (src[pos]) {
                    ',' -> pos++
                    '}' -> {
                        pos++
                        return map
                    }
                    else -> throw UcpError("Expected ',' or '}' in JSON object")
                }
            }
        }

        private fun parseArray(depth: Int): List<Any?> {
            pos++ // '['
            skipWs()
            val list = ArrayList<Any?>()
            if (pos < src.length && src[pos] == ']') {
                pos++
                return list
            }
            while (true) {
                list.add(parseValue(depth + 1))
                skipWs()
                need(pos < src.length, "Unterminated JSON array")
                when (src[pos]) {
                    ',' -> pos++
                    ']' -> {
                        pos++
                        return list
                    }
                    else -> throw UcpError("Expected ',' or ']' in JSON array")
                }
            }
        }

        private fun parseString(): String {
            pos++ // opening '"'
            val sb = StringBuilder()
            while (pos < src.length) {
                val c = src[pos++]
                when {
                    c == '"' -> return sb.toString()
                    c == '\\' -> {
                        need(pos < src.length, "Unterminated escape sequence")
                        when (val esc = src[pos++]) {
                            '"' -> sb.append('"')
                            '\\' -> sb.append('\\')
                            '/' -> sb.append('/')
                            'b' -> sb.append('\b')
                            'f' -> sb.append('\u000C')
                            'n' -> sb.append('\n')
                            'r' -> sb.append('\r')
                            't' -> sb.append('\t')
                            'u' -> {
                                need(pos + 4 <= src.length, "Incomplete unicode escape")
                                val hex = src.substring(pos, pos + 4)
                                pos += 4
                                val code = hex.toIntOrNull(16) ?: throw UcpError("Invalid unicode escape")
                                sb.append(code.toChar())
                            }
                            else -> throw UcpError("Invalid escape character: $esc")
                        }
                    }
                    c.code < 0x20 -> throw UcpError("Unescaped control character in string")
                    else -> sb.append(c)
                }
            }
            throw UcpError("Unterminated JSON string")
        }

        private fun parseLiteral(expected: String, result: Any?): Any? {
            need(src.startsWith(expected, pos), "Invalid JSON literal")
            pos += expected.length
            return result
        }

        private fun parseInteger(): Long {
            val start = pos
            if (src[pos] == '-') pos++
            need(pos < src.length && src[pos] in '0'..'9', "Invalid number")
            if (src[pos] == '0') {
                pos++
            } else {
                while (pos < src.length && src[pos] in '0'..'9') pos++
            }
            if (pos < src.length && (src[pos] == '.' || src[pos] == 'e' || src[pos] == 'E')) {
                throw UcpError("Only integers are allowed; use decimal strings for fractional parameters")
            }
            val raw = src.substring(start, pos)
            val parsed = raw.toLongOrNull() ?: throw UcpError("Integer out of interoperable range")
            need(kotlin.math.abs(parsed) <= MAX_SAFE_INT, "Integer out of interoperable range")
            return parsed
        }
    }

    private val HEX_CHARS = "0123456789abcdef".toCharArray()
}
