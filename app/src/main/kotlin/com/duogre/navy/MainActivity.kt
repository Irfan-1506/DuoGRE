package com.duogre.navy

import android.annotation.SuppressLint
import android.graphics.Color
import android.os.Bundle
import android.speech.tts.TextToSpeech
import android.view.ViewGroup
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.SystemBarStyle
import androidx.activity.enableEdgeToEdge
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import java.util.Locale

class MainActivity : ComponentActivity(), TextToSpeech.OnInitListener {
  private lateinit var webView: WebView
  private var tts: TextToSpeech? = null
  private var ttsReady = false

  inner class AndroidBridge {
    @JavascriptInterface
    fun speak(text: String) {
      if (ttsReady) {
        tts?.speak(text, TextToSpeech.QUEUE_FLUSH, null, "duogre_utt")
      }
    }
  }

  override fun onInit(status: Int) {
    if (status == TextToSpeech.SUCCESS) {
      val res = tts?.setLanguage(Locale.UK)
      if (res == TextToSpeech.LANG_MISSING_DATA || res == TextToSpeech.LANG_NOT_SUPPORTED) {
        tts?.language = Locale.US
      }
      tts?.setSpeechRate(0.95f)
      ttsReady = true
    }
  }

  @SuppressLint("SetJavaScriptEnabled")
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)

    tts = TextToSpeech(this, this)

    val navyColor = Color.parseColor("#0A1628")
    enableEdgeToEdge(
      statusBarStyle = SystemBarStyle.dark(navyColor),
      navigationBarStyle = SystemBarStyle.dark(navyColor)
    )

    // Parent FrameLayout absorbs systemBar + cutout + keyboard insets so WebView's
    // CSS 100dvh and position:fixed bottom bars never clip behind status/nav bars.
    val rootContainer = FrameLayout(this).apply {
      setBackgroundColor(navyColor)
      layoutParams = ViewGroup.LayoutParams(
        ViewGroup.LayoutParams.MATCH_PARENT,
        ViewGroup.LayoutParams.MATCH_PARENT
      )
    }

    webView = WebView(this).apply {
      setBackgroundColor(navyColor)
      layoutParams = FrameLayout.LayoutParams(
        FrameLayout.LayoutParams.MATCH_PARENT,
        FrameLayout.LayoutParams.MATCH_PARENT
      )
      settings.apply {
        javaScriptEnabled = true
        domStorageEnabled = true
        allowFileAccess = true
        mediaPlaybackRequiresUserGesture = false
        @Suppress("DEPRECATION")
        allowFileAccessFromFileURLs = true
        @Suppress("DEPRECATION")
        allowUniversalAccessFromFileURLs = true
        useWideViewPort = true
        loadWithOverviewMode = true
        textZoom = 100
        cacheMode = WebSettings.LOAD_DEFAULT
      }
      addJavascriptInterface(AndroidBridge(), "AndroidBridge")
      webViewClient = WebViewClient()
      webChromeClient = WebChromeClient()
      loadUrl("file:///android_asset/www/index.html")
    }

    rootContainer.addView(webView)

    ViewCompat.setOnApplyWindowInsetsListener(rootContainer) { view, insets ->
      val bars = insets.getInsets(
        WindowInsetsCompat.Type.systemBars() or
          WindowInsetsCompat.Type.displayCutout() or
          WindowInsetsCompat.Type.ime()
      )
      view.setPadding(bars.left, bars.top, bars.right, bars.bottom)
      WindowInsetsCompat.CONSUMED
    }

    setContentView(rootContainer)

    onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
      override fun handleOnBackPressed() {
        webView.evaluateJavascript("(function(){ return !!(window.handleAndroidBack && window.handleAndroidBack()); })()") { result ->
          if (result != "true") {
            if (webView.canGoBack()) {
              webView.goBack()
            } else {
              isEnabled = false
              onBackPressedDispatcher.onBackPressed()
            }
          }
        }
      }
    })
  }

  override fun onDestroy() {
    tts?.stop()
    tts?.shutdown()
    webView.destroy()
    super.onDestroy()
  }
}
