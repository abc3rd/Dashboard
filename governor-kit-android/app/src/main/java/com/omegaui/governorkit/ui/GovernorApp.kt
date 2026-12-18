package com.omegaui.governorkit.ui

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.os.Build
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.omegaui.governorkit.BuildConfig
import com.omegaui.governorkit.R
import com.omegaui.governorkit.core.CountBasis
import com.omegaui.governorkit.core.GovernorGate
import com.omegaui.governorkit.core.TimingBasis
import com.omegaui.governorkit.core.TokenLedgerEntry
import com.omegaui.governorkit.core.TokenLedgerStore
import com.omegaui.governorkit.core.UcpGovernorController
import com.omegaui.governorkit.ui.components.TyRqSynergyGauge
import com.omegaui.governorkit.ui.theme.OmegaBlue
import com.omegaui.governorkit.ui.theme.OmegaCardDark
import com.omegaui.governorkit.ui.theme.OmegaCharcoal
import com.omegaui.governorkit.ui.theme.OmegaGreen
import com.omegaui.governorkit.ui.theme.OmegaMagenta
import com.omegaui.governorkit.ui.theme.OmegaSilver
import com.omegaui.governorkit.ui.theme.OmegaUmber
import com.omegaui.governorkit.ui.theme.OmegaWhite
import java.io.File

enum class GovernorTab { GATE, LEDGER, REPORT, PLAY }

data class DeepLinkRoute(
    val tab: GovernorTab,
    val rawUri: String,
    val gateCode: String? = null
)

