package com.omegaui.governorkit.ui.components

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.omegaui.governorkit.R
import com.omegaui.governorkit.core.SynergyMetrics
import com.omegaui.governorkit.ui.theme.GovernorKitTheme
import com.omegaui.governorkit.ui.theme.OmegaBlue
import com.omegaui.governorkit.ui.theme.OmegaCardDark
import com.omegaui.governorkit.ui.theme.OmegaGreen
import com.omegaui.governorkit.ui.theme.OmegaMagenta
import com.omegaui.governorkit.ui.theme.OmegaSilver
import com.omegaui.governorkit.ui.theme.OmegaUmber
import com.omegaui.governorkit.ui.theme.OmegaWhite
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.sin

/**
 * TyRQ Synergy Gauge — proof of useful work with magenta #EA00EA brand marker.
 * Visualizes verified zero-token local work (NOOP gates + local handshakes) vs LLM wakes.
 */
@Composable
fun TyRqSynergyGauge(
    metrics: SynergyMetrics,
    modifier: Modifier = Modifier
) {
    val animatedRatio by animateFloatAsState(
        targetValue = metrics.zeroTokenActionRatio.coerceIn(0f, 1f),
        animationSpec = tween(durationMillis = 550),
        label = "tyrq_ratio"
    )
    val pct = (animatedRatio * 100f).toInt()

    Column(
        modifier = modifier
            .fillMaxWidth()
            .background(OmegaCardDark, RoundedCornerShape(20.dp))
            .border(1.5.dp, OmegaMagenta.copy(alpha = 0.65f), RoundedCornerShape(20.dp))
            .padding(16.dp),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = stringResource(R.string.gauge_title),
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.Bold,
                    color = OmegaWhite
                )
                Text(
                    text = stringResource(R.string.gauge_subtitle),
                    style = MaterialTheme.typography.bodySmall,
                    color = OmegaSilver
                )
            }
            Box(
                modifier = Modifier
                    .background(OmegaMagenta.copy(alpha = 0.18f), RoundedCornerShape(10.dp))
                    .border(1.dp, OmegaMagenta, RoundedCornerShape(10.dp))
                    .padding(horizontal = 10.dp, vertical = 4.dp)
            ) {
                Text(
                    text = "TyRQ",
                    color = OmegaMagenta,
                    fontWeight = FontWeight.ExtraBold,
                    fontSize = 13.sp
                )
            }
        }

        Spacer(modifier = Modifier.height(12.dp))

        Box(
            modifier = Modifier
                .size(210.dp, 130.dp),
            contentAlignment = Alignment.BottomCenter
        ) {
            Canvas(modifier = Modifier.size(200.dp, 120.dp)) {
                val strokeWidth = 18.dp.toPx()
                val arcSize = Size(size.width - strokeWidth, (size.width - strokeWidth))
                val topLeft = Offset(strokeWidth / 2f, strokeWidth / 2f)

                // Track arc (180 degrees)
                drawArc(
                    color = OmegaUmber,
                    startAngle = 180f,
                    sweepAngle = 180f,
                    useCenter = false,
                    topLeft = topLeft,
                    size = arcSize,
                    style = Stroke(width = strokeWidth, cap = StrokeCap.Round)
                )

                // Active synergy sweep (Blue -> Magenta #EA00EA -> Green #4ADE80)
                val sweep = 180f * animatedRatio
                if (sweep > 0.5f) {
                    drawArc(
                        brush = Brush.horizontalGradient(
                            colors = listOf(OmegaBlue, OmegaMagenta, OmegaGreen)
                        ),
                        startAngle = 180f,
                        sweepAngle = sweep,
                        useCenter = false,
                        topLeft = topLeft,
                        size = arcSize,
                        style = Stroke(width = strokeWidth, cap = StrokeCap.Round)
                    )
                }

                // Magenta #EA00EA Brand Marker Indicator dot at current gauge angle
                val angleRad = (180.0 + sweep.toDouble()) * PI / 180.0
                val radius = arcSize.width / 2f
                val cx = topLeft.x + radius + (radius * cos(angleRad)).toFloat()
                val cy = topLeft.y + radius + (radius * sin(angleRad)).toFloat()
                drawCircle(
                    color = OmegaMagenta,
                    radius = 9.dp.toPx(),
                    center = Offset(cx, cy)
                )
                drawCircle(
                    color = OmegaWhite,
                    radius = 4.dp.toPx(),
                    center = Offset(cx, cy)
                )
            }

            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                Text(
                    text = "$pct%",
                    fontSize = 34.sp,
                    fontWeight = FontWeight.ExtraBold,
                    color = OmegaWhite
                )
                Text(
                    text = stringResource(R.string.gauge_zero_token_ratio),
                    style = MaterialTheme.typography.labelMedium,
                    color = OmegaSilver
                )
            }
        }

        Spacer(modifier = Modifier.height(14.dp))

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            MetricPill(
                label = stringResource(R.string.gauge_noops_label),
                value = metrics.noopCount.toString(),
                accent = OmegaGreen,
                modifier = Modifier.weight(1f)
            )
            MetricPill(
                label = stringResource(R.string.gauge_wakes_label),
                value = metrics.wakeCount.toString(),
                accent = OmegaMagenta,
                modifier = Modifier.weight(1f)
            )
            MetricPill(
                label = stringResource(R.string.gauge_local_label),
                value = metrics.localHandshakeCount.toString(),
                accent = OmegaBlue,
                modifier = Modifier.weight(1f)
            )
        }
    }
}

@Composable
private fun MetricPill(
    label: String,
    value: String,
    accent: Color,
    modifier: Modifier = Modifier
) {
    Column(
        modifier = modifier
            .background(OmegaUmber.copy(alpha = 0.65f), RoundedCornerShape(12.dp))
            .border(1.dp, accent.copy(alpha = 0.45f), RoundedCornerShape(12.dp))
            .padding(vertical = 8.dp, horizontal = 6.dp),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        Text(
            text = value,
            fontSize = 20.sp,
            fontWeight = FontWeight.Bold,
            color = accent
        )
        Text(
            text = label,
            fontSize = 11.sp,
            color = OmegaSilver,
            maxLines = 1
        )
    }
}

@Preview(name = "TyRQ Synergy Gauge")
@Composable
private fun TyRqSynergyGaugePreview() {
    GovernorKitTheme {
        TyRqSynergyGauge(
            metrics = SynergyMetrics(
                noopCount = 8,
                wakeCount = 2,
                localHandshakeCount = 1,
                totalGateChecks = 10,
                zeroTokenActionRatio = 0.82f,
                lastBeforeEstimatedTokens = 420,
                lastAfterEstimatedTokens = 48,
                lastReductionPercent = 88.6
            )
        )
    }
}
