package com.smartclass.lms.presentation.common

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.ui.res.painterResource
import com.smartclass.lms.R
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.scale
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/**
 * Clean Duolingo / Instagram style cold-start launch screen:
 * crisp spring pop of the Google Classroom green & gold chalkboard emblem,
 * smooth wordmark reveal, and effortless crossfade into the app.
 */
@Composable
fun SplashIntroScreen(onFinished: () -> Unit) {
    val logoScale = remember { Animatable(0.55f) }
    val logoAlpha = remember { Animatable(0f) }
    val ringExpand = remember { Animatable(0.75f) }
    val ringAlpha = remember { Animatable(0.35f) }
    val titleAlpha = remember { Animatable(0f) }
    val titleOffsetY = remember { Animatable(18f) }

    LaunchedEffect(Unit) {
        launch { logoAlpha.animateTo(1f, tween(240)) }
        launch {
            logoScale.animateTo(
                1f,
                spring(
                    dampingRatio = Spring.DampingRatioMediumBouncy,
                    stiffness = Spring.StiffnessMediumLow
                )
            )
        }
        launch { ringExpand.animateTo(1.35f, tween(650, easing = FastOutSlowInEasing)) }
        launch { ringAlpha.animateTo(0f, tween(650, easing = FastOutSlowInEasing)) }
        delay(170)
        launch { titleAlpha.animateTo(1f, tween(280, easing = FastOutSlowInEasing)) }
        launch { titleOffsetY.animateTo(0f, tween(280, easing = FastOutSlowInEasing)) }
        delay(820)
        onFinished()
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
            .systemBarsPadding(),
        contentAlignment = Alignment.Center
    ) {
        Canvas(modifier = Modifier.fillMaxSize()) {
            val c = Offset(size.width / 2f, size.height * 0.46f)
            drawCircle(
                color = Color(0xFF1A73E8).copy(alpha = ringAlpha.value),
                radius = 74.dp.toPx() * ringExpand.value,
                center = c
            )
        }

        Column(
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.Center,
            modifier = Modifier
                .padding(bottom = 32.dp)
                .padding(horizontal = 32.dp)
        ) {
            Surface(
                modifier = Modifier
                    .size(96.dp)
                    .scale(logoScale.value)
                    .alpha(logoAlpha.value),
                shape = RoundedCornerShape(24.dp),
                color = Color(0xFF1E293B),
                shadowElevation = 14.dp
            ) {
                Image(
                    painter = painterResource(id = R.drawable.ic_launcher_foreground),
                    contentDescription = "SmartClass",
                    modifier = Modifier.fillMaxSize().scale(1.32f)
                )
            }

            Spacer(Modifier.height(20.dp))

            Text(
                text = buildAnnotatedString {
                    withStyle(SpanStyle(color = MaterialTheme.colorScheme.onBackground, fontWeight = FontWeight.Bold)) {
                        append("Smart")
                    }
                    withStyle(SpanStyle(color = MaterialTheme.colorScheme.primary, fontWeight = FontWeight.Normal)) {
                        append("Class")
                    }
                },
                fontSize = 30.sp,
                letterSpacing = (-0.4).sp,
                modifier = Modifier
                    .offset(y = titleOffsetY.value.dp)
                    .alpha(titleAlpha.value)
            )
        }

        Text(
            text = "Workspace for Education",
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.labelMedium,
            modifier = Modifier
                .align(Alignment.BottomCenter)
                .padding(bottom = 32.dp)
                .alpha(titleAlpha.value)
        )
    }
}