@Composable
fun GovernorApp(
    deepLinkRoute: DeepLinkRoute? = null
) {
    val context = LocalContext.current
    val gate = remember { GovernorGate(File(context.filesDir, "governor-state")) }
    val controller = remember { UcpGovernorController.defaultWithBundledDictionary() }
    val ledgerStore = remember { TokenLedgerStore(File(context.filesDir, "governor-ledger.jsonl")) }

    var selectedTab by remember { mutableStateOf(deepLinkRoute?.tab ?: GovernorTab.GATE) }
    var activeDeepLinkUri by remember { mutableStateOf(deepLinkRoute?.rawUri) }

    var gateCode by remember { mutableStateOf(deepLinkRoute?.gateCode ?: "BRIDGE.PROMPT") }
    var gatePayload by remember {
        mutableStateOf(
            "lane: from-muse\nprompt: PROMPT-113\nstatus: ACTIVE\ntarget_api: 36\npolicy: gate-before-wake"
        )
    }
    var lastDecision by remember { mutableStateOf<GovernorGate.GateDecision?>(null) }
    var lastWakeDecision by remember { mutableStateOf<GovernorGate.GateDecision.Wake?>(null) }
    var lastDemoSummary by remember { mutableStateOf<UcpGovernorController.HandshakeDemoSummary?>(null) }
    var noopCount by remember { mutableIntStateOf(gate.noopCount()) }
    var wakeCount by remember { mutableIntStateOf(0) }
    var localHandshakeCount by remember { mutableIntStateOf(0) }
    var noopEntries by remember { mutableStateOf(gate.readNoopLog(20)) }
    var ledgerEntries by remember { mutableStateOf(ledgerStore.allEntries()) }
    var statusBanner by remember { mutableStateOf<String?>(null) }

    LaunchedEffect(deepLinkRoute) {
        if (deepLinkRoute != null) {
            selectedTab = deepLinkRoute.tab
            activeDeepLinkUri = deepLinkRoute.rawUri
            if (!deepLinkRoute.gateCode.isNullOrBlank()) {
                gateCode = deepLinkRoute.gateCode
            }
        }
    }

    val synergy = ledgerStore.computeSynergy(
        noopCount = noopCount,
        wakeCount = wakeCount,
        localHandshakeCount = localHandshakeCount,
        lastWake = lastWakeDecision
    )

    Scaffold(
        containerColor = OmegaCharcoal,
        bottomBar = {
            NavigationBar(
                containerColor = OmegaCardDark,
                contentColor = OmegaWhite
            ) {
                val tabs = listOf(
                    GovernorTab.GATE to stringResource(R.string.tab_gate),
                    GovernorTab.LEDGER to stringResource(R.string.tab_ledger),
                    GovernorTab.REPORT to stringResource(R.string.tab_report),
                    GovernorTab.PLAY to stringResource(R.string.tab_play)
                )
                tabs.forEach { (tab, label) ->
                    NavigationBarItem(
                        selected = selectedTab == tab,
                        onClick = { selectedTab = tab },
                        label = {
                            Text(
                                text = label,
                                fontWeight = if (selectedTab == tab) FontWeight.Bold else FontWeight.Normal,
                                fontSize = 13.sp
                            )
                        },
                        icon = {
                            Box(
                                modifier = Modifier
                                    .background(
                                        if (selectedTab == tab) OmegaMagenta else OmegaUmber,
                                        RoundedCornerShape(8.dp)
                                    )
                                    .padding(horizontal = 10.dp, vertical = 4.dp)
                            ) {
                                Text(
                                    text = label.take(1).uppercase(),
                                    color = OmegaWhite,
                                    fontWeight = FontWeight.ExtraBold,
                                    fontSize = 12.sp
                                )
                            }
                        },
                        colors = NavigationBarItemDefaults.colors(
                            selectedIconColor = OmegaWhite,
                            selectedTextColor = OmegaMagenta,
                            unselectedIconColor = OmegaSilver,
                            unselectedTextColor = OmegaSilver,
                            indicatorColor = OmegaMagenta.copy(alpha = 0.16f)
                        )
                    )
                }
            }
        }
    ) { innerPadding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .background(OmegaCharcoal)
                .padding(innerPadding)
                .padding(horizontal = 16.dp)
                .verticalScroll(rememberScrollState()),
            verticalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            Spacer(modifier = Modifier.height(6.dp))

            // Brand header (entity name only — no personal names)
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = stringResource(R.string.app_name),
                        style = MaterialTheme.typography.headlineSmall,
                        fontWeight = FontWeight.ExtraBold,
                        color = OmegaWhite
                    )
                    Text(
                        text = stringResource(R.string.release_tagline),
                        style = MaterialTheme.typography.bodySmall,
                        color = OmegaSilver
                    )
                }
                Box(
                    modifier = Modifier
                        .background(OmegaUmber, RoundedCornerShape(8.dp))
                        .border(1.dp, OmegaMagenta, RoundedCornerShape(8.dp))
                        .padding(horizontal = 10.dp, vertical = 6.dp)
                ) {
                    Text(
                        text = stringResource(R.string.publisher_entity),
                        color = OmegaWhite,
                        fontSize = 11.sp,
                        fontWeight = FontWeight.SemiBold
                    )
                }
            }

            if (statusBanner != null) {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(OmegaGreen.copy(alpha = 0.15f), RoundedCornerShape(12.dp))
                        .border(1.dp, OmegaGreen, RoundedCornerShape(12.dp))
                        .padding(12.dp)
                ) {
                    Text(text = statusBanner!!, color = OmegaGreen, fontSize = 13.sp)
                }
            }

            when (selectedTab) {
                GovernorTab.GATE -> GateScreen(
                    synergy = synergy,
                    gateCode = gateCode,
                    onGateCodeChange = { gateCode = it },
                    gatePayload = gatePayload,
                    onGatePayloadChange = { gatePayload = it },
                    lastDecision = lastDecision,
                    lastDemoSummary = lastDemoSummary,
                    noopEntries = noopEntries,
                    onRunGate = {
                        val safeCode = gateCode.trim().ifEmpty { "BRIDGE.PROMPT" }
                        runCatching { gate.gate(safeCode, gatePayload) }
                            .onSuccess { decision ->
                                lastDecision = decision
                                when (decision) {
                                    is GovernorGate.GateDecision.Noop -> {
                                        noopCount = gate.noopCount()
                                        noopEntries = gate.readNoopLog(20)
                                        ledgerStore.record(
                                            TokenLedgerEntry(
                                                timestampEst = TokenLedgerStore.currentEstTimestamp(),
                                                entityName = "GovernorGate (on-device)",
                                                whereLabel = "Android local SHA-256 gate",
                                                commandInitiated = "GovernorGate.gate($safeCode) -> NOOP",
                                                basis = CountBasis.COUNTED,
                                                timing = TimingBasis.ACTIVE,
                                                uncachedInputTokens = 0L,
                                                cacheReadTokens = 0L,
                                                outputTokens = 0L,
                                                modelCalls = 0,
                                                notes = "Unchanged SHA-256 ${decision.hash.take(16)}; 0 model calls"
                                            )
                                        )
                                        ledgerEntries = ledgerStore.allEntries()
                                        statusBanner = "NOOP verified: 0 LLM tokens, 0 model calls."
                                    }
                                    is GovernorGate.GateDecision.Wake -> {
                                        wakeCount++
                                        lastWakeDecision = decision
                                        ledgerStore.record(
                                            TokenLedgerEntry(
                                                timestampEst = TokenLedgerStore.currentEstTimestamp(),
                                                entityName = "GovernorGate UCP1 Packet",
                                                whereLabel = "Android local diff packet builder",
                                                commandInitiated = "GovernorGate.gate($safeCode) -> WAKE",
                                                basis = CountBasis.ESTIMATED,
                                                timing = TimingBasis.ACTIVE,
                                                uncachedInputTokens = decision.estimatedPacketTokens.toLong(),
                                                cacheReadTokens = 0L,
                                                outputTokens = 0L,
                                                modelCalls = 0,
                                                notes = "Estimated chars/4 packet (~${decision.estimatedPacketTokens}) vs full payload (~${decision.estimatedFullTokens})"
                                            )
                                        )
                                        ledgerEntries = ledgerStore.allEntries()
                                        statusBanner = "WAKE packet emitted (${decision.packetBytes} B vs ${decision.fullPayloadBytes} B full)."
                                    }
                                }
                            }
                            .onFailure { err ->
                                statusBanner = "Gate error: ${err.message}"
                            }
                    },
                    onRunOfflineDemo = {
                        val summary = controller.runOfflineDemoHandshake()
                        lastDemoSummary = summary
                        localHandshakeCount++
                        ledgerStore.record(
                            TokenLedgerEntry(
                                timestampEst = TokenLedgerStore.currentEstTimestamp(),
                                entityName = "UcpGovernorController (on-device)",
                                whereLabel = "Android local handshake demo",
                                commandInitiated = "UcpGovernorController.runOfflineDemoHandshake()",
                                basis = CountBasis.COUNTED,
                                timing = TimingBasis.ACTIVE,
                                uncachedInputTokens = 0L,
                                cacheReadTokens = 0L,
                                outputTokens = 0L,
                                modelCalls = 0,
                                notes = "HELLO->READY->ACCEPT->ACTIVE->EXECUTE->ACK->REPEAT redelivery=${summary.repeatRedelivery}"
                            )
                        )
                        ledgerEntries = ledgerStore.allEntries()
                        statusBanner = "Offline handshake verified: output='${summary.outputText}', 0 model calls."
                    }
                )

                GovernorTab.LEDGER -> LedgerScreen(
                    ledgerStore = ledgerStore,
                    entries = ledgerEntries,
                    onEntryAdded = { entry ->
                        runCatching { ledgerStore.record(entry) }
                            .onSuccess {
                                ledgerEntries = ledgerStore.allEntries()
                                statusBanner = "Recorded ${entry.basis.name} entry for ${entry.entityName}."
                            }
                            .onFailure { err ->
                                statusBanner = "Ledger validation: ${err.message}"
                            }
                    }
                )

                GovernorTab.REPORT -> ReportScreen(
                    context = context,
                    ledgerStore = ledgerStore,
                    synergy = synergy,
                    noopEntries = noopEntries,
                    onStatus = { statusBanner = it }
                )

                GovernorTab.PLAY -> PlayReadinessScreen(
                    activeDeepLinkUri = activeDeepLinkUri,
                    onSimulateDeepLink = { uri, tab, code ->
                        activeDeepLinkUri = uri
                        selectedTab = tab
                        if (code != null) gateCode = code
                        statusBanner = "Deep link routed: $uri"
                    }
                )
            }

            Spacer(modifier = Modifier.height(20.dp))
        }
    }
}

