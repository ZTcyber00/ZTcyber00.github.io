package com.ofp.muzik

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.ContentScale
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import coil3.compose.AsyncImage
import com.ofp.muzik.core.theme.OfpTheme
import com.ofp.muzik.core.ui.MainScreen
import com.ofp.muzik.core.ui.MainViewModel
import com.ofp.muzik.core.ui.MoodGateState
import com.ofp.muzik.core.ui.UsernameGateState
import com.ofp.muzik.presentation.onboarding.ModeSelectionRoute
import com.ofp.muzik.presentation.onboarding.UsernameSetupRoute
import dagger.hilt.android.AndroidEntryPoint

@AndroidEntryPoint
class MainActivity : ComponentActivity() {

    override fun onCreate(savedInstanceState: Bundle?) {
        val splashScreen = installSplashScreen()
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        // The native splash (themes.xml's Theme.Ofp.Splash) covers the moment before Compose has
        // anything to draw; keeping it up through the username-gate's own brief DataStore read
        // means the app never shows a blank frame in between the two.
        var keepSplashOnScreen = true
        splashScreen.setKeepOnScreenCondition { keepSplashOnScreen }
        setContent {
            val viewModel: MainViewModel = hiltViewModel()
            val themeMode by viewModel.themeMode.collectAsState()
            val accentColor by viewModel.accentColor.collectAsState()
            val backgroundImageUri by viewModel.backgroundImageUri.collectAsState()
            val usernameGateState by viewModel.usernameGateState.collectAsState()
            val moodGateState by viewModel.moodGateState.collectAsState()
            keepSplashOnScreen = usernameGateState is UsernameGateState.Loading

            OfpTheme(
                themeMode = themeMode,
                accentColor = accentColor,
                hasBackgroundImage = backgroundImageUri != null
            ) {
                Box(modifier = Modifier.fillMaxSize()) {
                    backgroundImageUri?.let { uri ->
                        AsyncImage(
                            model = uri,
                            contentDescription = null,
                            modifier = Modifier.fillMaxSize(),
                            contentScale = ContentScale.Crop
                        )
                    }
                    when (val usernameGate = usernameGateState) {
                        is UsernameGateState.Loading -> Box(modifier = Modifier.fillMaxSize())
                        is UsernameGateState.Ready -> {
                            if (usernameGate.username == null) {
                                UsernameSetupRoute(onUsernameSet = {})
                            } else {
                                when (val moodGate = moodGateState) {
                                    is MoodGateState.Loading -> Box(modifier = Modifier.fillMaxSize())
                                    is MoodGateState.Ready -> {
                                        if (moodGate.shouldAsk) {
                                            ModeSelectionRoute(onModeSelected = {})
                                        } else {
                                            MainScreen()
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}
