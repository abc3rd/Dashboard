package com.omegaui.governorkit

import android.content.Intent
import android.net.Uri
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.runtime.mutableStateOf
import com.omegaui.governorkit.ui.DeepLinkRoute
import com.omegaui.governorkit.ui.GovernorApp
import com.omegaui.governorkit.ui.GovernorTab
import com.omegaui.governorkit.ui.theme.GovernorKitTheme

class MainActivity : ComponentActivity() {

    private val currentDeepLink = mutableStateOf<DeepLinkRoute?>(null)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        currentDeepLink.value = parseDeepLink(intent?.data)
        setContent {
            GovernorKitTheme {
                GovernorApp(deepLinkRoute = currentDeepLink.value)
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        parseDeepLink(intent.data)?.let { currentDeepLink.value = it }
    }

    companion object {
        fun parseDeepLink(uri: Uri?): DeepLinkRoute? {
            if (uri == null) return null
            val targetSegment = when (uri.scheme) {
                "ucpgovernor" -> uri.host?.lowercase() ?: uri.pathSegments.firstOrNull()?.lowercase()
                "https", "http" -> uri.pathSegments.firstOrNull()?.lowercase()
                else -> null
            } ?: return null

            val tab = when (targetSegment) {
                "gate" -> GovernorTab.GATE
                "ledger" -> GovernorTab.LEDGER
                "report" -> GovernorTab.REPORT
                "play" -> GovernorTab.PLAY
                else -> GovernorTab.GATE
            }
            val code = uri.getQueryParameter("code")
            return DeepLinkRoute(tab = tab, rawUri = uri.toString(), gateCode = code)
        }
    }
}