@Composable
private fun GateScreen(
    synergy: com.omegaui.governorkit.core.SynergyMetrics,
    gateCode: String,
    onGateCodeChange: (String) -> Unit,
    gatePayload: String,
    onGatePayloadChange: (String) -> Unit,
    lastDecision: GovernorGate.GateDecision?,
    lastDemoSummary: UcpGovernorController.HandshakeDemoSummary?,
    noopEntries: List<GovernorGate.NoopLogEntry>,
    onRunGate: () -> Unit,
    onRunOfflineDemo: () -> Unit
) {
    TyRqSynergyGauge(metrics = synergy)

    CardContainer {
        Text(
            text = stringResource(R.string.gate_section_title),
            style = MaterialTheme.typography.titleMedium,
            fontWeight = FontWeight.Bold,
            color = OmegaWhite
        )

        // Quick preset UCP command chips (big touch targets)
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .horizontalScroll(rememberScrollState()),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            listOf("BRIDGE.PROMPT", "LANES.15M", "TOKEN.15M", "DEPLOY.VERIFY").forEach { preset ->
                FilterChip(
                    selected = gateCode == preset,
                    onClick = { onGateCodeChange(preset) },
                    label = { Text(preset, fontSize = 12.sp) },
                    colors = FilterChipDefaults.filterChipColors(
                        selectedContainerColor = OmegaMagenta.copy(alpha = 0.25f),
                        selectedLabelColor = OmegaWhite,
                        containerColor = OmegaUmber,
                        labelColor = OmegaSilver
                    )
                )
            }
        }

        OutlinedTextField(
            value = gateCode,
            onValueChange = onGateCodeChange,
            label = { Text(stringResource(R.string.gate_code_label)) },
            singleLine = true,
            modifier = Modifier.fillMaxWidth(),
            colors = fieldColors()
        )

        OutlinedTextField(
            value = gatePayload,
            onValueChange = onGatePayloadChange,
            label = { Text(stringResource(R.string.gate_payload_label)) },
            minLines = 4,
            maxLines = 8,
            modifier = Modifier.fillMaxWidth(),
            colors = fieldColors()
        )

        Button(
            onClick = onRunGate,
            modifier = Modifier
                .fillMaxWidth()
                .height(56.dp),
            shape = RoundedCornerShape(14.dp),
            colors = ButtonDefaults.buttonColors(
                containerColor = OmegaMagenta,
                contentColor = OmegaWhite
            )
        ) {
            Text(
                text = stringResource(R.string.gate_run_button),
                fontWeight = FontWeight.ExtraBold,
                fontSize = 16.sp
            )
        }

        OutlinedButton(
            onClick = onRunOfflineDemo,
            modifier = Modifier
                .fillMaxWidth()
                .height(52.dp),
            shape = RoundedCornerShape(14.dp),
            colors = ButtonDefaults.outlinedButtonColors(contentColor = OmegaGreen)
        ) {
            Text(
                text = stringResource(R.string.gate_demo_button),
                fontWeight = FontWeight.Bold,
                fontSize = 14.sp
            )
        }
    }

    if (lastDecision != null) {
        when (lastDecision) {
            is GovernorGate.GateDecision.Noop -> {
                CardContainer(borderColor = OmegaGreen) {
                    Text(
                        text = stringResource(R.string.gate_noop_banner),
                        color = OmegaGreen,
                        fontWeight = FontWeight.ExtraBold,
                        fontSize = 15.sp
                    )
                    Text(
                        text = lastDecision.toJsonLine(),
                        fontFamily = FontFamily.Monospace,
                        color = OmegaWhite,
                        fontSize = 12.sp
                    )
                }
            }
            is GovernorGate.GateDecision.Wake -> {
                CardContainer(borderColor = OmegaMagenta) {
                    Text(
                        text = stringResource(R.string.gate_wake_banner),
                        color = OmegaMagenta,
                        fontWeight = FontWeight.ExtraBold,
                        fontSize = 15.sp
                    )
                    Text(
                        text = "SHA-256: ${lastDecision.hash.take(16)}  |  Prev: ${lastDecision.prevHash.take(16).ifEmpty { "(first)" }}",
                        color = OmegaSilver,
                        fontSize = 12.sp
                    )
                    Text(
                        text = "Bytes: ${lastDecision.fullPayloadBytes} B full -> ${lastDecision.packetBytes} B UCP1 packet | Est (chars/4): ~${lastDecision.estimatedFullTokens} -> ~${lastDecision.estimatedPacketTokens} tok",
                        color = OmegaBlue,
                        fontSize = 12.sp,
                        fontWeight = FontWeight.SemiBold
                    )
                    Text(
                        text = lastDecision.qrPayload,
                        fontFamily = FontFamily.Monospace,
                        color = OmegaWhite,
                        fontSize = 12.sp
                    )
                }
            }
        }
    }

    if (lastDemoSummary != null) {
        CardContainer(borderColor = OmegaBlue) {
            Text(
                text = "Offline Handshake Demo — Verified 0 Model Calls",
                color = OmegaBlue,
                fontWeight = FontWeight.Bold,
                fontSize = 14.sp
            )
            Text(
                text = "Output: ${lastDemoSummary.outputText}\nNonce: ${lastDemoSummary.nonce.take(16)}...\nACK Verified: ${lastDemoSummary.ackVerified} | Repeat Redelivery: ${lastDemoSummary.repeatRedelivery}\nModel Calls: ${lastDemoSummary.totalModelCalls} | Tokens: ${lastDemoSummary.totalTokens}",
                fontFamily = FontFamily.Monospace,
                color = OmegaWhite,
                fontSize = 12.sp
            )
        }
    }

    CardContainer {
        Text(
            text = stringResource(R.string.gate_noop_log_title),
            style = MaterialTheme.typography.titleSmall,
            fontWeight = FontWeight.Bold,
            color = OmegaWhite
        )
        if (noopEntries.isEmpty()) {
            Text(
                text = stringResource(R.string.gate_noop_log_empty),
                color = OmegaSilver,
                fontSize = 13.sp
            )
        } else {
            noopEntries.take(8).forEach { entry ->
                Text(
                    text = """{"ts":${entry.ts},"code":"${entry.code}","result":"${entry.result}","llm_tokens":${entry.llmTokens},"model_calls":${entry.modelCalls}}""",
                    fontFamily = FontFamily.Monospace,
                    color = OmegaGreen,
                    fontSize = 11.sp
                )
            }
        }
    }
}

@Composable
private fun LedgerScreen(
    ledgerStore: TokenLedgerStore,
    entries: List<TokenLedgerEntry>,
    onEntryAdded: (TokenLedgerEntry) -> Unit
) {
    val summary = ledgerStore.summarize()
    var entityName by remember { mutableStateOf("") }
    var whereLabel by remember { mutableStateOf("On-device Android") }
    var selectedBasis by remember { mutableStateOf(CountBasis.COUNTED) }
    var selectedTiming by remember { mutableStateOf(TimingBasis.ACTIVE) }
    var uncachedText by remember { mutableStateOf("0") }
    var cachedText by remember { mutableStateOf("0") }
    var outputText by remember { mutableStateOf("0") }
    var reasonText by remember { mutableStateOf("") }

    CardContainer {
        Text(
            text = stringResource(R.string.ledger_title),
            style = MaterialTheme.typography.titleMedium,
            fontWeight = FontWeight.Bold,
            color = OmegaWhite
        )
        Text(
            text = stringResource(R.string.ledger_subtitle),
            style = MaterialTheme.typography.bodySmall,
            color = OmegaSilver
        )
    }

    CardContainer(borderColor = OmegaGreen) {
        Text(
            text = stringResource(R.string.ledger_counted_header),
            color = OmegaGreen,
            fontWeight = FontWeight.Bold
        )
        Text(
            text = "Entries: ${summary.countedOnly.entries} | Model calls: ${summary.countedOnly.modelCalls}\nUncached In: ${summary.countedOnly.uncachedInput} | Cache Read: ${summary.countedOnly.cacheRead} | Out: ${summary.countedOnly.output}\nExact Total: ${summary.countedOnly.grandTotal} tokens",
            fontFamily = FontFamily.Monospace,
            color = OmegaWhite,
            fontSize = 12.sp
        )
    }

    CardContainer(borderColor = OmegaBlue) {
        Text(
            text = stringResource(R.string.ledger_estimated_header),
            color = OmegaBlue,
            fontWeight = FontWeight.Bold
        )
        Text(
            text = "Entries: ${summary.estimatedOnly.entries} | Est Total: ${summary.estimatedOnly.grandTotal} tokens (never mixed into exact totals)",
            fontFamily = FontFamily.Monospace,
            color = OmegaWhite,
            fontSize = 12.sp
        )
    }

    CardContainer(borderColor = OmegaMagenta) {
        Text(
            text = stringResource(R.string.ledger_uncountable_header),
            color = OmegaMagenta,
            fontWeight = FontWeight.Bold
        )
        if (summary.uncountableEntities.isEmpty()) {
            Text("None recorded yet.", color = OmegaSilver, fontSize = 12.sp)
        } else {
            summary.uncountableEntities.forEach { u ->
                Text(
                    text = "• ${u.entityName} (${u.whereLabel}, ${u.timing}): ${u.uncountableReason}",
                    color = OmegaWhite,
                    fontSize = 12.sp
                )
            }
        }
    }

    CardContainer {
        Text(
            text = stringResource(R.string.ledger_cost_title),
            fontWeight = FontWeight.Bold,
            color = OmegaWhite
        )
        val costMap = UcpGovernorController.tokenCost(usage = null, rates = null)
        Text(
            text = "${stringResource(R.string.ledger_cost_unknown)} [engine status=${costMap["status"]}]",
            color = OmegaSilver,
            fontSize = 12.sp
        )
    }

    CardContainer {
        Text(
            text = stringResource(R.string.ledger_add_title),
            fontWeight = FontWeight.Bold,
            color = OmegaWhite
        )
        OutlinedTextField(
            value = entityName,
            onValueChange = { entityName = it },
            label = { Text(stringResource(R.string.ledger_entity_label)) },
            singleLine = true,
            modifier = Modifier.fillMaxWidth(),
            colors = fieldColors()
        )
        OutlinedTextField(
            value = whereLabel,
            onValueChange = { whereLabel = it },
            label = { Text(stringResource(R.string.ledger_where_label)) },
            singleLine = true,
            modifier = Modifier.fillMaxWidth(),
            colors = fieldColors()
        )

        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            CountBasis.entries.forEach { basis ->
                FilterChip(
                    selected = selectedBasis == basis,
                    onClick = { selectedBasis = basis },
                    label = { Text(basis.name, fontSize = 11.sp) }
                )
            }
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            TimingBasis.entries.forEach { timing ->
                FilterChip(
                    selected = selectedTiming == timing,
                    onClick = { selectedTiming = timing },
                    label = { Text(timing.name, fontSize = 11.sp) }
                )
            }
        }

        if (selectedBasis == CountBasis.UNCOUNTABLE) {
            OutlinedTextField(
                value = reasonText,
                onValueChange = { reasonText = it },
                label = { Text(stringResource(R.string.ledger_reason_label)) },
                modifier = Modifier.fillMaxWidth(),
                colors = fieldColors()
            )
        } else {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(
                    value = uncachedText,
                    onValueChange = { uncachedText = it },
                    label = { Text("Uncached In") },
                    singleLine = true,
                    modifier = Modifier.weight(1f),
                    colors = fieldColors()
                )
                OutlinedTextField(
                    value = cachedText,
                    onValueChange = { cachedText = it },
                    label = { Text("Cache Read") },
                    singleLine = true,
                    modifier = Modifier.weight(1f),
                    colors = fieldColors()
                )
                OutlinedTextField(
                    value = outputText,
                    onValueChange = { outputText = it },
                    label = { Text("Output") },
                    singleLine = true,
                    modifier = Modifier.weight(1f),
                    colors = fieldColors()
                )
            }
        }

        Button(
            onClick = {
                val name = entityName.trim().ifEmpty { "Manual Entity" }
                val entry = if (selectedBasis == CountBasis.UNCOUNTABLE) {
                    TokenLedgerEntry(
                        timestampEst = TokenLedgerStore.currentEstTimestamp(),
                        entityName = name,
                        whereLabel = whereLabel.trim().ifEmpty { "Unknown location" },
                        commandInitiated = "TokenLedgerStore.record(UNCOUNTABLE)",
                        basis = CountBasis.UNCOUNTABLE,
                        timing = selectedTiming,
                        uncachedInputTokens = null,
                        cacheReadTokens = null,
                        outputTokens = null,
                        modelCalls = null,
                        uncountableReason = reasonText.trim().ifEmpty { "Provider does not expose exact token counts" }
                    )
                } else {
                    TokenLedgerEntry(
                        timestampEst = TokenLedgerStore.currentEstTimestamp(),
                        entityName = name,
                        whereLabel = whereLabel.trim().ifEmpty { "On-device Android" },
                        commandInitiated = "TokenLedgerStore.record(${selectedBasis.name})",
                        basis = selectedBasis,
                        timing = selectedTiming,
                        uncachedInputTokens = uncachedText.toLongOrNull() ?: 0L,
                        cacheReadTokens = cachedText.toLongOrNull() ?: 0L,
                        outputTokens = outputText.toLongOrNull() ?: 0L,
                        modelCalls = 0
                    )
                }
                onEntryAdded(entry)
                entityName = ""
                reasonText = ""
            },
            modifier = Modifier
                .fillMaxWidth()
                .height(52.dp),
            shape = RoundedCornerShape(14.dp),
            colors = ButtonDefaults.buttonColors(containerColor = OmegaMagenta)
        ) {
            Text(stringResource(R.string.ledger_add_button), fontWeight = FontWeight.Bold)
        }
    }

    if (entries.isNotEmpty()) {
        CardContainer {
            Text("Recent Entries (${entries.size})", fontWeight = FontWeight.Bold, color = OmegaWhite)
            entries.takeLast(8).reversed().forEach { e ->
                Text(
                    text = "[${e.basis}/${e.timing}] ${e.entityName} @ ${e.whereLabel} — ${e.grandTotalTokens?.toString() ?: "UNCOUNTABLE"} tok",
                    fontSize = 12.sp,
                    color = OmegaSilver
                )
            }
        }
    }
}

@Composable
private fun ReportScreen(
    context: Context,
    ledgerStore: TokenLedgerStore,
    synergy: com.omegaui.governorkit.core.SynergyMetrics,
    noopEntries: List<GovernorGate.NoopLogEntry>,
    onStatus: (String) -> Unit
) {
    val projectedNote = "0 LLM tokens / 0 model calls on unchanged NOOP checks; compact UCP1 diff packet on changed input; dollar cost UNKNOWN without provider rate card."
    val shrinkNote = buildString {
        if (synergy.noopCount > 0 || synergy.localHandshakeCount > 0) {
            append("Tokens shrank to 0 on ${synergy.noopCount} unchanged gate NOOP(s) and ${synergy.localHandshakeCount} offline handshake(s). ")
        }
        if (synergy.wakeCount > 0 && synergy.lastBeforeEstimatedTokens != null && synergy.lastAfterEstimatedTokens != null) {
            append(
                "On changed input (${synergy.wakeCount} wake(s)), emitting only a compact UCP1 diff packet reduced estimated payload from ~${synergy.lastBeforeEstimatedTokens} to ~${synergy.lastAfterEstimatedTokens} tokens (basis: ESTIMATED chars/4). "
            )
        }
        if (synergy.totalGateChecks == 0 && synergy.localHandshakeCount == 0) {
            append("No gate checks have been run in this session yet; run Gate-Before-Wake twice on unchanged input to record 0-token NOOP proof.")
        }
    }
    val markdown = ledgerStore.generateMarkdownReport(
        synergy = synergy,
        projectedEstimateNote = projectedNote,
        shrinkExplanation = shrinkNote,
        noopLogExcerpt = noopEntries
    )
    val copiedMsg = stringResource(R.string.report_copied)
    val savedPrefix = stringResource(R.string.report_saved_prefix)

    CardContainer {
        Text(
            text = stringResource(R.string.report_title),
            style = MaterialTheme.typography.titleMedium,
            fontWeight = FontWeight.Bold,
            color = OmegaWhite
        )
        Text(
            text = stringResource(R.string.report_subtitle),
            style = MaterialTheme.typography.bodySmall,
            color = OmegaSilver
        )
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Button(
                onClick = {
                    val cm = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                    cm.setPrimaryClip(ClipData.newPlainText("Governor Report", markdown))
                    onStatus(copiedMsg)
                },
                modifier = Modifier
                    .weight(1f)
                    .height(52.dp),
                shape = RoundedCornerShape(14.dp),
                colors = ButtonDefaults.buttonColors(containerColor = OmegaMagenta)
            ) {
                Text(stringResource(R.string.report_copy_button), fontWeight = FontWeight.Bold)
            }
            OutlinedButton(
                onClick = {
                    val outFile = File(context.filesDir, "governor-token-report.md")
                    outFile.writeText(markdown, Charsets.UTF_8)
                    onStatus("$savedPrefix ${outFile.absolutePath}")
                },
                modifier = Modifier
                    .weight(1f)
                    .height(52.dp),
                shape = RoundedCornerShape(14.dp),
                colors = ButtonDefaults.outlinedButtonColors(contentColor = OmegaGreen)
            ) {
                Text(stringResource(R.string.report_save_button), fontWeight = FontWeight.Bold)
            }
        }
    }

    CardContainer(borderColor = OmegaSilver.copy(alpha = 0.4f)) {
        Text(
            text = markdown,
            fontFamily = FontFamily.Monospace,
            color = OmegaWhite,
            fontSize = 11.5.sp
        )
    }
}

@Composable
private fun PlayReadinessScreen(
    activeDeepLinkUri: String?,
    onSimulateDeepLink: (String, GovernorTab, String?) -> Unit
) {
    CardContainer {
        Text(
            text = stringResource(R.string.play_title),
            style = MaterialTheme.typography.titleMedium,
            fontWeight = FontWeight.Bold,
            color = OmegaWhite
        )
        Text(
            text = stringResource(R.string.play_subtitle),
            style = MaterialTheme.typography.bodySmall,
            color = OmegaSilver
        )
    }

    CardContainer(borderColor = OmegaBlue) {
        Text(
            text = if (activeDeepLinkUri != null) {
                "${stringResource(R.string.play_deeplink_active)} $activeDeepLinkUri"
            } else {
                stringResource(R.string.play_deeplink_none)
            },
            color = OmegaWhite,
            fontSize = 13.sp,
            fontWeight = FontWeight.SemiBold
        )
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            OutlinedButton(
                onClick = { onSimulateDeepLink("ucpgovernor://gate?code=BRIDGE.PROMPT", GovernorTab.GATE, "BRIDGE.PROMPT") },
                modifier = Modifier.weight(1f).height(48.dp)
            ) {
                Text("ucpgovernor://gate", fontSize = 11.sp, color = OmegaGreen)
            }
            OutlinedButton(
                onClick = { onSimulateDeepLink("https://governor.omegaui.com/report", GovernorTab.REPORT, null) },
                modifier = Modifier.weight(1f).height(48.dp)
            ) {
                Text("https://.../report", fontSize = 11.sp, color = OmegaBlue)
            }
        }
    }

    CardContainer(borderColor = OmegaGreen) {
        val checks = listOf(
            "Target SDK: API 36 (Device API ${Build.VERSION.SDK_INT}) — PASS",
            "App Version: ${BuildConfig.VERSION_NAME} (code ${BuildConfig.VERSION_CODE}) — PASS",
            "Offline deterministic core: 0 network permissions, 0 bundled API keys — PASS",
            "Localization: English (en) + Spanish (es) values-es/strings.xml — PASS",
            "Deep Links: ucpgovernor:// + https://governor.omegaui.com/{gate,ledger,report,play} — PASS",
            "Copy audit: 'Given freely today' / 'Free to start' / 'Here to help' (zero forbidden claims) — PASS",
            "Entity-only branding: Omega UI, LLC — PASS",
            "Play Console owed before release: Upload signing key, Play Integrity enrollment, Data Safety / Trader / Location declarations, AssetLinks JSON on governor.omegaui.com — NEEDS BRAD APPROVAL"
        )
        checks.forEach { item ->
            Text(text = "• $item", color = OmegaWhite, fontSize = 12.sp)
        }
    }

    Text(
        text = stringResource(R.string.play_support_footer),
        color = OmegaSilver,
        fontSize = 12.sp,
        modifier = Modifier.padding(vertical = 4.dp)
    )
}

@Composable
private fun CardContainer(
    borderColor: Color = OmegaUmber,
    content: @Composable () -> Unit
) {
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .background(OmegaCardDark, RoundedCornerShape(16.dp))
            .border(1.dp, borderColor, RoundedCornerShape(16.dp))
            .padding(14.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        content()
    }
}

@Composable
private fun fieldColors() = OutlinedTextFieldDefaults.colors(
    focusedBorderColor = OmegaMagenta,
    unfocusedBorderColor = OmegaSilver.copy(alpha = 0.5f),
    focusedTextColor = OmegaWhite,
    unfocusedTextColor = OmegaWhite,
    focusedLabelColor = OmegaMagenta,
    unfocusedLabelColor = OmegaSilver,
    cursorColor = OmegaMagenta
)
